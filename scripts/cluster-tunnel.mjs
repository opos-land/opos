// The SSH tunnel to the API server of a k3s cluster, Dev's, in a VM on the team's Proxmox server
// (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md): the API server answers
// on the VM's network alone, and an operator reaches it from a port of their machine's loopback
// through the Proxmox host, with their own SSH key, for the length of a command. ssh runs in batch
// mode, so a key it cannot use without asking stops it instead of a prompt the commands share.

import { spawn } from 'node:child_process'
import { connect } from 'node:net'

/** An error that names its exit status. */
const failure = (message, exitCode = 1) => Object.assign(new Error(message), { exitCode })

/** ssh's arguments for the tunnel of `cluster`, as tool-kubeconfig.mjs reads it from env.yaml. */
export const tunnelArgs = ({ sshHost, sshPort, apiAddress, tunnelPort }) => [
  '-N',
  '-o',
  'ExitOnForwardFailure=yes',
  '-o',
  'BatchMode=yes',
  '-o',
  'ServerAliveInterval=30',
  '-L',
  `127.0.0.1:${tunnelPort}:${apiAddress}`,
  '-p',
  sshPort,
  sshHost,
]

/* node:coverage ignore next 2 */
const nodeSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Starts a process in the background, its errors on the terminal. */
export const nodeStart = (file, args, { env }) =>
  spawn(file, args, { env, stdio: ['ignore', 'ignore', 'inherit'] })

/** Whether something listens on `port` of the loopback. */
export const nodeReach = (port) =>
  new Promise((resolve) => {
    const socket = connect(Number(port), '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
  })

/**
 * Opens the tunnel of `cluster` and waits until its port answers: `close` stops it. Stops when the
 * port already answers before ssh starts, when ssh exits first, or when the port does not answer
 * within `waitMs`.
 */
export async function openTunnel(
  cluster,
  { env, start = nodeStart, reach = nodeReach, sleep = nodeSleep, waitMs = 15000 },
) {
  const { sshHost, sshPort, apiAddress, tunnelPort } = cluster
  // What already answers there would take the cluster's traffic, its client key among it
  if (await reach(tunnelPort)) {
    throw failure(
      `127.0.0.1:${tunnelPort} already answers: stop what listens there, such as a tunnel left open, or change cluster.tunnel_port in env.yaml`,
    )
  }
  const child = start('ssh', tunnelArgs(cluster), { env })
  let exited
  child.on('exit', (code) => {
    exited = code === null ? 'a signal' : String(code)
  })
  for (let waited = 0; ; waited += 250) {
    const answers = await reach(tunnelPort)
    if (exited !== undefined) {
      throw failure(
        `ssh -p ${sshPort} ${sshHost} exited with ${exited} before the tunnel to ${apiAddress} opened: ssh must know the host's key, which ssh -p ${sshPort} ${sshHost} asks you to check once, sign you in with a key through ssh-agent, and reach ${apiAddress}`,
      )
    }
    if (answers) return { close: () => child.kill() }
    if (waited >= waitMs) {
      child.kill()
      throw failure(
        `the tunnel through ${sshHost} to ${apiAddress} did not open within ${waitMs / 1000} s`,
      )
    }
    await sleep(250)
  }
}
