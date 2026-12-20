import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { PassThrough } from 'node:stream'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { main, NAMESPACE, TARGET, TARGET_PORT } from './tool-gatus.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CLUSTER_ID = '7c299572-981c-46b6-92d4-84ff185e8ebf'
const KUBECONFIG = 'apiVersion: v1\nkind: Config\n'
const K3S_KUBECONFIG = 'apiVersion: v1\nclusters:\n- cluster:\n    server: https://127.0.0.1:6443\n'

const KAPSULE_YAML = [
  'scaleway:',
  '  project: opos-land-staging',
  '  project_id: 0568c142-f302-425e-ab8e-e6d327469430',
  '  region: fr-par',
  '',
  'cluster:',
  '  name: opos-staging',
  '  kind: kapsule',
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

const WATCH = ['watch:', '  host: watch.example.org', ''].join('\n')

/**
 * A checkout with dev, whose k3s cluster runs the watcher, staging, whose Kapsule cluster runs it
 * too, and production, whose cluster runs none.
 */
function repository() {
  const root = mkdtempSync(join(tmpdir(), 'tool-gatus-'))
  const environments = {
    dev: `${DEV_YAML}\n${WATCH}`,
    staging: `${KAPSULE_YAML}\n${WATCH}`,
    production: KAPSULE_YAML.replaceAll('staging', 'production'),
  }
  for (const [name, text] of Object.entries(environments)) {
    mkdirSync(join(root, 'infra/live', name), { recursive: true })
    writeFileSync(join(root, 'infra/live', name, 'env.yaml'), text)
  }
  return root
}

/** scw as `state` describes it; every call recorded with its environment. */
function fakeRun(state = {}) {
  const calls = []
  const world = { accessKey: 'SCWOPERATOR', ...state }
  const run = (file, args, { env }) => {
    calls.push({ file, args, env })
    const line = [file, ...args].join(' ')
    if (world.missing === file) return { error: new Error(`spawnSync ${file} ENOENT`) }
    if (line === 'scw config get access-key') return { status: 0, stdout: `${world.accessKey}\n` }
    if (line.startsWith('scw k8s cluster list'))
      return { status: 0, stdout: JSON.stringify([{ id: CLUSTER_ID, name: 'opos-staging' }]) }
    if (line.startsWith('scw k8s kubeconfig get')) return { status: 0, stdout: KUBECONFIG }
    if (line.startsWith('scw secret version access-by-path')) {
      const entered = Buffer.from(K3S_KUBECONFIG).toString('base64')
      return {
        status: 0,
        stdout: JSON.stringify({ data: Buffer.from(entered).toString('base64') }),
      }
    }
    throw new Error(`unexpected call: ${line}`)
  }
  return { calls, run }
}

/** kubectl port-forward: prints `lines` and then exits with `code`; its start and end in `timeline`. */
function fakeForward(lines, { code = 0, timeline }) {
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

/** The SSH tunnel of a k3s cluster: every opening and closing, in `timeline`. */
function fakeSshTunnel({ fails } = {}, timeline) {
  const events = []
  const sshTunnel = async (cluster, { env }) => {
    events.push({ opened: cluster.sshHost, env })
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
async function gatus(args, options = {}) {
  const root = options.root ?? repository()
  const tools = fakeRun(options.state)
  const timeline = []
  const ssh = fakeSshTunnel(options.ssh, timeline)
  const lines = options.lines ?? ['Forwarding from 127.0.0.1:8081 -> 8080']
  const tunnel = fakeForward(lines, { code: options.code, timeline })
  const opened = []
  const out = []
  const printed = []
  const code = await main(args, {
    root,
    env: { HOME: '/home/op', WSL_DISTRO_NAME: undefined },
    run: tools.run,
    forward: options.forwardFails
      ? () => {
          throw new Error('spawn kubectl ENOENT')
        }
      : tunnel.forward,
    sshTunnel: ssh.sshTunnel,
    open: (file, words) => (opened.push([file, ...words]), { status: 0 }),
    platform: 'linux',
    log: (line) => out.push(line),
    error: (line) => out.push(line),
    print: (text) => printed.push(text),
  })
  return {
    code,
    root,
    out,
    printed,
    opened,
    calls: tools.calls,
    ssh: ssh.events,
    timeline,
    ...tunnel,
  }
}

describe('main', () => {
  it("opens Gatus's page in a k3s cluster through its SSH tunnel, open until the page's closes", async () => {
    const { code, calls, ssh, started, opened, out, root, timeline } = await gatus(['dev'])
    assert.equal(code, 0)
    const kubeconfig = join(root, 'infra/live/dev/.kubeconfig.yaml')
    assert.match(readFileSync(kubeconfig, 'utf8'), /127\.0\.0\.1:16443/)
    // Under the operator's own profile, as the deploy commands sign in
    assert.deepEqual(
      calls.map((call) => [call.file, ...call.args.slice(0, 2)].join(' ')),
      ['scw config get', 'scw secret version'],
    )
    for (const call of [...calls, ...started]) assert.equal(call.env.SCW_PROFILE, 'opos-land-dev')
    assert.equal(ssh[0].opened, 'proxmox.example.org')
    assert.deepEqual(started, [
      {
        file: 'kubectl',
        args: [
          '--kubeconfig',
          kubeconfig,
          '--namespace',
          'watch',
          'port-forward',
          'deploy/watch',
          '8081:8080',
        ],
        env: started[0].env,
      },
    ])
    assert.deepEqual(opened, [['xdg-open', 'http://localhost:8081']])
    assert.deepEqual(out, [
      'Gatus of dev: http://localhost:8081',
      `kubectl for its cluster: KUBECONFIG=${kubeconfig} kubectl ...`,
      'Ctrl-C closes the tunnel.',
    ])
    assert.deepEqual(timeline, [
      'tunnel opened',
      'forward started',
      'forward closed',
      'tunnel closed',
    ])
  })

  it('opens no SSH tunnel to a Kapsule cluster', async () => {
    const { code, ssh, started, root } = await gatus(['staging'])
    assert.equal(code, 0)
    assert.deepEqual(ssh, [])
    assert.equal(
      readFileSync(join(root, 'infra/live/staging/.kubeconfig.yaml'), 'utf8'),
      KUBECONFIG,
    )
    assert.equal(started.length, 1)
  })

  // The tool runs beside tool:argo, whose port is 8080
  it("forwards to the Deployment, the namespace and the port of the watcher's module", () => {
    const module = readFileSync(join(ROOT, 'infra/modules/watch/main.tf'), 'utf8')
    const variables = readFileSync(join(ROOT, 'infra/modules/watch/variables.tf'), 'utf8')
    assert.match(
      variables,
      new RegExp(`variable "namespace" \\{[^}]*default\\s+=\\s+"${NAMESPACE}"`),
    )
    const deployment = module.match(/resource "kubernetes_deployment_v1" "this" \{[\s\S]*?\n\}/)[0]
    assert.match(
      deployment,
      new RegExp(`^    name\\s+=\\s+"${TARGET.replace('deploy/', '')}"$`, 'm'),
    )
    assert.match(deployment, new RegExp(`container_port\\s+=\\s+${TARGET_PORT}\\b`))
  })

  it('passes on what the port-forward prints and returns its status', async () => {
    const lines = ['unable to listen on any of the requested ports: [{8081 8080}]']
    const { code, opened, printed } = await gatus(['dev'], { lines, code: 1 })
    assert.equal(code, 1)
    assert.deepEqual(opened, [])
    assert.equal(printed.join(''), `${lines[0]}\n`)
  })

  it('closes the SSH tunnel when the port-forward cannot start', async () => {
    const { code, out, ssh } = await gatus(['dev'], { forwardFails: true })
    assert.equal(code, 1)
    assert.equal(out.at(-1), 'spawn kubectl ENOENT')
    assert.deepEqual(ssh.slice(1), [{ closed: 'proxmox.example.org' }])
  })

  it('stops when the SSH tunnel does not open, and starts no port-forward', async () => {
    const { code, out, started } = await gatus(['dev'], { ssh: { fails: true } })
    assert.equal(code, 1)
    assert.deepEqual(out, ['ssh proxmox.example.org exited with 255'])
    assert.deepEqual(started, [])
  })

  it('asks for a sign-in when the operator’s profile has no key', async () => {
    const { code, out } = await gatus(['dev'], { state: { accessKey: '' } })
    assert.equal(code, 1)
    assert.deepEqual(out, ['scw has no profile opos-land-dev: pnpm deploy:login dev first'])
  })

  it('names mise when a tool is missing', async () => {
    const { code, out } = await gatus(['dev'], { state: { missing: 'scw' } })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'scw could not run (spawnSync scw ENOENT): run it through mise, as mise run tool:gatus',
    ])
  })

  it('names the environments that run the watcher when none or another is given', async () => {
    const synopsis = 'usage: pnpm tool:gatus <environment>, one of dev, staging'
    for (const args of [[], ['qa'], ['production'], ['dev', 'staging'], ['--port=1', 'dev']]) {
      const { code, out, calls } = await gatus(args)
      assert.equal(code, 2, args.join(' '))
      assert.deepEqual(out, [synopsis])
      assert.deepEqual(calls, [])
    }
  })

  it('tells what it does and who runs it on --help or -h, and runs nothing', async () => {
    for (const args of [['--help'], ['dev', '-h']]) {
      const { code, out, calls } = await gatus(args)
      assert.equal(code, 0)
      assert.equal(out[0], 'usage: pnpm tool:gatus <environment>, one of dev, staging')
      assert.match(out.join('\n'), /port-forward/)
      assert.match(out.join('\n'), /deploy:login/)
      assert.deepEqual(calls, [])
    }
  })
})
