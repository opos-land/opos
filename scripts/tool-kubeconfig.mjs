#!/usr/bin/env node
// pnpm tool:kubeconfig <environment>: the kubeconfig of an environment's cluster, for kubectl by
// hand (infra/README.md). Under the operator's own profile of scw, the one the deploy commands sign
// in, it writes the kubeconfig beside the environment's settings as .kubeconfig.yaml, which git
// ignores. A Kapsule cluster's, production's, holds no secret: kubectl asks scw for a token on
// every call. A k3s cluster's, Dev's, holds the cluster's client key and points at the end of the
// SSH tunnel its API server is reached through (scripts/cluster-tunnel.mjs). tool:argo and the
// deploy commands write it the same way before they reach the cluster.

import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'
import { tunnelArgs } from './cluster-tunnel.mjs'
import { operatorProfile, setting } from './deploy.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** An error that names its exit status. */
export const failure = (message, exitCode = 1) => Object.assign(new Error(message), { exitCode })

/** Runs a tool: what it printed and its status, or the error of one that did not start. */
export function runTool(file, args, { env }) {
  const { status, stdout, error } = spawnSync(file, args, {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  return error ? { error } : { status, stdout }
}

/** The environments of infra/live whose settings name a cluster, each with those settings. */
export function environments(root) {
  const live = join(root, 'infra/live')
  return readdirSync(live)
    .sort()
    .filter((name) => existsSync(join(live, name, 'env.yaml')))
    .map((name) => ({ name, text: readFileSync(join(live, name, 'env.yaml'), 'utf8') }))
    .filter(({ text }) => setting(text, 'cluster', 'name') !== '')
}

/** The settings of each kind of cluster beside its name, by the key env.yaml gives each. */
const KINDS = {
  kapsule: { region: 'region' },
  k3s: {
    sshHost: 'ssh_host',
    sshPort: 'ssh_port',
    apiAddress: 'api_address',
    tunnelPort: 'tunnel_port',
    kubeconfigSecret: 'kubeconfig_secret',
  },
}

/**
 * The cluster env.yaml's `text` names, with the settings of its kind; null when it names none.
 * `path` names the file in a refusal of a kind it does not know.
 */
export function clusterOf(text, path = 'env.yaml') {
  const name = setting(text, 'cluster', 'name')
  if (!name) return null
  const kind = setting(text, 'cluster', 'kind')
  if (!Object.hasOwn(KINDS, kind)) {
    throw failure(`${path} names no cluster.kind of ${Object.keys(KINDS).join(' or ')}`, 2)
  }
  const settings = Object.entries(KINDS[kind]).map(([key, yaml]) => [
    key,
    setting(text, 'cluster', yaml),
  ])
  return { kind, name, ...Object.fromEntries(settings) }
}

/**
 * Whether env.yaml's `text` names a cluster whose add-ons and Argo CD serve its other tenants too,
 * installed by the repository that manages it
 * (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md).
 */
export const addOnsShared = (text) => setting(text, 'cluster', 'add_ons') === 'shared'

/**
 * `kubeconfig` with the server of every cluster it names at the tunnel's end on `port` of the
 * loopback, which the server's certificate names beside the VM's address. It reads any YAML or
 * JSON kubectl reads, such as OpenTofu's yamlencode, which quotes every key. Null for a text that
 * is no YAML, or names no cluster or a cluster without a server.
 */
export function throughTunnel(kubeconfig, port) {
  let config
  try {
    config = parse(kubeconfig)
  } catch {
    return null
  }
  const clusters = config?.clusters
  if (!Array.isArray(clusters) || clusters.length === 0) return null
  if (!clusters.every((entry) => typeof entry?.cluster?.server === 'string')) return null
  for (const entry of clusters) entry.cluster.server = `https://127.0.0.1:${port}`
  return stringify(config)
}

/**
 * The kubeconfig of `environment`'s cluster, the variables that run kubectl under the operator's
 * profile and, for a k3s cluster, the cluster whose tunnel kubectl goes through; null for a
 * Kapsule cluster. A Kapsule cluster's holds no secret: kubectl asks scw for a token on every call.
 * A k3s cluster's is the one the cluster's managers gave OPOS, which an operator entered into
 * Secret Manager in base64: it holds a key to the cluster. A tool that does not start or fails throws a failure;
 * `command` is the task that names mise in its message.
 */
export function kubeconfigOf({ name, text }, { env, run, command }) {
  const path = `infra/live/${name}/env.yaml`
  const cluster = clusterOf(text, path)
  const empty = Object.entries(KINDS[cluster.kind]).find(([key]) => !cluster[key])
  if (empty) {
    throw failure(
      `${path} leaves cluster.${empty[1]} empty: fill it in once the cluster exists (infra/README.md)`,
      2,
    )
  }
  const project = setting(text, 'scaleway', 'project')
  const vars = { ...env, ...operatorProfile(env, name, project) }
  /** What scw printed; one that does not start or fails stops the command. */
  const scw = (words, refusal) => {
    const result = run('scw', words, { env: vars })
    if (result.error) {
      throw failure(
        `scw could not run (${result.error.message}): run it through mise, as mise run ${command}`,
      )
    }
    if (result.status !== 0)
      throw failure(refusal ?? `scw ${words.join(' ')} failed`, result.status)
    return result.stdout
  }
  if (scw(['config', 'get', 'access-key']).trim() === '')
    throw failure(`scw has no profile ${project}: pnpm deploy:login ${name} first`)

  if (cluster.kind === 'k3s') {
    const secret = cluster.kubeconfigSecret
    const enter = `enter the kubeconfig the cluster's managers gave OPOS, in base64 on one line (base64 -w0 <the file>), with mise run deploy:secret:set ${name} ${secret}`
    const { data } = JSON.parse(
      scw(
        [
          'secret',
          'version',
          'access-by-path',
          'secret-path=/',
          `secret-name=${secret}`,
          'revision=latest_enabled',
          `project-id=${setting(text, 'scaleway', 'project_id')}`,
          `region=${setting(text, 'scaleway', 'region')}`,
          '-o',
          'json',
        ],
        `${secret} holds no value: ${enter}`,
      ),
    )
    // Secret Manager hands out the value in base64, and the value is the kubeconfig in base64
    const entered = Buffer.from(Buffer.from(data, 'base64').toString(), 'base64').toString()
    const kubeconfig = throughTunnel(entered, cluster.tunnelPort)
    if (!kubeconfig) {
      throw failure(`${secret} holds no kubeconfig that names its server: ${enter}`)
    }
    return { kubeconfig, vars, tunnel: cluster }
  }

  const listed = scw([
    'k8s',
    'cluster',
    'list',
    `region=${cluster.region}`,
    `name=${cluster.name}`,
    `project-id=${setting(text, 'scaleway', 'project_id')}`,
    '-o',
    'json',
  ])
  // scw's name filter matches a part of the name
  const id = JSON.parse(listed).find((candidate) => candidate.name === cluster.name)?.id
  if (!id) {
    throw failure(
      `no cluster ${cluster.name} in ${cluster.region}: apply the cluster unit of ${name} first`,
    )
  }
  const kubeconfig = scw(['k8s', 'kubeconfig', 'get', id, `region=${cluster.region}`])
  return { kubeconfig, vars, tunnel: null }
}

/**
 * Writes the kubeconfig of `environment`'s cluster to infra/live/<name>/.kubeconfig.yaml, for its
 * owner alone: its path, the variables that run kubectl under the operator's profile and the
 * cluster whose tunnel kubectl goes through, null for a Kapsule cluster.
 */
export function writeKubeconfig(environment, { root, env, run, command }) {
  const { kubeconfig: text, vars, tunnel } = kubeconfigOf(environment, { env, run, command })
  const kubeconfig = join(root, 'infra/live', environment.name, '.kubeconfig.yaml')
  writeFileSync(kubeconfig, text, { mode: 0o600 })
  // The mode of writeFileSync holds only for a file it creates
  chmodSync(kubeconfig, 0o600)
  return { kubeconfig, vars, tunnel }
}

/** Writes the kubeconfig of the environment named in `args`; the exit status. */
export function main(
  args,
  { root = ROOT, env = process.env, run = runTool, log = console.log, error = console.error } = {},
) {
  const known = environments(root)
  const synopsis = `usage: pnpm tool:kubeconfig <environment>, one of ${known.map((e) => e.name).join(', ')}`
  if (args.some((arg) => arg === '--help' || arg === '-h')) {
    for (const line of [
      synopsis,
      '',
      "Writes the kubeconfig of an environment's cluster to",
      'infra/live/<environment>/.kubeconfig.yaml, for kubectl by hand, and prints the export that',
      "points kubectl at it. A Kapsule cluster's holds no secret: kubectl asks scw for a token on",
      "every call. A k3s cluster's holds its client key, and kubectl reaches it through the SSH",
      'tunnel whose command it prints.',
      '',
      'Run by an operator, under their own key. Sign in with pnpm deploy:login <environment> first.',
    ])
      log(line)
    return 0
  }
  const environment = known.find(({ name }) => args.length === 1 && args[0] === name)
  if (!environment) {
    error(synopsis)
    return 2
  }

  try {
    const { kubeconfig, tunnel } = writeKubeconfig(environment, {
      root,
      env,
      run,
      command: 'tool:kubeconfig',
    })
    log(`The kubeconfig of ${environment.name}'s cluster: ${kubeconfig}`)
    if (tunnel) {
      log("It holds the cluster's client key: delete it once you are done.")
      log('kubectl reaches the cluster through a tunnel, open in another shell while it runs:')
      log(`ssh ${tunnelArgs(tunnel).join(' ')}`)
    }
    // On a line of its own, to copy whole
    log('For kubectl in this shell:')
    log(`export KUBECONFIG=${kubeconfig}`)
    return 0
  } catch (stopped) {
    error(stopped.message)
    return stopped.exitCode ?? 1
  }
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
