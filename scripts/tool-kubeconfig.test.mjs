import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { parse, stringify } from 'yaml'
import { tunnelArgs } from './cluster-tunnel.mjs'
import { clusterOf, main, runTool, throughTunnel } from './tool-kubeconfig.mjs'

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
  '  kind: kapsule',
  '  # apart from the project',
  '  region: nl-ams',
  '',
].join('\n')

const K3S_CLUSTER = [
  'cluster:',
  '  name: opos-dev',
  '  kind: k3s',
  '  # the Proxmox host',
  '  ssh_host: proxmox.example.org',
  '  ssh_port: 2221',
  '  api_address: 10.10.10.2:6443',
  '  tunnel_port: 16443',
  '  kubeconfig_secret: cluster-kubeconfig',
  '',
].join('\n')

const DEV_YAML = [
  'scaleway:',
  '  project: opos-land-dev',
  '  project_id: 2d3fabfb-26a8-4093-99bb-06d40947489d',
  '  region: fr-par',
  '',
  K3S_CLUSTER,
].join('\n')

/** k3s's kubeconfig as it writes it on the server, which the operator enters in base64. */
const K3S_KUBECONFIG = [
  'apiVersion: v1',
  'clusters:',
  '- cluster:',
  '    certificate-authority-data: Q0E=',
  '    server: https://127.0.0.1:6443',
  '  name: default',
  'users:',
  '- name: default',
  '  user:',
  '    client-key-data: S0VZ',
  '',
].join('\n')
const ENTERED = Buffer.from(K3S_KUBECONFIG).toString('base64')

/**
 * A checkout with production, which has a Kapsule cluster, dev, which has a k3s cluster, and
 * staging, which has none.
 */
function repository() {
  const root = mkdtempSync(join(tmpdir(), 'tool-kubeconfig-'))
  const environments = {
    production: ENV_YAML,
    dev: DEV_YAML,
    staging: ENV_YAML.split('\ncluster:')[0],
  }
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
    if (line.startsWith('scw secret version access-by-path')) {
      if (world.entered === undefined) return { status: 1, stdout: '' }
      // Secret Manager hands out the value in base64
      const data = Buffer.from(world.entered).toString('base64')
      return { status: 0, stdout: JSON.stringify({ data }) }
    }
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
    const synopsis = 'usage: pnpm tool:kubeconfig <environment>, one of dev, production'
    for (const args of [[], ['staging'], ['qa'], ['production', 'dev'], ['--x', 'production']]) {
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
      assert.equal(out[0], 'usage: pnpm tool:kubeconfig <environment>, one of dev, production')
      assert.match(out.join('\n'), /infra\/live\/<environment>\/\.kubeconfig\.yaml/)
      assert.match(out.join('\n'), /operator, under their own key/)
      assert.deepEqual(calls, [])
    }
  })
})

describe('main, for a k3s cluster', () => {
  const file = (root) => join(root, 'infra/live/dev/.kubeconfig.yaml')

  it("writes the kubeconfig the operator entered, pointed at the tunnel's end", () => {
    const { code, calls, out, root } = kubeconfig(['dev'], { state: { entered: ENTERED } })
    assert.equal(code, 0)
    assert.deepEqual(
      calls.map((call) => [call.file, ...call.args].join(' ')),
      [
        'scw config get access-key',
        'scw secret version access-by-path secret-path=/ secret-name=cluster-kubeconfig revision=latest_enabled project-id=2d3fabfb-26a8-4093-99bb-06d40947489d region=fr-par -o json',
      ],
    )
    assert.equal(calls[1].env.SCW_PROFILE, 'opos-land-dev')
    assert.deepEqual(
      parse(readFileSync(file(root), 'utf8')),
      parse(K3S_KUBECONFIG.replace('https://127.0.0.1:6443', 'https://127.0.0.1:16443')),
    )
    assert.equal(statSync(file(root)).mode & 0o777, 0o600)
    assert.deepEqual(out, [
      `The kubeconfig of dev's cluster: ${file(root)}`,
      "It holds the cluster's client key: delete it once you are done.",
      'kubectl reaches the cluster through a tunnel, open in another shell while it runs:',
      `ssh ${tunnelArgs({ sshHost: 'proxmox.example.org', sshPort: '2221', apiAddress: '10.10.10.2:6443', tunnelPort: '16443' }).join(' ')}`,
      'For kubectl in this shell:',
      `export KUBECONFIG=${file(root)}`,
    ])
  })

  it('asks for the kubeconfig when the secret holds none', () => {
    const { code, out, root } = kubeconfig(['dev'])
    assert.equal(code, 1)
    assert.deepEqual(out, [
      "cluster-kubeconfig holds no value: enter the kubeconfig the cluster's managers gave OPOS, in base64 on one line (base64 -w0 <the file>), with mise run deploy:secret:set dev cluster-kubeconfig",
    ])
    assert.equal(existsSync(file(root)), false)
  })

  it('refuses a value that is no kubeconfig in base64', () => {
    // The kubeconfig itself, not in base64; one with no server; the first line of one in base64
    // over several lines, all a terminal's line holds
    const lines = Buffer.from(K3S_KUBECONFIG)
      .toString('base64')
      .match(/.{1,76}/g)
    for (const entered of [
      K3S_KUBECONFIG,
      Buffer.from('apiVersion: v1\n').toString('base64'),
      lines[0],
    ]) {
      const { code, out } = kubeconfig(['dev'], { state: { entered } })
      assert.equal(code, 1)
      assert.deepEqual(out, [
        "cluster-kubeconfig holds no kubeconfig that names its server: enter the kubeconfig the cluster's managers gave OPOS, in base64 on one line (base64 -w0 <the file>), with mise run deploy:secret:set dev cluster-kubeconfig",
      ])
    }
  })

  it('names a setting of env.yaml that is still empty', () => {
    const root = repository()
    writeFileSync(
      join(root, 'infra/live/dev/env.yaml'),
      DEV_YAML.replace('  api_address: 10.10.10.2:6443', '  api_address:'),
    )
    const { code, out, calls } = kubeconfig(['dev'], { root, state: { entered: ENTERED } })
    assert.equal(code, 2)
    assert.deepEqual(out, [
      'infra/live/dev/env.yaml leaves cluster.api_address empty: fill it in once the cluster exists (infra/README.md)',
    ])
    assert.deepEqual(calls, [])
  })
})

describe('clusterOf', () => {
  it("reads a Kapsule cluster's name and region", () => {
    assert.deepEqual(clusterOf(ENV_YAML), {
      kind: 'kapsule',
      name: 'opos-production',
      region: 'nl-ams',
    })
  })

  it("reads a k3s cluster's tunnel and the secret of its kubeconfig", () => {
    assert.deepEqual(clusterOf(DEV_YAML), {
      kind: 'k3s',
      name: 'opos-dev',
      sshHost: 'proxmox.example.org',
      sshPort: '2221',
      apiAddress: '10.10.10.2:6443',
      tunnelPort: '16443',
      kubeconfigSecret: 'cluster-kubeconfig',
    })
  })

  it('is null for an environment without a cluster', () => {
    assert.equal(clusterOf(ENV_YAML.split('\ncluster:')[0]), null)
  })

  it('refuses a kind it does not know', () => {
    for (const kind of ['', 'eks']) {
      assert.throws(
        () =>
          clusterOf(ENV_YAML.replace('kind: kapsule', `kind: ${kind}`), 'infra/live/x/env.yaml'),
        (error) => {
          assert.equal(error.exitCode, 2)
          assert.equal(
            error.message,
            'infra/live/x/env.yaml names no cluster.kind of kapsule or k3s',
          )
          return true
        },
      )
    }
  })
})

describe('throughTunnel', () => {
  const tunnelled = (config) => ({
    ...config,
    clusters: config.clusters.map((entry) => ({
      ...entry,
      cluster: { ...entry.cluster, server: 'https://127.0.0.1:16443' },
    })),
  })

  it("points every cluster's server at the tunnel's end and keeps the rest", () => {
    const config = parse(K3S_KUBECONFIG)
    config.clusters.push({ name: 'other', cluster: { server: 'https://10.0.0.1:6443' } })
    const two = stringify(config)
    assert.deepEqual(parse(throughTunnel(two, '16443')), tunnelled(config))
  })

  // OpenTofu's yamlencode quotes every key and value; kubectl reads JSON as well
  it('reads a kubeconfig whose keys are quoted, or written in JSON', () => {
    const config = parse(K3S_KUBECONFIG)
    const quoted = K3S_KUBECONFIG.replaceAll(
      /^(\s*-? ?)([\w-]+): ?(.*)$/gm,
      (_, lead, key, value) => (value ? `${lead}"${key}": "${value}"` : `${lead}"${key}":`),
    )
    assert.match(quoted, /^ {4}"server": "https:\/\/127\.0\.0\.1:6443"$/m)
    for (const text of [quoted, JSON.stringify(config)]) {
      assert.deepEqual(parse(throughTunnel(text, '16443')), tunnelled(config))
    }
  })

  it('is null for a text that names no server, or no YAML', () => {
    for (const text of [
      'apiVersion: v1\n',
      'clusters: []\n',
      'clusters:\n- name: default\n  cluster: {}\n',
      'clusters: [\n',
      '\u0000\u0001',
    ]) {
      assert.equal(throughTunnel(text, '16443'), null, JSON.stringify(text))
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
