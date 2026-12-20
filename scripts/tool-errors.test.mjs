import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { describe, it } from 'node:test'
import { main } from './tool-errors.mjs'

const CLUSTER_ID = '7c299572-981c-46b6-92d4-84ff185e8ebf'

const ENV_YAML = [
  'scaleway:',
  '  project: opos-land-production',
  '  project_id: 0568c142-f302-425e-ab8e-e6d327469430',
  '  region: fr-par',
  '',
  'cluster:',
  '  name: opos-production',
  '  kind: kapsule',
  '  region: nl-ams',
  '',
].join('\n')

function repository() {
  const root = mkdtempSync(join(tmpdir(), 'tool-errors-'))
  mkdirSync(join(root, 'infra/live/production'), { recursive: true })
  writeFileSync(join(root, 'infra/live/production/env.yaml'), ENV_YAML)
  return root
}

/** scw and kubectl: the cluster, its kubeconfig, the errors secret and the tracker's Deployment. */
function fakeRun({ password = 'tracker-password', noPassword = false, noAdmin = false } = {}) {
  const calls = []
  const run = (file, args, { env }) => {
    calls.push({ file, args, env })
    const line = [file, ...args].join(' ')
    if (line === 'scw config get access-key') return { status: 0, stdout: 'SCWOPERATOR\n' }
    if (line.startsWith('scw k8s cluster list'))
      return { status: 0, stdout: JSON.stringify([{ id: CLUSTER_ID, name: 'opos-production' }]) }
    if (line.startsWith('scw k8s kubeconfig get'))
      return { status: 0, stdout: 'apiVersion: v1\nkind: Config\n' }
    if (line.includes('get secret errors')) {
      if (noPassword) return { status: 1, stdout: '' }
      return { status: 0, stdout: Buffer.from(password).toString('base64') }
    }
    if (line.includes('get deployment errors'))
      return noAdmin ? { status: 1, stdout: '' } : { status: 0, stdout: 'admin@opos.land' }
    throw new Error(`unexpected call: ${line}`)
  }
  return { calls, run }
}

/** kubectl port-forward: says where it listens and then exits with `code`. */
function fakeForward({ code = 0, listens = true } = {}) {
  const started = []
  const forward = (file, args, { env }) => {
    const child = new EventEmitter()
    child.stdout = new PassThrough()
    child.kill = () => {}
    started.push({ file, args, env })
    setImmediate(() => {
      child.stdout.write(
        listens
          ? 'Forwarding from 127.0.0.1:8000 -> 8000\n'
          : 'unable to listen on port 8000: address already in use\n',
      )
      child.stdout.end()
      setImmediate(() => child.emit('close', code))
    })
    return child
  }
  return { started, forward }
}

async function toolErrors(args, options = {}) {
  const tools = fakeRun(options.state)
  const tunnel = fakeForward(options.forward)
  const opened = []
  const out = []
  const code = await main(args, {
    root: repository(),
    env: { HOME: '/home/op', WSL_DISTRO_NAME: undefined },
    run: tools.run,
    forward: options.forwardFails
      ? () => {
          throw new Error('spawn kubectl ENOENT')
        }
      : tunnel.forward,
    sshTunnel: async () => ({ close: () => {} }),
    open: (file, words) => (opened.push([file, ...words]), options.openResult ?? { status: 0 }),
    platform: 'linux',
    log: (line) => out.push(line),
    error: (line) => out.push(line),
    print: () => {},
  })
  return { code, out, opened, calls: tools.calls, ...tunnel }
}

describe('main', () => {
  it("opens the tracker's web view on localhost:8000, the address its alert mails link to", async () => {
    const { code, started, opened } = await toolErrors(['production'])
    assert.equal(code, 0)
    assert.deepEqual(started[0].args.slice(-3), ['port-forward', 'svc/errors', '8000:8000'])
    assert.deepEqual(opened, [['xdg-open', 'http://localhost:8000']])
  })

  it('prints the admin the tracker signs in, read from its Deployment, and its password', async () => {
    const { out, calls } = await toolErrors(['production'])
    const text = out.join('\n')
    assert.match(text, /user +admin@opos\.land/)
    assert.match(text, /password +tracker-password/)
    const secret = calls.find(({ args }) => args.includes('secret'))
    assert.ok(secret.args.includes('jsonpath={.data.ERRORS_ADMIN_PASSWORD}'))
  })

  it('stops before the port-forward when the cluster holds no password', async () => {
    const { code, out, started } = await toolErrors(['production'], {
      state: { noPassword: true },
    })
    assert.equal(code, 1)
    assert.match(out.join('\n'), /no admin password in the secret errors/)
    assert.equal(started.length, 0)
  })

  it('points at the Deployment when it cannot read the account from it', async () => {
    const { out } = await toolErrors(['production'], { state: { noAdmin: true } })
    assert.match(out.join('\n'), /user +\(see ERRORS_ADMIN_EMAIL of the Deployment errors\)/)
  })

  it('says to open the address by hand when no browser starts', async () => {
    const { code, out } = await toolErrors(['production'], {
      openResult: { error: new Error('spawnSync xdg-open ENOENT') },
    })
    assert.equal(code, 0)
    assert.match(out.join('\n'), /could not open a browser .*open http:\/\/localhost:8000 yourself/)
  })

  it('fails when the port-forward ends by a signal', async () => {
    const { code } = await toolErrors(['production'], { forward: { code: null } })
    assert.equal(code, 1)
  })

  it('opens no browser when the port-forward ends without listening, and ends with its status', async () => {
    const { code, opened } = await toolErrors(['production'], {
      forward: { code: 1, listens: false },
    })
    assert.equal(code, 1)
    assert.deepEqual(opened, [])
  })

  it('fails when kubectl does not start', async () => {
    const { code, out } = await toolErrors(['production'], { forwardFails: true })
    assert.equal(code, 1)
    assert.match(out.join('\n'), /spawn kubectl ENOENT/)
  })

  it('explains itself on --help, and that an agent never runs it', async () => {
    const { code, out } = await toolErrors(['-h'])
    assert.equal(code, 0)
    assert.match(out.join('\n'), /never by an agent/)
  })

  it('refuses an environment it does not know', async () => {
    const { code, out } = await toolErrors(['staging'])
    assert.equal(code, 2)
    assert.match(out.join('\n'), /^usage: pnpm tool:errors <environment>/)
  })
})
