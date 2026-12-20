#!/usr/bin/env node
// pnpm tool:argo <environment>: Argo CD's web view of an environment's cluster, which has no
// address of its own and is reached by a port-forward alone (infra/README.md); never a cluster
// whose Argo CD is shared with other tenants, which their managers open. It writes the
// cluster's kubeconfig as tool:kubeconfig does, opens the SSH tunnel of a k3s cluster, prints the
// initial password of Argo CD's admin, opens the port-forward and, once it is up, the default
// browser; Ctrl-C closes both.

import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openTunnel } from './cluster-tunnel.mjs'
import { nodeForward, portForward } from './port-forward.mjs'
import { addOnsShared, environments, runTool, writeKubeconfig } from './tool-kubeconfig.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 8080
const URL = `http://localhost:${PORT}`
// The Helm release of Argo CD in the cluster-addons module: its namespace and its server's Service
const NAMESPACE = 'argocd'
const SERVICE = 'svc/argo-cd-argocd-server'

/**
 * Opens Argo CD of the environment named in `args` and keeps its tunnel until it closes; the exit
 * status. `run` runs a tool to its end, `forward` starts the tunnel, `sshTunnel` opens the SSH
 * tunnel of a k3s cluster, `open` the browser; `print` passes on what the tunnel prints.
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
  const known = environments(root)
  const synopsis = `usage: pnpm tool:argo <environment>, one of ${known.map((e) => e.name).join(', ')}`
  if (args.some((arg) => arg === '--help' || arg === '-h')) {
    for (const line of [
      synopsis,
      '',
      "Opens Argo CD's web view of an environment's cluster in the default browser, through a",
      `kubectl port-forward to ${URL}, and prints the initial password of its admin. The`,
      "cluster's kubeconfig is written to infra/live/<environment>/.kubeconfig.yaml, as",
      "tool:kubeconfig writes it, and a k3s cluster's API server is reached through an SSH",
      'tunnel. Ctrl-C closes the tunnels.',
      '',
      'Run by an operator, under their own key; never by an agent. Sign in with',
      'pnpm deploy:login <environment> first.',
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
  // Its admin is not OPOS's, nor is the address it is reached at
  if (addOnsShared(environment.text)) {
    error(
      `${name}'s Argo CD is the cluster's, shared with its other tenants: open it as infra/README.md says, under the account the cluster's managers gave you`,
    )
    return 1
  }
  let ssh
  try {
    const { kubeconfig, vars, tunnel } = writeKubeconfig(environment, {
      root,
      env,
      run,
      command: 'tool:argo',
    })
    if (tunnel) ssh = await sshTunnel(tunnel, { env: vars })
    const kubectl = ['--kubeconfig', kubeconfig, '--namespace', NAMESPACE]

    // Gone once someone set the admin's password and deleted the secret, as Argo CD advises
    const secret = run(
      'kubectl',
      [
        ...kubectl,
        'get',
        'secret',
        'argocd-initial-admin-secret',
        '--output',
        'jsonpath={.data.password}',
      ],
      { env: vars },
    )
    const password =
      secret.status === 0
        ? Buffer.from(secret.stdout, 'base64').toString('utf8')
        : 'the initial one is gone: the one set in its place'
    log(`Argo CD of ${name}: ${URL}`)
    log('  user      admin')
    log(`  password  ${password}`)
    log(`kubectl for its cluster: KUBECONFIG=${kubeconfig} kubectl ...`)
    log('Ctrl-C closes the tunnel.')

    const code = await portForward(
      {
        kubectl,
        target: SERVICE,
        port: PORT,
        targetPort: 80,
        url: URL,
        command: 'tool:argo',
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
