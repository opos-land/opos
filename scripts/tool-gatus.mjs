#!/usr/bin/env node
// pnpm tool:gatus <environment>: the page of the outside watcher, Gatus, which an environment's
// cluster runs to watch production
// (docs/adr/0192-watch-production-from-outside-with-gatus-on-devs-k3s.md) and which no host
// routes to (infra/README.md, The watcher). It writes the cluster's kubeconfig as tool:kubeconfig
// does, opens the SSH tunnel of a k3s cluster, the port-forward to Gatus and, once it is up, the
// default browser; Ctrl-C closes both. It prints no secret.

import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openTunnel } from './cluster-tunnel.mjs'
import { setting } from './deploy.mjs'
import { nodeForward, portForward } from './port-forward.mjs'
import { environments, runTool, writeKubeconfig } from './tool-kubeconfig.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
// Beside tool:argo's 8080 and tool:errors' 8000
const PORT = 8081
const URL = `http://localhost:${PORT}`
// The namespace, the Deployment and the port of infra/modules/watch
export const NAMESPACE = 'watch'
export const TARGET = 'deploy/watch'
export const TARGET_PORT = 8080

/**
 * Opens Gatus of the environment named in `args` and keeps its tunnel until it closes; the exit
 * status. `run` runs a tool to its end, `forward` starts the port-forward, `sshTunnel` opens the
 * SSH tunnel of a k3s cluster, `open` the browser; `print` passes on what the port-forward prints.
 */
export async function main(
  args,
  {
    root = ROOT,
    env = process.env,
    run = runTool,
    forward = nodeForward,
    sshTunnel = openTunnel,
    open = spawnSync,
    platform = process.platform,
    log = console.log,
    error = console.error,
    /* node:coverage ignore next */
    print = (text) => process.stdout.write(text),
  } = {},
) {
  // The environments whose settings place the watcher
  const known = environments(root).filter(({ text }) => setting(text, 'watch', 'host') !== '')
  const synopsis = `usage: pnpm tool:gatus <environment>, one of ${known.map((e) => e.name).join(', ')}`
  if (args.some((arg) => arg === '--help' || arg === '-h')) {
    for (const line of [
      synopsis,
      '',
      "Opens the page of the outside watcher, Gatus, in an environment's cluster in the default",
      `browser, through a kubectl port-forward to ${URL}. The cluster's kubeconfig is written`,
      'to infra/live/<environment>/.kubeconfig.yaml, as tool:kubeconfig writes it, and a k3s',
      "cluster's API server is reached through an SSH tunnel. Ctrl-C closes the tunnels.",
      '',
      'Run by an operator, under their own key. Sign in with pnpm deploy:login <environment>',
      'first.',
    ])
      log(line)
    return 0
  }
  const environment = known.find(({ name }) => args.length === 1 && args[0] === name)
  if (!environment) {
    error(synopsis)
    return 2
  }

  const { name } = environment
  let ssh
  try {
    const { kubeconfig, vars, tunnel } = writeKubeconfig(environment, {
      root,
      env,
      run,
      command: 'tool:gatus',
    })
    if (tunnel) ssh = await sshTunnel(tunnel, { env: vars })
    log(`Gatus of ${name}: ${URL}`)
    log(`kubectl for its cluster: KUBECONFIG=${kubeconfig} kubectl ...`)
    log('Ctrl-C closes the tunnel.')
    const code = await portForward(
      {
        kubectl: ['--kubeconfig', kubeconfig, '--namespace', NAMESPACE],
        target: TARGET,
        port: PORT,
        targetPort: TARGET_PORT,
        url: URL,
        command: 'tool:gatus',
      },
      { env, vars, forward, open, platform, print, error },
    )
    ssh?.close()
    return code
  } catch (stopped) {
    ssh?.close()
    error(stopped.message)
    return stopped.exitCode ?? 1
  }
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2))
}
