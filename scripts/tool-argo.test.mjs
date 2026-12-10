import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { describe, it } from 'node:test'
import { parse } from 'yaml'
import { main, opener } from './tool-argo.mjs'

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

const DEV_YAML = [
  'scaleway:',
  '  project: opos-land-dev',
  '  project_id: 2d3fabfb-26a8-4093-99bb-06d40947489d',
  '  region: fr-par',
  '',
  'cluster:',
  '  name: opos-dev',
  '  kind: k3s',
  '  ssh_host: proxmox.example.org',
  '  ssh_port: 2221',
  '  api_address: 10.10.10.2:6443',
  '  tunnel_port: 16443',
  '  kubeconfig_secret: cluster-kubeconfig',
  '',
].join('\n')
const K3S_KUBECONFIG = 'apiVersion: v1\nclusters:\n- cluster:\n    server: https://127.0.0.1:6443\n'

/**
 * A checkout with production, which has a Kapsule cluster, dev, which has a k3s cluster, and
 * staging, which has none.
 */
function repository() {
  const root = mkdtempSync(join(tmpdir(), 'tool-argo-'))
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

/** scw and kubectl as `state` describes them; every call recorded with its environment. */
function fakeRun(state = {}) {
  const calls = []
  const world = {
    accessKey: 'SCWOPERATOR',
    clusters: [
      { id: 'other', name: 'opos-production-old' },
      { id: CLUSTER_ID, name: 'opos-production' },
    ],
    password: 'admin-password',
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
      const entered = Buffer.from(K3S_KUBECONFIG).toString('base64')
      return {
        status: 0,
        stdout: JSON.stringify({ data: Buffer.from(entered).toString('base64') }),
      }
    }
    if (line.includes('get secret argocd-initial-admin-secret')) {
      if (world.password === undefined) return { status: 1, stdout: '' }
      return { status: 0, stdout: Buffer.from(world.password).toString('base64') }
    }
    throw new Error(`unexpected call: ${line}`)
  }
  return { calls, run }
}

/** kubectl port-forward: prints `lines` and then exits with `code`; its start and end in `timeline`. */
function fakeForward(
  lines = ['Forwarding from 127.0.0.1:8080 -> 8080'],
  { code = 0, timeline = [] } = {},
) {
  const started = []
  const forward = (file, args, { env }) => {
    const child = new EventEmitter()
    child.stdout = new PassThrough()
    started.push({ file, args, env })
    timeline.push('forward started')
    setImmediate(() => {
      for (const line of lines) child.stdout.write(`${line}\n`)
      child.stdout.end()
      setImmediate(() => {
        timeline.push('forward closed')
        child.emit('close', code)
      })
    })
    return child
  }
  return { started, forward }
}

function fakeOpen(result = { status: 0 }) {
  const opened = []
  return { opened, open: (file, args) => (opened.push([file, ...args]), result) }
}

const output = () => {
  const out = []
  const printed = []
  return { out, printed, log: (line) => out.push(line), print: (text) => printed.push(text) }
}

/**
 * The SSH tunnel of a k3s cluster: every opening and closing, in turn, beside the tools' calls,
 * and in `timeline` beside the port-forward's.
 */
function fakeSshTunnel(tools, { fails } = {}, timeline = []) {
  const events = []
  const sshTunnel = async (cluster, { env }) => {
    events.push({ opened: cluster.sshHost, calls: tools.calls.length, env })
    timeline.push('tunnel opened')
    if (fails)
      throw Object.assign(new Error('ssh proxmox.example.org exited with 255'), { exitCode: 1 })
    return {
      close: () => {
        events.push({ closed: cluster.sshHost })
        timeline.push('tunnel closed')
      },
    }
  }
  return { events, sshTunnel }
}

/** main with every tool faked; `options` replaces any of them. */
async function argo(args, options = {}) {
  const root = options.root ?? repository()
  const tools = fakeRun(options.state)
  const timeline = []
  const ssh = fakeSshTunnel(tools, options.ssh, timeline)
  const tunnel = fakeForward(options.lines, { code: options.code, timeline })
  const browser = fakeOpen(options.openResult)
  const { out, printed, log, print } = output()
  const code = await main(args, {
    root,
    env: { HOME: '/home/op', WSL_DISTRO_NAME: undefined, ...options.env },
    run: tools.run,
    forward: options.forwardFails
      ? () => {
          throw new Error('spawn kubectl ENOENT')
        }
      : tunnel.forward,
    sshTunnel: ssh.sshTunnel,
    open: browser.open,
    platform: options.platform ?? 'linux',
    log,
    error: log,
    print,
  })
  return {
    code,
    root,
    out,
    printed,
    calls: tools.calls,
    ssh: ssh.events,
    timeline,
    ...tunnel,
    ...browser,
  }
}

describe('main', () => {
  it('opens Argo CD of an environment through a tunnel, under the operator’s profile', async () => {
    const { code, calls, started, opened, out, root } = await argo(['production'])
    assert.equal(code, 0)
    const profile = {
      SCW_PROFILE: 'opos-land-production',
      SCW_CONFIG_PATH: '/home/op/.config/scw/opos-deploy-production.yaml',
      SCW_CLI_CONFIG_PATH: '/home/op/.config/scw/opos-deploy-cli.yaml',
    }
    for (const call of [...calls, ...started])
      assert.deepEqual({ ...call.env, ...profile }, call.env)
    const kubeconfig = join(root, 'infra/live/production/.kubeconfig.yaml')
    assert.deepEqual(
      calls.map((call) => [call.file, ...call.args].join(' ')),
      [
        'scw config get access-key',
        'scw k8s cluster list region=nl-ams name=opos-production project-id=0568c142-f302-425e-ab8e-e6d327469430 -o json',
        `scw k8s kubeconfig get ${CLUSTER_ID} region=nl-ams`,
        `kubectl --kubeconfig ${kubeconfig} --namespace argocd get secret argocd-initial-admin-secret --output jsonpath={.data.password}`,
      ],
    )
    assert.equal(readFileSync(kubeconfig, 'utf8'), KUBECONFIG)
    assert.equal(statSync(kubeconfig).mode & 0o777, 0o600)
    assert.deepEqual(started, [
      {
        file: 'kubectl',
        args: [
          '--kubeconfig',
          kubeconfig,
          '--namespace',
          'argocd',
          'port-forward',
          'svc/argo-cd-argocd-server',
          '8080:80',
        ],
        env: started[0].env,
      },
    ])
    assert.deepEqual(opened, [['xdg-open', 'http://localhost:8080']])
    assert.deepEqual(out, [
      'Argo CD of production: http://localhost:8080',
      '  user      admin',
      '  password  admin-password',
      `kubectl for its cluster: KUBECONFIG=${kubeconfig} kubectl ...`,
      'Ctrl-C closes the tunnel.',
    ])
  })

  it('opens no SSH tunnel to a Kapsule cluster', async () => {
    const { ssh } = await argo(['production'])
    assert.deepEqual(ssh, [])
  })

  it("reaches a k3s cluster through its SSH tunnel, open until Argo CD's closes", async () => {
    const { code, calls, ssh, started, root, timeline } = await argo(['dev'])
    assert.equal(code, 0)
    const kubeconfig = join(root, 'infra/live/dev/.kubeconfig.yaml')
    assert.deepEqual(
      parse(readFileSync(kubeconfig, 'utf8')),
      parse(K3S_KUBECONFIG.replace(':6443', ':16443')),
    )
    // Opened once the kubeconfig is written and before kubectl first runs, under the profile
    assert.deepEqual(
      calls.map((call) => call.args.slice(0, 2).join(' ')),
      ['config get', 'secret version', `--kubeconfig ${kubeconfig}`],
    )
    assert.equal(ssh[0].opened, 'proxmox.example.org')
    assert.equal(ssh[0].calls, 2)
    assert.equal(ssh[0].env.SCW_PROFILE, 'opos-land-dev')
    assert.deepEqual(ssh.slice(1), [{ closed: 'proxmox.example.org' }])
    assert.equal(started.length, 1)
    // The tunnel outlives the port-forward that goes through it
    assert.deepEqual(timeline, [
      'tunnel opened',
      'forward started',
      'forward closed',
      'tunnel closed',
    ])
  })

  it('closes the SSH tunnel when the port-forward cannot start', async () => {
    const { code, out, ssh } = await argo(['dev'], { forwardFails: true })
    assert.equal(code, 1)
    assert.deepEqual(out.at(-1), 'spawn kubectl ENOENT')
    assert.deepEqual(ssh.slice(1), [{ closed: 'proxmox.example.org' }])
  })

  // Its Argo CD serves the cluster's other tenants, and its admin is not OPOS's
  it('opens no Argo CD of a cluster whose add-ons are shared, and runs nothing', async () => {
    const root = repository()
    writeFileSync(
      join(root, 'infra/live/dev/env.yaml'),
      DEV_YAML.replace('  kind: k3s\n', '  kind: k3s\n  add_ons: shared\n'),
    )
    const { code, calls, out, ssh, started } = await argo(['dev'], { root })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      "dev's Argo CD is the cluster's, shared with its other tenants: open it as infra/README.md says, under the account the cluster's managers gave you",
    ])
    assert.deepEqual([calls, ssh, started], [[], [], []])
  })

  it('stops when the SSH tunnel does not open, and runs kubectl not at all', async () => {
    const { code, calls, out, started } = await argo(['dev'], { ssh: { fails: true } })
    assert.equal(code, 1)
    assert.deepEqual(out, ['ssh proxmox.example.org exited with 255'])
    assert.ok(!calls.some((call) => call.file === 'kubectl'))
    assert.deepEqual(started, [])
  })

  it('passes on what the tunnel prints and opens the browser once, when it is up', async () => {
    const lines = [
      'Forwarding from 127.0.0.1:8080 -> 8080',
      'Forwarding from [::1]:8080 -> 8080',
      'Handling connection for 8080',
    ]
    const { opened, printed } = await argo(['production'], { lines })
    assert.equal(opened.length, 1)
    assert.equal(printed.join(''), `${lines.join('\n')}\n`)
  })

  it('opens nothing when the tunnel never comes up, and returns its status', async () => {
    const lines = ['unable to listen on any of the requested ports: [{8080 8080}]']
    const { code, opened } = await argo(['production'], { lines, code: 1 })
    assert.equal(code, 1)
    assert.deepEqual(opened, [])
  })

  it('takes a tunnel closed by a signal for a failure', async () => {
    const { code } = await argo(['production'], { code: null })
    assert.equal(code, 1)
  })

  it('opens the browser with open on macOS, and Windows’ own under WSL and on Windows', async () => {
    const url = 'http://localhost:8080'
    assert.deepEqual(opener(url, { env: {}, platform: 'darwin' }), ['open', [url]])
    assert.deepEqual(opener(url, { env: {}, platform: 'linux' }), ['xdg-open', [url]])
    assert.deepEqual(opener(url, { env: {}, platform: 'win32' }), ['explorer.exe', [url]])
    assert.deepEqual(opener(url, { env: { WSL_DISTRO_NAME: 'Ubuntu' }, platform: 'linux' }), [
      'explorer.exe',
      [url],
    ])
    const { opened } = await argo(['production'], { env: { WSL_DISTRO_NAME: 'Ubuntu' } })
    assert.deepEqual(opened, [['explorer.exe', url]])
  })

  it('keeps the tunnel when no browser opens, and says where to go', async () => {
    const openResult = { error: new Error('spawnSync xdg-open ENOENT') }
    const { code, out } = await argo(['production'], { openResult })
    assert.equal(code, 0)
    assert.equal(
      out.at(-1),
      'tool:argo could not open a browser (spawnSync xdg-open ENOENT): open http://localhost:8080 yourself.',
    )
  })

  it('says the initial password is gone when Argo CD no longer holds it', async () => {
    const { code, out, started } = await argo(['production'], { state: { password: undefined } })
    assert.equal(code, 0)
    assert.equal(started.length, 1)
    assert.deepEqual(out.slice(0, 3), [
      'Argo CD of production: http://localhost:8080',
      '  user      admin',
      '  password  the initial one is gone: the one set in its place',
    ])
  })

  it('asks for a sign-in when the operator’s profile has no key', async () => {
    const { code, out, calls } = await argo(['production'], { state: { accessKey: '' } })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'scw has no profile opos-land-production: pnpm deploy:login production first',
    ])
    assert.equal(calls.length, 1)
  })

  it('stops when scw fails, with its status', async () => {
    const { code, out } = await argo(['production'], { state: { listFails: true } })
    assert.equal(code, 3)
    assert.match(out[0], /^scw k8s cluster list region=nl-ams .* failed$/)
  })

  it('stops with a failure on what scw should not have printed', async () => {
    const { code, out } = await argo(['production'], { state: { listed: 'not json' } })
    assert.equal(code, 1)
    assert.match(out[0], /JSON/)
  })

  it('stops when the environment has no cluster of that name yet', async () => {
    const { code, out } = await argo(['production'], { state: { clusters: [] } })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'no cluster opos-production in nl-ams: apply the cluster unit of production first',
    ])
  })

  it('names mise when a tool is missing', async () => {
    const { code, out } = await argo(['production'], { state: { missing: 'scw' } })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'scw could not run (spawnSync scw ENOENT): run it through mise, as mise run tool:argo',
    ])
  })

  it('names the environments with a cluster when none or another is given', async () => {
    const synopsis = 'usage: pnpm tool:argo <environment>, one of dev, production'
    for (const args of [
      [],
      ['qa'],
      ['staging'],
      ['production', 'dev'],
      ['--port=1', 'production'],
    ]) {
      const { code, out, calls } = await argo(args)
      assert.equal(code, 2, args.join(' '))
      assert.deepEqual(out, [synopsis])
      assert.deepEqual(calls, [])
    }
  })

  it('tells what it does and who runs it on --help or -h, and runs nothing', async () => {
    for (const args of [['--help'], ['production', '-h']]) {
      const { code, out, calls } = await argo(args)
      assert.equal(code, 0)
      assert.equal(out[0], 'usage: pnpm tool:argo <environment>, one of dev, production')
      assert.match(out.join('\n'), /port-forward/)
      assert.match(out.join('\n'), /never by an agent/)
      assert.deepEqual(calls, [])
    }
  })
})
