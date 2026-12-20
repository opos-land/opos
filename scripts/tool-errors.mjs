#!/usr/bin/env node
// pnpm tool:errors <environment>: the error tracker's web view of an environment's cluster, which
// has no address of its own (infra/README.md, The error tracker). It writes the cluster's
// kubeconfig as tool:kubeconfig does, opens the SSH tunnel of a k3s cluster, prints the tracker's
// one account and its password, opens the port-forward on localhost:8000, the address the
// tracker's alert mails link to, and once it is up the default browser; Ctrl-C closes both. It
// prints a secret, so an operator runs it; pnpm errors reads the tracker without one.

import { spawn, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openTunnel } from './cluster-tunnel.mjs'
import { PORT, forwardTracker, reachCluster, secretValue } from './errors.mjs'
import { opener } from './port-forward.mjs'
import { environments, failure, runTool } from './tool-kubeconfig.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
// The tracker's BASE_URL in infra/k8s/base/errors.yaml
const URL = `http://localhost:${PORT}`

/** The account the tracker's setup keeps, as its Deployment names it. */
function adminOf({ kubectl, vars }, run) {
  const read = run(
    'kubectl',
    [
      ...kubectl,
      'get',
      'deployment',
      'errors',
      '--output',
      'jsonpath={.spec.template.spec.initContainers[0].env[?(@.name=="ERRORS_ADMIN_EMAIL")].value}',
    ],
    { env: vars },
  )
  return read.status === 0 && read.stdout
    ? read.stdout.trim()
    : '(see ERRORS_ADMIN_EMAIL of the Deployment errors)'
}

/**
 * Opens the error tracker of the environment named in `args` and keeps its port-forward until it
 * closes; the exit status. The tools are passed in as tool:argo's are.
 */
export async function main(
  args,
  {
    root = ROOT,
    env = process.env,
    run = runTool,
    /* node:coverage ignore next 2 */
    forward = (file, words, options) =>
      spawn(file, words, { ...options, stdio: ['ignore', 'pipe', 'inherit'] }),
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
  const synopsis = `usage: pnpm tool:errors <environment>, one of ${known.map((e) => e.name).join(', ')}`
  if (args.some((arg) => arg === '--help' || arg === '-h')) {
    for (const line of [
      synopsis,
      '',
      "Opens the error tracker's web view of an environment's cluster in the default browser,",
      `through a kubectl port-forward to ${URL}, and prints its account and password. pnpm errors`,
      'reads the same issues on the command line without a password.',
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

  let cluster
  let code
  try {
    cluster = await reachCluster(environment, { root, env, run, sshTunnel, command: 'tool:errors' })
    const password = secretValue(cluster, 'ERRORS_ADMIN_PASSWORD', run)
    if (!password)
      throw failure(
        `${environment.name} holds no admin password in the secret errors: has a release with the error tracker run?`,
      )
    log(`The error tracker of ${environment.name}: ${URL}`)
    log(`  user      ${adminOf(cluster, run)}`)
    log(`  password  ${password}`)
    log('Ctrl-C closes the tunnel.')

    const { child, listening } = forwardTracker(cluster, { forward, local: PORT, print })
    const closed = new Promise((resolve) => child.on('close', (status) => resolve(status ?? 1)))
    listening.then(
      () => {
        const [command, commandArgs] = opener(URL, { env, platform })
        // Only a command that did not start failed: explorer.exe exits with 1 when it opened the page
        const result = open(command, commandArgs, { stdio: 'ignore' })
        if (result.error)
          error(
            `tool:errors could not open a browser (${result.error.message}): open ${URL} yourself.`,
          )
      },
      // A port-forward that ends without listening ends the session below, with its status
      () => {},
    )
    code = await closed
  } catch (stopped) {
    error(stopped.message)
    code = stopped.exitCode ?? 1
  }
  cluster?.close()
  return code
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2))
}
