#!/usr/bin/env node
// pnpm tool:argo <environment>: Argo CD's web view of an environment's cluster, which has no
// address of its own and is reached by a port-forward alone (infra/README.md, Production). Under
// the operator's own profile of scw, the one the deploy commands sign in, it writes the cluster's
// kubeconfig beside the environment's settings as .kubeconfig.yaml, which git ignores and which
// holds no secret: kubectl asks scw for a token on every call. It prints the initial password of
// Argo CD's admin, opens the tunnel and, once the tunnel is up, the default browser; Ctrl-C
// closes it.

import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { operatorProfile, setting } from './deploy.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 8080
const URL = `http://localhost:${PORT}`
// The Helm release of Argo CD in the cluster-addons module: its namespace and its server's Service
const NAMESPACE = 'argocd'
const SERVICE = 'svc/argo-cd-argocd-server'

/** An error that names its exit status. */
const failure = (message, exitCode = 1) => Object.assign(new Error(message), { exitCode })

/** Runs a tool: what it printed and its status, or the error of one that did not start. */
export function runTool(file, args, { env }) {
  const { status, stdout, error } = spawnSync(file, args, {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  return error ? { error } : { status, stdout }
}

/** The command that opens `url` in the default browser; under WSL the browser is Windows'. */
export function opener(url, { env, platform }) {
  if (env.WSL_DISTRO_NAME || platform === 'win32') return ['explorer.exe', [url]]
  return [platform === 'darwin' ? 'open' : 'xdg-open', [url]]
}

/** The environments of infra/live whose settings name a cluster, each with those settings. */
function environments(root) {
  const live = join(root, 'infra/live')
  return readdirSync(live)
    .sort()
    .filter((name) => existsSync(join(live, name, 'env.yaml')))
    .map((name) => ({ name, text: readFileSync(join(live, name, 'env.yaml'), 'utf8') }))
    .filter(({ text }) => setting(text, 'cluster', 'name') !== '')
}

/**
 * Opens Argo CD of the environment named in `args` and keeps its tunnel until it closes; the exit
 * status. `run` runs a tool to its end, `forward` starts the tunnel, `open` the browser; `print`
 * passes on what the tunnel prints.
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
      "cluster's kubeconfig is written to infra/live/<environment>/.kubeconfig.yaml, for kubectl",
      'by hand. Ctrl-C closes the tunnel.',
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

  const { name, text } = environment
  const project = setting(text, 'scaleway', 'project')
  const cluster = setting(text, 'cluster', 'name')
  const region = setting(text, 'cluster', 'region')
  const vars = { ...env, ...operatorProfile(env, name, project) }
  /** What a tool printed; one that does not start or fails stops the command. */
  const call = (file, words) => {
    const result = run(file, words, { env: vars })
    if (result.error) {
      throw failure(
        `${file} could not run (${result.error.message}): run it through mise, as mise run tool:argo`,
      )
    }
    if (result.status !== 0) throw failure(`${file} ${words.join(' ')} failed`, result.status)
    return result.stdout
  }

  try {
    if (call('scw', ['config', 'get', 'access-key']).trim() === '')
      throw failure(`scw has no profile ${project}: pnpm deploy:login ${name} first`)
    const projectId = setting(text, 'scaleway', 'project_id')
    const listed = call('scw', [
      'k8s',
      'cluster',
      'list',
      `region=${region}`,
      `name=${cluster}`,
      `project-id=${projectId}`,
      '-o',
      'json',
    ])
    // scw's name filter matches a part of the name
    const id = JSON.parse(listed).find((candidate) => candidate.name === cluster)?.id
    if (!id)
      throw failure(`no cluster ${cluster} in ${region}: apply the cluster unit of ${name} first`)
    const kubeconfig = join(root, 'infra/live', name, '.kubeconfig.yaml')
    writeFileSync(kubeconfig, call('scw', ['k8s', 'kubeconfig', 'get', id, `region=${region}`]), {
      mode: 0o600,
    })
    chmodSync(kubeconfig, 0o600)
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

    const tunnel = forward('kubectl', [...kubectl, 'port-forward', SERVICE, `${PORT}:80`], {
      env: vars,
    })
    let opened = false
    tunnel.stdout.setEncoding('utf8')
    tunnel.stdout.on('data', (chunk) => {
      print(chunk)
      if (opened || !chunk.includes('Forwarding from')) return
      opened = true
      const [command, commandArgs] = opener(URL, { env, platform })
      // Only a command that did not start failed: explorer.exe exits with 1 when it opened the page
      const result = open(command, commandArgs, { stdio: 'ignore' })
      if (result.error)
        error(`tool:argo could not open a browser (${result.error.message}): open ${URL} yourself.`)
    })
    return await new Promise((resolve) => tunnel.on('close', (code) => resolve(code ?? 1)))
  } catch (stopped) {
    error(stopped.message)
    return stopped.exitCode ?? 1
  }
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2))
}
