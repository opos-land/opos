import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { changedPaths, codeCounts, iacCounts, iacPaths, main, runSnyk } from './snyk.mjs'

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

test('the IaC files are the Terraform and the Kubernetes manifests of infra/', () => {
  assert.deepEqual(
    iacPaths([
      'infra/modules/cluster/main.tf',
      'infra/k8s/base/api/deployment.yaml',
      'infra/k8s/base/kustomization.yml',
      'infra/live/dev/env.yaml',
      'infra/live/dev/terragrunt.stack.hcl',
      'infra/local/compose.yaml',
      'infra/docker/Dockerfile',
      'apps/api/src/main.ts',
      'pnpm-workspace.yaml',
    ]),
    [
      'infra/modules/cluster/main.tf',
      'infra/k8s/base/api/deployment.yaml',
      'infra/k8s/base/kustomization.yml',
    ],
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

/** A run of main with Snyk and git faked: `results` maps a Snyk command to its exit and JSON. */
function run(argv, { changed = [], results = {}, env = { SNYK_TOKEN: 'token' } } = {}) {
  const lines = []
  const calls = []
  const code = main(argv, {
    env,
    log: (line) => lines.push(line),
    diff: (ref) => {
      calls.push(['diff', ref])
      return changed
    },
    snyk: (args, format) => {
      calls.push([...args, format])
      return results[args[0]] ?? { status: 0, json: args[0] === 'code' ? sarif() : [] }
    },
  })
  return { code, lines, calls }
}

test('Snyk Code scans the whole tree and reports to Snyk, and the log holds only counts', () => {
  const { code, lines, calls } = run(['--since', 'origin/main'], {
    results: { code: { status: 1, json: sarif({ level: 'warning', message: 'secret detail' }) } },
  })
  assert.equal(code, 0)
  const scan = calls.find((args) => args[0] === 'code')
  assert.deepEqual(scan.slice(0, 3), ['code', 'test', '.'])
  assert.ok(scan.includes('--report'))
  assert.equal(scan.at(-1), 'sarif')
  assert.ok(scan.some((arg) => /^--project-name=\S+$/.test(arg)))
  assert.ok(!lines.join('\n').includes('secret detail'))
  assert.match(lines.join('\n'), /Snyk Code: 0 high, 1 medium, 0 low/)
})

test('Snyk IaC scans only the IaC files changed since the ref, one at a time', () => {
  const { calls, lines } = run(['--since', 'abc123'], {
    changed: ['infra/modules/a/main.tf', 'docs/README.md', 'infra/k8s/base/b.yaml'],
  })
  assert.deepEqual(calls[0], ['diff', 'abc123'])
  const scans = calls.filter((args) => args[0] === 'iac')
  assert.deepEqual(
    scans.map((args) => args[2]),
    ['infra/modules/a/main.tf', 'infra/k8s/base/b.yaml'],
  )
  for (const args of scans) {
    assert.ok(args.includes('--report'))
    assert.equal(args.at(-1), 'json')
  }
  assert.match(
    lines.join('\n'),
    /Snyk IaC: 2 of 2 changed files, 0 critical, 0 high, 0 medium, 0 low/,
  )
})

test('a file Snyk does not read as IaC is passed over', () => {
  const { code, lines } = run(['--since', 'x'], {
    changed: ['infra/k8s/base/kustomization.yaml'],
    results: { iac: { status: 3 } },
  })
  assert.equal(code, 0)
  assert.match(lines.join('\n'), /Snyk IaC: 0 of 1 changed files/)
})

test('an IaC scan Snyk could not finish fails the run', () => {
  const { code, lines } = run(['--since', 'x'], {
    changed: ['infra/modules/a/main.tf'],
    results: { iac: { status: 2 } },
  })
  assert.equal(code, 2)
  assert.match(
    lines.join('\n'),
    /Snyk IaC could not finish on infra\/modules\/a\/main.tf \(exit 2\)/,
  )
})

test('no IaC file changed runs no IaC scan', () => {
  const { code, calls, lines } = run(['--since', 'origin/main'], { changed: ['apps/api/x.ts'] })
  assert.equal(code, 0)
  assert.ok(!calls.some((args) => args[0] === 'iac'))
  assert.match(lines.join('\n'), /Snyk IaC: no IaC file changed/)
})

test('a high finding of either scan fails the run', () => {
  assert.equal(
    run(['--since', 'x'], { results: { code: { status: 1, json: sarif({ level: 'error' }) } } })
      .code,
    1,
  )
  assert.equal(
    run(['--since', 'x'], {
      changed: ['infra/modules/a/main.tf'],
      results: {
        iac: { status: 1, json: { infrastructureAsCodeIssues: [{ severity: 'critical' }] } },
      },
    }).code,
    1,
  )
})

test('a scan Snyk could not finish fails the run without its output', () => {
  const { code, lines } = run(['--since', 'x'], { results: { code: { status: 2 } } })
  assert.equal(code, 2)
  assert.match(lines.join('\n'), /Snyk Code could not finish \(exit 2\)/)
  // A scan that exits well but writes no findings did not finish either
  assert.equal(run(['--since', 'x'], { results: { code: { status: 0 } } }).code, 2)
  assert.equal(
    run(['--since', 'x'], { changed: ['infra/a.tf'], results: { iac: { status: 1 } } }).code,
    2,
  )
})

test('only a high or critical finding fails the run, and a scan that did not finish outranks it', () => {
  const iac = (...severities) => ({
    status: 1,
    json: { infrastructureAsCodeIssues: severities.map((severity) => ({ severity })) },
  })
  const changed = ['infra/modules/a/main.tf']
  assert.equal(run(['--since', 'x'], { changed, results: { iac: iac('high') } }).code, 1)
  assert.equal(run(['--since', 'x'], { changed, results: { iac: iac('medium', 'low') } }).code, 0)
  assert.equal(
    run(['--since', 'x'], {
      results: { code: { status: 1, json: sarif({ level: 'warning' }, { level: 'note' }) } },
    }).code,
    0,
  )
  // A high finding of Snyk Code still lets Snyk IaC scan, and its failure decides the exit
  const both = run(['--since', 'x'], {
    changed,
    results: { code: { status: 1, json: sarif({ level: 'error' }) }, iac: { status: 2 } },
  })
  assert.ok(both.calls.some((args) => args[0] === 'iac'))
  assert.equal(both.code, 2)
})

test('the base is diffed only when the ref since cannot be', () => {
  const { calls } = run(['--since', 'abc', '--base', 'origin/main'])
  assert.deepEqual(
    calls.filter(([kind]) => kind === 'diff'),
    [['diff', 'abc']],
  )
})

test('a missing token or a missing ref stops before any scan', () => {
  const noToken = run(['--since', 'x'], { env: {} })
  assert.equal(noToken.code, 2)
  assert.equal(noToken.calls.length, 0)
  assert.match(noToken.lines.join('\n'), /SNYK_TOKEN/)
  const noRef = run([])
  assert.equal(noRef.code, 64)
  assert.equal(noRef.calls.length, 0)
})

test('a ref git cannot diff against falls back to the base, and failing that stops', () => {
  const scans = (refs) => {
    const lines = []
    const scanned = []
    const code = main(['--since', 'gone', '--base', 'origin/main'], {
      env: { SNYK_TOKEN: 'token' },
      log: (line) => lines.push(line),
      diff: (ref) => {
        if (!refs[ref]) throw new Error('bad revision')
        return refs[ref]
      },
      snyk: (args) => {
        if (args[0] === 'iac') scanned.push(args[2])
        return { status: 0, json: args[0] === 'code' ? sarif() : [] }
      },
    })
    return { code, lines, scanned }
  }
  const fallback = scans({ 'origin/main': ['infra/modules/a/main.tf'] })
  assert.equal(fallback.code, 0)
  assert.deepEqual(fallback.scanned, ['infra/modules/a/main.tf'])
  assert.match(fallback.lines.join('\n'), /Cannot diff against gone; diffing against origin\/main/)
  const neither = scans({})
  assert.equal(neither.code, 2)
  assert.deepEqual(neither.scanned, [])
  assert.match(neither.lines.join('\n'), /Cannot diff against origin\/main/)
})

test('the changed paths are those since HEAD left the ref, a rename as its new path, no deletion', () => {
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
    'infra/modules/new/main.tf',
  ])
  assert.deepEqual(changedPaths('main', root).sort(), [
    'infra/k8s/b.yaml',
    'infra/modules/a/main.tf',
    'infra/modules/new/main.tf',
  ])
  assert.throws(() => changedPaths('0'.repeat(40), root))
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
