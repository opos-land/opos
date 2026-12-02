#!/usr/bin/env node
// pnpm tool:kubeconfig <environment>: the kubeconfig of an environment's cluster, for kubectl by
// hand (infra/README.md, Production). Under the operator's own profile of scw, the one the deploy
// commands sign in, it writes the kubeconfig beside the environment's settings as
// .kubeconfig.yaml, which git ignores and which holds no secret: kubectl asks scw for a token on
// every call. tool:argo writes it the same way before it opens its tunnel.

import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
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

/**
 * Writes the kubeconfig of `environment`'s cluster to infra/live/<name>/.kubeconfig.yaml: its path
 * and the variables that run kubectl under the operator's profile. A tool that does not start or
 * fails throws a failure; `command` is the task that names mise in its message.
 */
export function writeKubeconfig({ name, text }, { root, env, run, command }) {
  const project = setting(text, 'scaleway', 'project')
  const cluster = setting(text, 'cluster', 'name')
  const region = setting(text, 'cluster', 'region')
  const vars = { ...env, ...operatorProfile(env, name, project) }
  /** What scw printed; one that does not start or fails stops the command. */
  const scw = (words) => {
    const result = run('scw', words, { env: vars })
    if (result.error) {
      throw failure(
        `scw could not run (${result.error.message}): run it through mise, as mise run ${command}`,
      )
    }
    if (result.status !== 0) throw failure(`scw ${words.join(' ')} failed`, result.status)
    return result.stdout
  }

  if (scw(['config', 'get', 'access-key']).trim() === '')
    throw failure(`scw has no profile ${project}: pnpm deploy:login ${name} first`)
  const listed = scw([
    'k8s',
    'cluster',
    'list',
    `region=${region}`,
    `name=${cluster}`,
    `project-id=${setting(text, 'scaleway', 'project_id')}`,
    '-o',
    'json',
  ])
  // scw's name filter matches a part of the name
  const id = JSON.parse(listed).find((candidate) => candidate.name === cluster)?.id
  if (!id)
    throw failure(`no cluster ${cluster} in ${region}: apply the cluster unit of ${name} first`)
  const kubeconfig = join(root, 'infra/live', name, '.kubeconfig.yaml')
  writeFileSync(kubeconfig, scw(['k8s', 'kubeconfig', 'get', id, `region=${region}`]), {
    mode: 0o600,
  })
  // The mode of writeFileSync holds only for a file it creates
  chmodSync(kubeconfig, 0o600)
  return { kubeconfig, vars }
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
      'points kubectl at it. The file holds no secret: kubectl asks scw for a token on every call.',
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
    const { kubeconfig } = writeKubeconfig(environment, {
      root,
      env,
      run,
      command: 'tool:kubeconfig',
    })
    log(`The kubeconfig of ${environment.name}'s cluster: ${kubeconfig}`)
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
