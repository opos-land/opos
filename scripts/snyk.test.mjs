import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import {
  changedPaths,
  codeCounts,
  iacCounts,
  inTree,
  lastPassedHead,
  main,
  overlayNames,
  renderOverlay,
  runSnyk,
  terraformPaths,
} from './snyk.mjs'

const fixtures = []
after(() => {
  for (const root of fixtures) rmSync(root, { recursive: true, force: true })
})

function temporary() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'snyk-test-')))
  fixtures.push(root)
  return root
}

const sarif = (...results) => ({ runs: [{ results }] })

test('the Terraform files are those of infra/, and a manifest of infra/k8s is rendered instead', () => {
  assert.deepEqual(
    terraformPaths([
      'infra/modules/cluster/main.tf',
      'infra/modules/café/main.tf',
      'infra/k8s/base/api.yaml',
      'infra/live/dev/env.yaml',
      'infra/live/dev/terragrunt.stack.hcl',
      'infra/local/compose.yaml',
      'apps/api/src/main.ts',
    ]),
    ['infra/modules/cluster/main.tf', 'infra/modules/café/main.tf'],
  )
})

test("Snyk Code's findings are counted by level, and an ignored one is not", () => {
  assert.deepEqual(
    codeCounts(
      sarif(
        { level: 'error' },
        { level: 'warning' },
        { level: 'warning' },
        { level: 'note' },
        { level: 'error', suppressions: [{ kind: 'external' }] },
      ),
    ),
    { high: 1, medium: 2, low: 1 },
  )
  assert.deepEqual(codeCounts({ runs: [] }), { high: 0, medium: 0, low: 0 })
  assert.deepEqual(codeCounts({ runs: [{}] }), { high: 0, medium: 0, low: 0 })
  assert.deepEqual(codeCounts({}), { high: 0, medium: 0, low: 0 })
  assert.deepEqual(codeCounts(sarif({ level: 'none' }, { suppressions: [] })), {
    high: 0,
    medium: 0,
    low: 2,
  })
})

test("Snyk IaC's findings are counted by severity, for one file or several", () => {
  const file = (...severities) => ({
    infrastructureAsCodeIssues: severities.map((severity) => ({ severity })),
  })
  assert.deepEqual(iacCounts(file('critical', 'high', 'low')), {
    critical: 1,
    high: 1,
    medium: 0,
    low: 1,
  })
  assert.deepEqual(iacCounts([file('medium'), file('medium', 'high', 'info'), {}]), {
    critical: 0,
    high: 1,
    medium: 2,
    low: 0,
  })
})

/** The runs of ci.yml for develop's pull request, newest first, each with its snyk job's end. */
function actions(runs) {
  return async (path) => {
    if (path.includes('/workflows/ci.yml/runs?')) {
      return { workflow_runs: runs.map(({ id, head }) => ({ id, head_sha: head })) }
    }
    const id = Number(/\/runs\/(\d+)\/jobs/.exec(path)[1])
    const { snyk } = runs.find((run) => run.id === id)
    return {
      jobs: [
        { name: 'static', conclusion: 'success' },
        ...(snyk ? [{ name: 'snyk', conclusion: snyk }] : []),
      ],
    }
  }
}

const ENV = { SNYK_TOKEN: 'token', GITHUB_REPOSITORY: 'opos-land/opos', GITHUB_RUN_ID: '9' }

/**
 * A run of main with Snyk, git, GitHub and kustomize faked: `results` maps a Snyk command to its
 * exit and JSON, `runs` are the earlier runs of the pull request.
 */
async function run({
  argv = ['--base', 'origin/main'],
  changed = [],
  results = {},
  runs = [],
  env = ENV,
  overlays = ['dev', 'production'],
  render,
  deleted = [],
} = {}) {
  const lines = []
  const calls = []
  const code = await main(argv, {
    env,
    log: (line) => lines.push(line),
    api: actions(runs),
    diff: (ref) => {
      calls.push(['diff', ref])
      if (typeof changed === 'function') return changed(ref)
      return changed
    },
    exists: (path) => !deleted.includes(path),
    overlays: () => overlays,
    render:
      render ??
      ((overlay, dir) => {
        calls.push(['render', overlay])
        return `k8s-${overlay}.yaml`
      }),
    snyk: (args, format, options) => {
      calls.push([...args, format, options?.cwd ? 'rendered' : 'tree'])
      return results[args[0]] ?? { status: 0, json: args[0] === 'code' ? sarif() : [] }
    },
  })
  return { code, lines, calls, log: lines.join('\n') }
}

const scans = (calls, kind) => calls.filter((args) => args[0] === kind)

test('Snyk Code scans the whole tree and reports to Snyk, and the log holds only counts', async () => {
  const { code, log, calls } = await run({
    results: { code: { status: 1, json: sarif({ level: 'warning', message: 'secret detail' }) } },
  })
  assert.equal(code, 0)
  const [scan] = scans(calls, 'code')
  assert.deepEqual(scan.slice(0, 3), ['code', 'test', '.'])
  assert.ok(scan.includes('--report'))
  assert.ok(scan.some((arg) => /^--project-name=\S+$/.test(arg)))
  assert.deepEqual(scan.slice(-2), ['sarif', 'tree'])
  assert.ok(!log.includes('secret detail'))
  assert.match(log, /Snyk Code: 0 high, 1 medium, 0 low/)
})

test('the IaC files are those changed since the head of the last run whose snyk job passed', async () => {
  const { calls, log } = await run({
    runs: [
      { id: 9, head: 'current', snyk: 'success' },
      { id: 8, head: 'cancelled', snyk: 'cancelled' },
      { id: 7, head: 'failed', snyk: 'failure' },
      { id: 6, head: 'before-snyk' },
      { id: 5, head: 'passed', snyk: 'success' },
      { id: 4, head: 'older', snyk: 'success' },
    ],
  })
  assert.deepEqual(scans(calls, 'diff'), [['diff', 'passed']])
  assert.match(log, /since passed, the head of the last run whose snyk job passed/)
})

test('a rerun of an earlier run takes no later run as its start, which never scanned its change', async () => {
  const { calls } = await run({
    env: { ...ENV, GITHUB_RUN_ID: '7' },
    runs: [
      { id: 9, head: 'later-fix', snyk: 'success' },
      { id: 8, head: 'later', snyk: 'success' },
      { id: 7, head: 'rerun', snyk: 'failure' },
      { id: 6, head: 'earlier', snyk: 'success' },
    ],
  })
  assert.deepEqual(scans(calls, 'diff'), [['diff', 'earlier']])
})

test('with no run of the snyk job passed, or GitHub not answering, the IaC files are those since the base', async () => {
  const none = await run({ runs: [{ id: 3, head: 'failed', snyk: 'failure' }] })
  assert.deepEqual(scans(none.calls, 'diff'), [['diff', 'origin/main']])
  assert.match(none.log, /since origin\/main: no run of the snyk job passed/)
  const lines = []
  const calls = []
  await main(['--base', 'origin/main'], {
    env: ENV,
    log: (line) => lines.push(line),
    api: async () => {
      throw new Error('HTTP 502')
    },
    diff: (ref) => {
      calls.push(ref)
      return []
    },
    overlays: () => [],
    snyk: () => ({ status: 0, json: sarif() }),
  })
  assert.deepEqual(calls, ['origin/main'])
  assert.match(
    lines.join('\n'),
    /::warning::Cannot read the earlier runs of the snyk job: HTTP 502/,
  )
})

test('a head git cannot diff against falls back to the base, and failing that stops', async () => {
  const fallback = await run({
    runs: [{ id: 5, head: 'gone', snyk: 'success' }],
    changed: (ref) => {
      if (ref === 'gone') throw new Error('bad revision')
      return ['infra/modules/a/main.tf']
    },
  })
  assert.equal(fallback.code, 0)
  assert.deepEqual(scans(fallback.calls, 'diff'), [
    ['diff', 'gone'],
    ['diff', 'origin/main'],
  ])
  assert.match(fallback.log, /Cannot diff against gone; diffing against origin\/main/)
  assert.equal(scans(fallback.calls, 'iac').length, 1)
  const neither = await run({
    changed: () => {
      throw new Error('bad revision')
    },
  })
  assert.equal(neither.code, 2)
  assert.equal(scans(neither.calls, 'code').length, 0)
  assert.match(neither.log, /Cannot diff against origin\/main/)
})

test('each changed Terraform file is scanned in the tree, and nothing when none changed', async () => {
  const { calls, log } = await run({
    changed: ['infra/modules/a/main.tf', 'docs/README.md', 'infra/modules/b/main.tf'],
  })
  const iac = scans(calls, 'iac')
  assert.deepEqual(
    iac.map((args) => args[2]),
    ['infra/modules/a/main.tf', 'infra/modules/b/main.tf'],
  )
  for (const args of iac) {
    assert.ok(args.includes('--report'))
    assert.deepEqual(args.slice(-2), ['json', 'tree'])
  }
  assert.equal(scans(calls, 'render').length, 0)
  assert.match(log, /Snyk IaC: 2 files, 0 critical, 0 high, 0 medium, 0 low/)
  const none = await run({ changed: ['apps/api/x.ts'] })
  assert.equal(scans(none.calls, 'iac').length, 0)
  assert.match(none.log, /Snyk IaC: no IaC file changed/)
})

test('a change under infra/k8s scans what every overlay renders, not the files themselves', async () => {
  const { calls, log } = await run({
    changed: ['infra/k8s/base/api.yaml', 'infra/k8s/overlays/dev/kustomization.yaml'],
  })
  assert.deepEqual(scans(calls, 'render'), [
    ['render', 'dev'],
    ['render', 'production'],
  ])
  assert.deepEqual(
    scans(calls, 'iac').map((args) => [args[2], args.at(-1)]),
    [
      ['k8s-dev.yaml', 'rendered'],
      ['k8s-production.yaml', 'rendered'],
    ],
  )
  assert.match(log, /Snyk IaC: 2 files, /)
})

test('a deleted file under infra/k8s renders the overlays, and a deleted Terraform file is not scanned', async () => {
  const { calls, log } = await run({
    changed: [
      'infra/k8s/base/imgproxy.yaml',
      'infra/modules/gone/main.tf',
      'infra/modules/a/main.tf',
    ],
    deleted: ['infra/k8s/base/imgproxy.yaml', 'infra/modules/gone/main.tf'],
  })
  assert.deepEqual(scans(calls, 'render'), [
    ['render', 'dev'],
    ['render', 'production'],
  ])
  assert.deepEqual(
    scans(calls, 'iac').map((args) => args[2]),
    ['infra/modules/a/main.tf', 'k8s-dev.yaml', 'k8s-production.yaml'],
  )
  assert.match(log, /Snyk IaC: 3 files, /)
})

test('an overlay kustomize cannot render fails the run', async () => {
  const { code, log } = await run({
    changed: ['infra/k8s/base/api.yaml'],
    render: () => {
      throw new Error('accumulating resources')
    },
  })
  assert.equal(code, 2)
  assert.match(log, /kustomize could not render the overlay dev/)
})

test('a file Snyk does not read as IaC fails the run, so no later run starts after it', async () => {
  const { code, log } = await run({
    changed: ['infra/modules/a/main.tf'],
    results: { iac: { status: 3 } },
  })
  assert.equal(code, 2)
  assert.match(log, /Snyk IaC could not finish on infra\/modules\/a\/main\.tf \(exit 3\)/)
})

test('only a high or critical finding fails the run, and a scan that did not finish outranks it', async () => {
  const iac = (...severities) => ({
    status: 1,
    json: { infrastructureAsCodeIssues: severities.map((severity) => ({ severity })) },
  })
  const changed = ['infra/modules/a/main.tf']
  assert.equal(
    (await run({ results: { code: { status: 1, json: sarif({ level: 'error' }) } } })).code,
    1,
  )
  assert.equal((await run({ changed, results: { iac: iac('critical') } })).code, 1)
  assert.equal((await run({ changed, results: { iac: iac('high') } })).code, 1)
  assert.equal((await run({ changed, results: { iac: iac('medium', 'low') } })).code, 0)
  assert.equal(
    (
      await run({
        results: { code: { status: 1, json: sarif({ level: 'warning' }, { level: 'note' }) } },
      })
    ).code,
    0,
  )
  // A high finding of Snyk Code still lets Snyk IaC scan, and its failure decides the exit
  const both = await run({
    changed,
    results: { code: { status: 1, json: sarif({ level: 'error' }) }, iac: { status: 2 } },
  })
  assert.equal(scans(both.calls, 'iac').length, 1)
  assert.equal(both.code, 2)
  assert.match(both.log, /Snyk IaC could not finish on infra\/modules\/a\/main\.tf \(exit 2\)/)
})

test('a scan Snyk could not finish fails the run without its output', async () => {
  const failed = await run({ results: { code: { status: 2 } } })
  assert.equal(failed.code, 2)
  assert.match(failed.log, /Snyk Code could not finish \(exit 2\)/)
  // A scan that exits well but writes no findings did not finish either
  assert.equal((await run({ results: { code: { status: 0 } } })).code, 2)
  assert.equal((await run({ changed: ['infra/a.tf'], results: { iac: { status: 1 } } })).code, 2)
})

test('a missing token, repository or base stops before any scan', async () => {
  for (const [options, code, message] of [
    [{ env: {} }, 2, /SNYK_TOKEN/],
    [{ env: { SNYK_TOKEN: 'token' } }, 64, /GITHUB_REPOSITORY/],
    [{ argv: [] }, 64, /Usage/],
  ]) {
    const result = await run(options)
    assert.equal(result.code, code)
    assert.equal(result.calls.length, 0)
    assert.match(result.log, message)
  }
})

test('the earlier runs are those of develop pull requests into ci.yml, the current one left out', async () => {
  const paths = []
  const api = async (path) => {
    paths.push(path)
    return path.includes('/jobs')
      ? { jobs: [{ name: 'snyk', conclusion: 'success' }] }
      : {
          workflow_runs: [
            { id: 9, head_sha: 'current' },
            { id: 8, head_sha: 'previous' },
          ],
        }
  }
  assert.equal(await lastPassedHead(api, 'opos-land/opos', '9'), 'previous')
  assert.match(
    paths[0],
    /^repos\/opos-land\/opos\/actions\/workflows\/ci\.yml\/runs\?event=pull_request&branch=develop&/,
  )
  assert.deepEqual(paths.slice(1), [
    'repos/opos-land/opos/actions/runs/8/jobs?filter=latest&per_page=100',
  ])
  assert.equal(await lastPassedHead(async () => ({ workflow_runs: [] }), 'r/r', '1'), undefined)
  // Outside a workflow every run counts
  assert.equal(await lastPassedHead(api, 'opos-land/opos', undefined), 'current')
})

test('the overlays are the directories of infra/k8s/overlays, and each renders into a file of its own', () => {
  const root = temporary()
  for (const overlay of ['production', 'dev']) {
    mkdirSync(join(root, 'infra/k8s/overlays', overlay), { recursive: true })
  }
  writeFileSync(join(root, 'infra/k8s/overlays/README.md'), 'not an overlay\n')
  assert.deepEqual(overlayNames(root), ['dev', 'production'])

  // A stand-in for kustomize: prints what it was asked to build
  const bin = join(root, 'kustomize')
  writeFileSync(bin, '#!/bin/sh\necho "built $1 $2 in $(pwd)"\n')
  chmodSync(bin, 0o755)
  const out = temporary()
  assert.equal(renderOverlay('dev', out, { bin, root }), 'k8s-dev.yaml')
  assert.equal(
    readFileSync(join(out, 'k8s-dev.yaml'), 'utf8'),
    `built build infra/k8s/overlays/dev in ${root}\n`,
  )
  const broken = join(root, 'broken')
  writeFileSync(broken, '#!/bin/sh\necho "a secret in a manifest" >&2\nexit 1\n')
  chmodSync(broken, 0o755)
  assert.throws(() => renderOverlay('dev', out, { bin: broken, root }))
})

test('the changed paths are those since HEAD left the ref, a rename as both its paths, a deletion too', () => {
  const root = temporary()
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const write = (path) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), `${path}\n`)
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Test')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'core.hooksPath', '/dev/null')
  write('infra/modules/old/main.tf')
  write('infra/modules/gone/main.tf')
  git('add', '.')
  git('commit', '-q', '-m', 'start')
  git('switch', '-q', '-c', 'develop')
  write('infra/modules/a/main.tf')
  git('add', '.')
  git('commit', '-q', '-m', 'a')
  const before = git('rev-parse', 'HEAD')
  mkdirSync(join(root, 'infra/modules/new'))
  git('mv', 'infra/modules/old/main.tf', 'infra/modules/new/main.tf')
  git('rm', '-q', 'infra/modules/gone/main.tf')
  write('infra/k8s/b.yaml')
  // Git quotes a path outside ASCII in its lines of names, and the NUL-separated form does not
  write('infra/modules/café/main.tf')
  git('add', '.')
  git('commit', '-q', '-m', 'b')
  // main moves on after develop left it: what it brings is not develop's change
  git('switch', '-q', 'main')
  write('infra/modules/main-only/main.tf')
  git('add', '.')
  git('commit', '-q', '-m', 'main only')
  git('switch', '-q', 'develop')

  assert.deepEqual(changedPaths(before, root).sort(), [
    'infra/k8s/b.yaml',
    'infra/modules/café/main.tf',
    'infra/modules/gone/main.tf',
    'infra/modules/new/main.tf',
    'infra/modules/old/main.tf',
  ])
  assert.deepEqual(changedPaths('main', root).sort(), [
    'infra/k8s/b.yaml',
    'infra/modules/a/main.tf',
    'infra/modules/café/main.tf',
    'infra/modules/gone/main.tf',
    'infra/modules/new/main.tf',
    'infra/modules/old/main.tf',
  ])
  assert.throws(() => changedPaths('0'.repeat(40), root))
})

test('a path is in the tree while a file of the repository holds it', () => {
  const root = temporary()
  mkdirSync(join(root, 'infra/modules/a'), { recursive: true })
  writeFileSync(join(root, 'infra/modules/a/main.tf'), '\n')
  assert.equal(inTree('infra/modules/a/main.tf', root), true)
  assert.equal(inTree('infra/modules/gone/main.tf', root), false)
  assert.equal(inTree('scripts/snyk.mjs'), true)
})

test('the CLI writes its findings to a file in the format asked, and the run reads them back', () => {
  const root = temporary()
  const bin = join(root, 'snyk')
  // A stand-in for the CLI: prints a finding, writes the file the last argument names, exits 1
  writeFileSync(
    bin,
    `#!/usr/bin/env node
const out = process.argv.at(-1)
console.log('a finding on stdout')
console.error('a finding on stderr')
const [flag, file] = out.split('=')
require('node:fs').writeFileSync(file, JSON.stringify({ flag, args: process.argv.slice(2, -1) }))
process.exit(1)
`,
  )
  chmodSync(bin, 0o755)
  assert.deepEqual(runSnyk(['code', 'test', '.'], 'sarif', { bin, cwd: root }), {
    status: 1,
    json: { flag: '--sarif-file-output', args: ['code', 'test', '.'] },
  })
  assert.equal(runSnyk(['iac'], 'json', { bin, cwd: root }).json.flag, '--json-file-output')
  // A CLI that writes nothing, or cannot start, leaves no findings
  const silent = join(root, 'silent')
  writeFileSync(silent, '#!/bin/sh\nexit 2\n')
  chmodSync(silent, 0o755)
  assert.deepEqual(runSnyk([], 'json', { bin: silent, cwd: root }), {
    status: 2,
    json: undefined,
  })
  assert.equal(runSnyk([], 'json', { bin: join(root, 'missing'), cwd: root }).status, null)
})
