import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { main, runTool } from './tool-kubeconfig.mjs'

const CLUSTER_ID = '7c299572-981c-46b6-92d4-84ff185e8ebf'
const KUBECONFIG = 'apiVersion: v1\nkind: Config\n'

const ENV_YAML = [
  'scaleway:',
  '  project: opos-land-production',
  '  project_id: 0568c142-f302-425e-ab8e-e6d327469430',
  '  region: fr-par',
  '',
  'cluster:',
  '  name: opos-production',
  '  # apart from the project',
  '  region: nl-ams',
  '',
].join('\n')

/** A checkout with production, which has a cluster, and dev, which has none. */
function repository() {
  const root = mkdtempSync(join(tmpdir(), 'tool-kubeconfig-'))
  const environments = { production: ENV_YAML, dev: ENV_YAML.split('\ncluster:')[0] }
  for (const [name, text] of Object.entries(environments)) {
    mkdirSync(join(root, 'infra/live', name), { recursive: true })
    writeFileSync(join(root, 'infra/live', name, 'env.yaml'), text)
  }
  // A directory of infra/live without settings is no environment
  mkdirSync(join(root, 'infra/live/.terragrunt-cache'))
  return root
}

/** scw as `state` describes it; every call recorded with its environment. */
function fakeRun(state = {}) {
  const calls = []
  const world = {
    accessKey: 'SCWOPERATOR',
    clusters: [
      { id: 'other', name: 'opos-production-old' },
      { id: CLUSTER_ID, name: 'opos-production' },
    ],
    ...state,
  }
  const run = (file, args, { env }) => {
    calls.push({ file, args, env })
    const line = [file, ...args].join(' ')
    if (world.missing === file) return { error: new Error(`spawnSync ${file} ENOENT`) }
    if (line === 'scw config get access-key') return { status: 0, stdout: `${world.accessKey}\n` }
    if (line.startsWith('scw k8s cluster list')) {
      if (world.listFails) return { status: 3, stdout: '' }
      return { status: 0, stdout: world.listed ?? JSON.stringify(world.clusters) }
    }
    if (line.startsWith('scw k8s kubeconfig get')) return { status: 0, stdout: KUBECONFIG }
    throw new Error(`unexpected call: ${line}`)
  }
  return { calls, run }
}

/** main with scw faked; `options` replaces any part of it. */
function kubeconfig(args, options = {}) {
  const root = options.root ?? repository()
  const tools = fakeRun(options.state)
  const out = []
  const code = main(args, {
    root,
    env: { HOME: '/home/op', ...options.env },
    run: tools.run,
    log: (line) => out.push(line),
    error: (line) => out.push(line),
  })
  return { code, root, out, calls: tools.calls }
}

describe('main', () => {
  it('writes the kubeconfig of an environment’s cluster, under the operator’s profile', () => {
    const { code, calls, out, root } = kubeconfig(['production'])
    assert.equal(code, 0)
    const profile = {
      SCW_PROFILE: 'opos-land-production',
      SCW_CONFIG_PATH: '/home/op/.config/scw/opos-deploy-production.yaml',
      SCW_CLI_CONFIG_PATH: '/home/op/.config/scw/opos-deploy-cli.yaml',
    }
    for (const call of calls) assert.deepEqual({ ...call.env, ...profile }, call.env)
    assert.deepEqual(
      calls.map((call) => [call.file, ...call.args].join(' ')),
      [
        'scw config get access-key',
        'scw k8s cluster list region=nl-ams name=opos-production project-id=0568c142-f302-425e-ab8e-e6d327469430 -o json',
        `scw k8s kubeconfig get ${CLUSTER_ID} region=nl-ams`,
      ],
    )
    const file = join(root, 'infra/live/production/.kubeconfig.yaml')
    assert.equal(readFileSync(file, 'utf8'), KUBECONFIG)
    assert.equal(statSync(file).mode & 0o777, 0o600)
    assert.deepEqual(out, [
      `The kubeconfig of production's cluster: ${file}`,
      'For kubectl in this shell:',
      `export KUBECONFIG=${file}`,
    ])
  })

  it('replaces a kubeconfig written before, and keeps it to its owner', () => {
    const root = repository()
    const file = join(root, 'infra/live/production/.kubeconfig.yaml')
    writeFileSync(file, 'stale\n', { mode: 0o644 })
    assert.equal(kubeconfig(['production'], { root }).code, 0)
    assert.equal(readFileSync(file, 'utf8'), KUBECONFIG)
    assert.equal(statSync(file).mode & 0o777, 0o600)
  })

  it('asks for a sign-in when the operator’s profile has no key', () => {
    const { code, out, calls } = kubeconfig(['production'], { state: { accessKey: '' } })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'scw has no profile opos-land-production: pnpm deploy:login production first',
    ])
    assert.equal(calls.length, 1)
  })

  it('stops when scw fails, with its status', () => {
    const { code, out } = kubeconfig(['production'], { state: { listFails: true } })
    assert.equal(code, 3)
    assert.match(out[0], /^scw k8s cluster list region=nl-ams .* failed$/)
  })

  it('stops with a failure on what scw should not have printed', () => {
    const { code, out } = kubeconfig(['production'], { state: { listed: 'not json' } })
    assert.equal(code, 1)
    assert.match(out[0], /JSON/)
  })

  it('stops when the environment has no cluster of that name yet', () => {
    const { code, out } = kubeconfig(['production'], { state: { clusters: [] } })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'no cluster opos-production in nl-ams: apply the cluster unit of production first',
    ])
  })

  it('names mise when a tool is missing', () => {
    const { code, out } = kubeconfig(['production'], { state: { missing: 'scw' } })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'scw could not run (spawnSync scw ENOENT): run it through mise, as mise run tool:kubeconfig',
    ])
  })

  it('names the environments with a cluster when none or another is given', () => {
    const synopsis = 'usage: pnpm tool:kubeconfig <environment>, one of production'
    for (const args of [[], ['dev'], ['staging'], ['production', 'dev'], ['--x', 'production']]) {
      const { code, out, calls } = kubeconfig(args)
      assert.equal(code, 2, args.join(' '))
      assert.deepEqual(out, [synopsis])
      assert.deepEqual(calls, [])
    }
  })

  it('tells what it does and who runs it on --help or -h, and runs nothing', () => {
    for (const args of [['--help'], ['production', '-h']]) {
      const { code, out, calls } = kubeconfig(args)
      assert.equal(code, 0)
      assert.equal(out[0], 'usage: pnpm tool:kubeconfig <environment>, one of production')
      assert.match(out.join('\n'), /infra\/live\/<environment>\/\.kubeconfig\.yaml/)
      assert.match(out.join('\n'), /operator, under their own key/)
      assert.deepEqual(calls, [])
    }
  })
})

describe('runTool', () => {
  it('returns what a tool printed and its status', () => {
    const result = runTool('node', ['-e', 'process.stdout.write("out"); process.exit(4)'], {
      env: process.env,
    })
    assert.equal(result.status, 4)
    assert.equal(result.stdout, 'out')
  })

  it('returns the error of a tool that did not start', () => {
    const result = runTool('opos-no-such-tool', [], { env: process.env })
    assert.equal(result.error.code, 'ENOENT')
  })
})
