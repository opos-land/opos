import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, it } from 'node:test'
import { opener, portForward } from './port-forward.mjs'

/** kubectl port-forward: prints `lines` and then closes with `code`. */
function fakeForward(lines, code = 0) {
  const started = []
  const forward = (file, args, { env }) => {
    const child = new EventEmitter()
    child.stdout = new PassThrough()
    started.push({ file, args, env })
    setImmediate(() => {
      for (const line of lines) child.stdout.write(`${line}\n`)
      child.stdout.end()
      setImmediate(() => child.emit('close', code))
    })
    return child
  }
  return { started, forward }
}

/** portForward with kubectl and the browser faked. */
async function forwarded({
  lines = ['Forwarding from 127.0.0.1:9000 -> 80'],
  code,
  openResult,
} = {}) {
  const { started, forward } = fakeForward(lines, code)
  const opened = []
  const errors = []
  const printed = []
  const status = await portForward(
    {
      kubectl: ['--kubeconfig', '/k', '--namespace', 'ns'],
      target: 'svc/web',
      port: 9000,
      targetPort: 80,
      url: 'http://localhost:9000',
      command: 'tool:web',
    },
    {
      env: {},
      vars: { SCW_PROFILE: 'p' },
      forward,
      open: (file, args) => (opened.push([file, ...args]), openResult ?? { status: 0 }),
      platform: 'linux',
      print: (text) => printed.push(text),
      error: (line) => errors.push(line),
    },
  )
  return { status, started, opened, errors, printed }
}

describe('opener', () => {
  it('opens the browser with open on macOS, and Windows’ own under WSL and on Windows', () => {
    const url = 'http://localhost:8080'
    assert.deepEqual(opener(url, { env: {}, platform: 'darwin' }), ['open', [url]])
    assert.deepEqual(opener(url, { env: {}, platform: 'linux' }), ['xdg-open', [url]])
    assert.deepEqual(opener(url, { env: {}, platform: 'win32' }), ['explorer.exe', [url]])
    assert.deepEqual(opener(url, { env: { WSL_DISTRO_NAME: 'Ubuntu' }, platform: 'linux' }), [
      'explorer.exe',
      [url],
    ])
  })
})

describe('portForward', () => {
  it('forwards the port to the target under the environment it is given', async () => {
    const { status, started } = await forwarded()
    assert.equal(status, 0)
    assert.deepEqual(started, [
      {
        file: 'kubectl',
        args: ['--kubeconfig', '/k', '--namespace', 'ns', 'port-forward', 'svc/web', '9000:80'],
        env: { SCW_PROFILE: 'p' },
      },
    ])
  })

  it('passes on what kubectl prints and opens the browser once, when it is up', async () => {
    const lines = [
      'Forwarding from 127.0.0.1:9000 -> 80',
      'Forwarding from [::1]:9000 -> 80',
      'Handling connection for 9000',
    ]
    const { opened, printed } = await forwarded({ lines })
    assert.deepEqual(opened, [['xdg-open', 'http://localhost:9000']])
    assert.equal(printed.join(''), `${lines.join('\n')}\n`)
  })

  it('opens nothing when the port-forward never comes up, and returns its status', async () => {
    const lines = ['unable to listen on any of the requested ports: [{9000 80}]']
    const { status, opened } = await forwarded({ lines, code: 1 })
    assert.equal(status, 1)
    assert.deepEqual(opened, [])
  })

  it('takes a port-forward closed by a signal for a failure', async () => {
    const { status } = await forwarded({ code: null })
    assert.equal(status, 1)
  })

  it('keeps the port-forward when no browser opens, and says where to go', async () => {
    const openResult = { error: new Error('spawnSync xdg-open ENOENT') }
    const { status, errors } = await forwarded({ openResult })
    assert.equal(status, 0)
    assert.deepEqual(errors, [
      'tool:web could not open a browser (spawnSync xdg-open ENOENT): open http://localhost:9000 yourself.',
    ])
  })
})
