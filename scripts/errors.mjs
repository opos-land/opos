#!/usr/bin/env node
// pnpm errors <environment> [issues | issue <id> | events <issue>] [--json]: reads the error
// tracker of an environment's cluster (infra/README.md, The error tracker), which has no address of
// its own: through a kubectl port-forward to its Service, with the token that may only read issues,
// events and projects. The token comes from the cluster's errors secret into this process alone
// and is never printed; what the tracker holds was scrubbed before it kept it. So an agent may run
// it, where tool:errors, which prints the password of its web view, is an operator's alone.

import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openTunnel } from './cluster-tunnel.mjs'
import { environments, failure, runTool, writeKubeconfig } from './tool-kubeconfig.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
// The tracker's namespace, Service and port in infra/k8s/base/errors.yaml
export const NAMESPACE = 'opos'
export const SERVICE = 'svc/errors'
export const PORT = 8000
const API = '/api/canonical/0/'
const COMMANDS = ['issues', 'issue', 'events']

/**
 * The kubeconfig of `environment`, the SSH tunnel of a k3s cluster and kubectl's arguments for
 * the tracker's namespace; `close` closes the tunnel.
 */
export async function reachCluster(environment, { root, env, run, sshTunnel, command }) {
  const { kubeconfig, vars, tunnel } = writeKubeconfig(environment, { root, env, run, command })
  const ssh = tunnel ? await sshTunnel(tunnel, { env: vars }) : undefined
  return {
    vars,
    kubectl: ['--kubeconfig', kubeconfig, '--namespace', NAMESPACE],
    close: () => ssh?.close(),
  }
}

/** A value of the tracker's errors secret, decoded, or undefined when the cluster holds none. */
export function secretValue({ kubectl, vars }, key, run) {
  const read = run(
    'kubectl',
    [...kubectl, 'get', 'secret', 'errors', '--output', `jsonpath={.data.${key}}`],
    { env: vars },
  )
  if (read.status !== 0 || !read.stdout) return undefined
  return Buffer.from(read.stdout, 'base64').toString('utf8')
}

/**
 * Starts a port-forward to the tracker from `local`, 0 for a free port, and resolves the port it
 * listens on once kubectl says so; `child` stops it.
 */
export function forwardTracker({ kubectl, vars }, { forward, local = 0, print = () => {} }) {
  const child = forward(
    'kubectl',
    [...kubectl, 'port-forward', SERVICE, `${local || ''}:${PORT}`],
    {
      env: vars,
    },
  )
  const listening = new Promise((resolve, reject) => {
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      print(chunk)
      const port = /Forwarding from 127\.0\.0\.1:(\d+)/.exec(chunk)?.[1]
      if (port) resolve(Number(port))
    })
    child.on('close', () => reject(failure('kubectl port-forward to the error tracker ended')))
  })
  return { child, listening }
}

/** An issue's one-line title, as the tracker's web view names it. */
const titleOf = (issue) =>
  [issue.calculated_type, issue.calculated_value].filter(Boolean).join(': ') || '(no title)'

/** The text of a list of issues, one line each, the newest first as the tracker gives them. */
export function formatIssues(issues) {
  if (issues.length === 0) return ['No open issues.']
  return issues.map(
    (issue) =>
      `${issue.friendly_id.padEnd(10)} ${issue.project_name.padEnd(7)} ${String(issue.digested_event_count).padStart(5)} ${issue.last_seen}  ${titleOf(issue)}`,
  )
}

/** The text of one issue. */
export function formatIssue(issue) {
  const state = issue.is_resolved ? 'resolved' : issue.is_muted ? 'muted' : 'open'
  return [
    `${issue.friendly_id} (${issue.project_name}): ${titleOf(issue)}`,
    `  state       ${state}`,
    `  events      ${issue.digested_event_count}`,
    `  first seen  ${issue.first_seen}`,
    `  last seen   ${issue.last_seen}`,
    `  id          ${issue.id}`,
  ]
}

/** The text of an event: when, its release and environment, and its stack as the tracker renders it. */
export function formatEvent(event) {
  return [
    `Event ${event.id} of ${event.issue}`,
    `  at           ${event.timestamp}`,
    `  release      ${event.data?.release ?? '(none)'}`,
    `  environment  ${event.data?.environment ?? '(none)'}`,
    '',
    event.stacktrace_md,
  ]
}

/** Reads `path` of the canonical API, or fails naming the call and its status. */
async function read(base, token, path, fetch) {
  const answer = await fetch(`${base}${API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  if (!answer.ok) throw failure(`the error tracker: GET ${API}${path} answered ${answer.status}`)
  return answer.json()
}

/** What `command` reads, with each issue's project named. */
async function query({ command, id }, base, token, fetch) {
  const projects = new Map(
    (await read(base, token, 'projects/', fetch)).results.map((project) => [
      project.id,
      project.name,
    ]),
  )
  const named = (issue) => ({
    ...issue,
    project_name: projects.get(issue.project) ?? `#${issue.project}`,
  })
  const ref = encodeURIComponent(id ?? '')
  if (command === 'issues')
    return (await read(base, token, 'issues/?state=open', fetch)).results.map(named)
  if (command === 'issue') return named(await read(base, token, `issues/${ref}/`, fetch))
  const [latest] = (await read(base, token, `events/?issue=${ref}&order=desc`, fetch)).results
  if (!latest) throw failure(`the error tracker holds no event of ${id}`)
  return read(base, token, `events/${latest.id}/`, fetch)
}

/** Parses `args`: the environment, the command and its issue, and whether to print JSON. */
function parse(args, known) {
  const json = args.includes('--json')
  const [name, command = 'issues', id, ...rest] = args.filter((arg) => arg !== '--json')
  const environment = known.find((entry) => entry.name === name)
  const needsId = command !== 'issues'
  if (!environment || !COMMANDS.includes(command) || rest.length > 0) return undefined
  if (needsId !== Boolean(id)) return undefined
  return { environment, command, id, json }
}

/** Reads the error tracker as `args` asks; the exit status. */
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
    fetch = globalThis.fetch,
    log = console.log,
    error = console.error,
  } = {},
) {
  const known = environments(root)
  const synopsis = `usage: pnpm errors <environment> [issues | issue <id> | events <issue id>] [--json], the environment one of ${known.map((e) => e.name).join(', ')}`
  if (args.some((arg) => arg === '--help' || arg === '-h')) {
    for (const line of [
      synopsis,
      '',
      "Reads the error tracker of an environment's cluster through a kubectl port-forward, with",
      'the token that may only read: the open issues of every project, the newest first; one',
      'issue, by its id such as PANEL-3; or the latest event of an issue, with its release and',
      'its stack. --json prints what the tracker answered. Sign in with',
      'pnpm deploy:login <environment> first.',
    ])
      log(line)
    return 0
  }
  const asked = parse(args, known)
  if (!asked) {
    error(synopsis)
    return 2
  }

  let cluster
  let tunnel
  let code = 0
  try {
    cluster = await reachCluster(asked.environment, {
      root,
      env,
      run,
      sshTunnel,
      command: 'errors',
    })
    const token = secretValue(cluster, 'ERRORS_READ_TOKEN', run)
    if (!token)
      throw failure(
        `${asked.environment.name} holds no read token in the secret errors of ${NAMESPACE}: has a release with the error tracker run?`,
      )
    tunnel = forwardTracker(cluster, { forward })
    const port = await tunnel.listening
    const result = await query(asked, `http://localhost:${port}`, token, fetch)
    if (asked.json) log(JSON.stringify(result, null, 2))
    else if (asked.command === 'issues') for (const line of formatIssues(result)) log(line)
    else if (asked.command === 'issue') for (const line of formatIssue(result)) log(line)
    else for (const line of formatEvent(result)) log(line)
  } catch (stopped) {
    error(stopped.message)
    code = stopped.exitCode ?? 1
  }
  tunnel?.child.kill()
  cluster?.close()
  return code
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2))
}
