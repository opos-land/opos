import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createServer } from 'node:net'
import { describe, it } from 'node:test'
import { nodeReach, nodeStart, openTunnel, tunnelArgs } from './cluster-tunnel.mjs'

const CLUSTER = {
  sshHost: 'proxmox.example.org',
  sshPort: '2221',
  apiAddress: '10.10.10.2:6443',
  tunnelPort: '16443',
}

/** ssh as a child that exits with `code` once `exitAfter` reaches have failed, if ever. */
function fakeSsh({ exitAfter, code = 255 } = {}) {
  const started = []
  const killed = []
  const start = (file, args, options) => {
    const child = new EventEmitter()
    child.kill = () => killed.push(file)
    started.push({ file, args, options, child })
    return child
  }
  // Before ssh starts, the port is free
  const exitNow = () => started.at(-1)?.child.emit('exit', code)
  return { start, started, killed, exitNow, exitAfter }
}

describe('tunnelArgs', () => {
  it("forwards a port of this machine's loopback alone to the API server, through the host's SSH port", () => {
    assert.deepEqual(tunnelArgs(CLUSTER), [
      '-N',
      '-o',
      'ExitOnForwardFailure=yes',
      '-o',
      'BatchMode=yes',
      '-o',
      'ServerAliveInterval=30',
      '-L',
      '127.0.0.1:16443:10.10.10.2:6443',
      '-p',
      '2221',
      'proxmox.example.org',
    ])
  })
})

describe('openTunnel', () => {
  it('starts ssh with the environment given and returns once the port answers', async () => {
    const ssh = fakeSsh()
    const reached = []
    let answers = 3
    const tunnel = await openTunnel(CLUSTER, {
      env: { HOME: '/home/op' },
      start: ssh.start,
      reach: async (port) => {
        reached.push(port)
        // Free before ssh starts, then closed once, then the tunnel's
        return --answers === 0
      },
      sleep: async () => {},
    })
    assert.equal(ssh.started.length, 1)
    assert.equal(ssh.started[0].file, 'ssh')
    assert.deepEqual(ssh.started[0].args, tunnelArgs(CLUSTER))
    assert.deepEqual(ssh.started[0].options, { env: { HOME: '/home/op' } })
    assert.deepEqual(reached, ['16443', '16443', '16443'])
    assert.deepEqual(ssh.killed, [])
    tunnel.close()
    assert.deepEqual(ssh.killed, ['ssh'])
  })

  it('stops when ssh exits before the port answers, naming the host to sign in to', async () => {
    const ssh = fakeSsh()
    await assert.rejects(
      openTunnel(CLUSTER, {
        env: {},
        start: ssh.start,
        reach: async () => {
          ssh.exitNow()
          return false
        },
        sleep: async () => {},
      }),
      (error) => {
        assert.equal(error.exitCode, 1)
        assert.equal(
          error.message,
          "ssh -p 2221 proxmox.example.org exited with 255 before the tunnel to 10.10.10.2:6443 opened: ssh must know the host's key, which ssh -p 2221 proxmox.example.org asks you to check once, sign you in with a key through ssh-agent, and reach 10.10.10.2:6443",
        )
        return true
      },
    )
  })

  // Something else on the port, such as a tunnel left open, would take the cluster's client key
  it('starts no ssh while something already listens on the port', async () => {
    const ssh = fakeSsh()
    await assert.rejects(
      openTunnel(CLUSTER, { env: {}, start: ssh.start, reach: async () => true }),
      (error) => {
        assert.equal(error.exitCode, 1)
        assert.equal(
          error.message,
          '127.0.0.1:16443 already answers: stop what listens there, such as a tunnel left open, or change cluster.tunnel_port in env.yaml',
        )
        return true
      },
    )
    assert.deepEqual(ssh.started, [])
  })

  // ssh exits when it cannot forward the port, which then answers for something else
  it('stops when ssh exits, even once the port answers', async () => {
    const ssh = fakeSsh()
    let reaches = 0
    await assert.rejects(
      openTunnel(CLUSTER, {
        env: {},
        start: ssh.start,
        reach: async () => {
          if (++reaches === 1) return false
          ssh.exitNow()
          return true
        },
        sleep: async () => {},
      }),
      /ssh -p 2221 proxmox\.example\.org exited with 255 before the tunnel/,
    )
  })

  it('names a signal for an ssh that was stopped', async () => {
    const ssh = fakeSsh({ code: null })
    await assert.rejects(
      openTunnel(CLUSTER, {
        env: {},
        start: ssh.start,
        reach: async () => {
          ssh.exitNow()
          return false
        },
        sleep: async () => {},
      }),
      /ssh -p 2221 proxmox\.example\.org exited with a signal before the tunnel/,
    )
  })

  it('stops ssh and gives up when the port does not answer in time', async () => {
    const ssh = fakeSsh()
    let slept = 0
    await assert.rejects(
      openTunnel(CLUSTER, {
        env: {},
        start: ssh.start,
        reach: async () => false,
        sleep: async (ms) => {
          slept += ms
        },
        waitMs: 1000,
      }),
      (error) => {
        assert.equal(
          error.message,
          'the tunnel through proxmox.example.org to 10.10.10.2:6443 did not open within 1 s',
        )
        return true
      },
    )
    assert.equal(slept, 1000)
    assert.deepEqual(ssh.killed, ['ssh'])
  })
})

describe('nodeReach', () => {
  it('tells whether something listens on a port of the loopback', async () => {
    const server = createServer((socket) => socket.end())
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    assert.equal(await nodeReach(String(port)), true)
    await new Promise((resolve) => server.close(resolve))
    assert.equal(await nodeReach(String(port)), false)
  })
})

describe('nodeStart', () => {
  it('starts a process that can be stopped', async () => {
    const child = nodeStart('node', ['-e', 'setInterval(() => {}, 1000)'], { env: process.env })
    const exited = new Promise((resolve) => child.on('exit', (code, signal) => resolve(signal)))
    child.kill()
    assert.equal(await exited, 'SIGTERM')
  })
})
