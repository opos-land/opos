#!/usr/bin/env node
// The deploy commands, `pnpm deploy:<command>` (docs/specs/0015-deployment.md,
// docs/adr/0070-run-the-deploy-commands-as-node-scripts.md). An environment is a directory of
// infra/live, whose env.yaml holds its settings and whose terragrunt.stack.hcl its units. The
// tools, OpenTofu, Terragrunt, scw and gh, come from mise.
//
// An administrator of the Scaleway organisation runs bootstrap and grant with their own profile of
// scw. Every other command runs under the operator's own key: the profile of scw named after the
// environment's project, which `login` signs in, kept in a config file of the deploy commands' own,
// one per environment, so that the top-level settings of the person's own config.yaml never merge
// into it; scw's own settings, such as autocomplete, come from a file of theirs as well. OpenTofu's
// s3 backend speaks AWS's names, so the same key reaches it as AWS_* variables, for the run alone.
//
// state-passphrase is no command of a person's: it is OpenTofu's external key provider for the
// state (infra/root.hcl), run by OpenTofu under the operator's key.

import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { openTunnel } from './cluster-tunnel.mjs'
import { clusterOf, kubeconfigOf } from './tool-kubeconfig.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

// Who may run a command is its help's to say; the task list says only what it does
// (docs/adr/0079-name-the-root-commands-by-what-they-act-on.md).
const OPERATOR = 'Run by an operator, under their own key; never by an agent.'
const ADMINISTRATOR =
  'Run by an administrator of the Scaleway organisation, under their own key; never by an agent.'

/** Each command's arguments and help: what --help prints, and the usage a wrong call is told. */
const HELP = {
  login: {
    synopsis: '<environment>',
    about:
      'Signs you in to Scaleway and GitHub as yourself for the deploy commands of an environment, unless you already are. The Scaleway key lasts 24 hours.',
    who: 'Run by an operator or an administrator, as themselves.',
  },
  bootstrap: {
    synopsis: '<environment>',
    about:
      "Once per environment: makes the state's bucket and its passphrase and the project of the bucket of uploaded files, and registers the environment's domain. Safe to run again.",
    who: ADMINISTRATOR,
  },
  'access:grant': {
    synopsis: '<environment> <email>...',
    about:
      "Lets people run the deploy commands of an environment: puts them into its operators' group, which the shared unit makes. Each person is a member of the organisation. Safe to run again.",
    who: ADMINISTRATOR,
  },
  'access:revoke': {
    synopsis: '<environment> <email>...',
    about:
      "Stops people from running the deploy commands of an environment: takes them out of its operators' group.",
    who: ADMINISTRATOR,
  },
  plan: {
    synopsis: '<environment> [unit] [--save]',
    about:
      'Shows what applying an environment would change: the plan of each unit that would change, every unit but shared in the order of their dependencies, or the one unit named.',
    flags: [['--save', 'plans as an apply does and keeps the plans for pnpm deploy:apply --saved']],
    who: 'Run by an operator, under their own key.',
  },
  apply: {
    synopsis: '<environment> [unit] [--saved | --no-plan]',
    about:
      'Plans an environment, asks once, then applies exactly those plans, in rounds while units wait for others to be applied: every unit but shared, or the one unit named. shared is applied by an administrator, and only by its name.',
    flags: [
      ['--saved', 'applies the plans of pnpm deploy:plan --save'],
      ['--no-plan', 'applies in order without showing a plan, after one question: a first setup'],
    ],
    who: OPERATOR,
  },
  destroy: {
    synopsis: '<environment> <unit>',
    about: 'Destroys one unit of an environment, after showing its plan and asking.',
    who: OPERATOR,
  },
  import: {
    synopsis: '<environment> <unit> <address> <id>',
    about:
      "A repair: takes an object that exists but no state holds into one unit's state under its address, such as a DNS record made by hand before the unit wrote it.",
    who: OPERATOR,
  },
  output: {
    synopsis: '<environment> [unit]',
    about: "Prints the outputs of an environment's units, or of the one unit named.",
    who: 'Run by an operator, under their own key.',
  },
  'secret:set': {
    synopsis: '<environment> <name> [--echo]',
    about:
      'Stores a new value of a secret a third party issued, read without echo, and disables the version before it. Apply the units that read it afterwards.',
    flags: [['--echo', 'shows the value as it is typed: an address or a URL, never a key']],
    who: OPERATOR,
  },
  'secret:get': {
    synopsis: '<environment> <name>',
    about:
      "Prints the current value of one of an environment's secrets, and only it, for a password manager or the clipboard.",
    who: OPERATOR,
  },
  'recovery:copy': {
    synopsis: '<environment> [--collection <id>] [--item <id>] [--folder <name or id>]',
    about:
      'Copies what rebuilding the environment without Scaleway needs into one item of Bitwarden: the state\'s passphrase and every secret the secrets block of env.yaml names as hidden fields, and every unit\'s state, still encrypted, as an attachment, keeping the five newest. Run it after an apply or a new secret. Unlock Bitwarden first: export BW_SESSION="$(bw unlock --raw)".',
    flags: [
      [
        '--collection <id>',
        'the only collection allowed to hold the copy; without it, use your personal vault',
      ],
      [
        '--item <id>',
        'required to update a shared copy: the item ID verified in Bitwarden to belong only to the approved collection',
      ],
      [
        '--folder <name or id>',
        'the folder of your vault the item goes in, checked before a secret is read; without it the item stays in its own',
      ],
    ],
    who: OPERATOR,
  },
  'cache:run': {
    synopsis: '<environment> <task>... [turbo flags] [--or-local]',
    about:
      "Runs turbo tasks on this machine with the environment's remote cache, reading it and writing to it, as a push to develop does. The writing token and the signature key come from the environment's secrets for the run alone and are never printed.",
    flags: [
      [
        '--or-local',
        'with the remote cache out of reach, says why, waits 3 s and uses the local one',
      ],
    ],
    who: 'Run by an operator, under their own key.',
  },
  'admin:grant': {
    synopsis: '<environment> <email>',
    about:
      "Grants the admin role to the account with this email, which has confirmed it, signs in with a password and has two-factor authentication on: runs pnpm db:admin:grant in a Job of the released tools image in the environment's cluster, prints its log and deletes it.",
    who: OPERATOR,
  },
  'secret:check': {
    synopsis: '<environment>',
    about:
      "Checks what External Secrets may read in the environment's cluster: every ExternalSecret of OPOS's namespace syncs again, and Scaleway refuses a probe, a throwaway secret no workload uses, which it makes and deletes. An apply of shared runs it by itself.",
    who: OPERATOR,
  },
  'admin:revoke': {
    synopsis: '<environment> <email>',
    about:
      "Takes the admin role away from the account with this email: runs pnpm db:admin:revoke in a Job of the released tools image in the environment's cluster, prints its log and deletes it.",
    who: OPERATOR,
  },
}
const COMMANDS = [...Object.keys(HELP), 'state-passphrase'].join(', ')
const isHelp = (arg) => arg === '--help' || arg === '-h'

/** `text` in lines of at most 100 columns, broken between words. */
const wrap = (text) =>
  text.split(' ').reduce((lines, word) => {
    const last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= 100)
      lines[lines.length - 1] += ` ${word}`
    else lines.push(word)
    return lines
  }, [])

/** What --help prints for a command, or for all of them without one. */
function helpOf(command) {
  if (!command) {
    return [
      'usage: pnpm deploy:<command> [arguments], or with --help for one command',
      '',
      ...Object.entries(HELP).map(([name, { synopsis }]) => `  pnpm deploy:${name} ${synopsis}`),
    ].join('\n')
  }
  const { synopsis, about, flags = [], who } = HELP[command]
  const width = Math.max(...flags.map(([flag]) => flag.length))
  return [
    `usage: pnpm deploy:${command} ${synopsis}`,
    '',
    ...wrap(about),
    ...(flags.length > 0
      ? ['', ...flags.map(([flag, line]) => `  ${flag.padEnd(width)}  ${line}`)]
      : []),
    '',
    who,
  ].join('\n')
}

/** An error that names its exit status: 2 for a usage, a tool's own status for its failure. */
const failure = (message, exitCode = 1) => Object.assign(new Error(message), { exitCode })
const usage = (line) => failure(`usage: ${line}`, 2)

/** The lines of a top-level block of env.yaml, with their index, up to the next top-level key. */
function blockLines(text, block) {
  const lines = text.split('\n')
  const start = lines.indexOf(`${block}:`)
  if (start === -1) return { lines, inside: [] }
  const inside = []
  for (let index = start + 1; index < lines.length && !/^[^ #]/.test(lines[index]); index++) {
    inside.push(index)
  }
  return { lines, inside }
}

const KEY = (key) => new RegExp(`^ {2}${key}:(?:\\s+(\\S+))?\\s*$`)

/** A plain value one level inside a top-level block of env.yaml; empty when it has none. */
export function setting(text, block, key) {
  const { lines, inside } = blockLines(text, block)
  for (const index of inside) {
    const match = KEY(key).exec(lines[index])
    if (match) return match[1] ?? ''
  }
  return ''
}

/** `text` with the key of a block given `value`, the rest of env.yaml as it was. */
export function withSetting(text, block, key, value) {
  const { lines, inside } = blockLines(text, block)
  const index = inside.find((candidate) => KEY(key).test(lines[candidate]))
  if (index === undefined) throw new Error(`env.yaml holds no ${block}.${key}`)
  lines[index] = `  ${key}: ${value}`
  return lines.join('\n')
}

/**
 * The names of the secrets the secrets block of env.yaml lists: those a person enters, a list, and
 * those OpenTofu generates, a map of each to its number.
 */
export function secretNames(text) {
  const { lines, inside } = blockLines(text, 'secrets')
  const names = { entered: [], generated: [] }
  let part
  for (const index of inside) {
    const line = lines[index]
    const key = /^ {2}(\w+):\s*$/.exec(line)
    if (key) part = names[key[1]]
    const name = /^ {4}(?:- ([\w-]+)|([\w-]+):\s*\S+)(?:\s+#.*)?\s*$/.exec(line)
    if (name && part) part.push(name[1] ?? name[2])
  }
  return names
}

/** The keys of a page of an S3 listing, and the token of the next page when there is one. */
function listedKeys(xml) {
  const unescape = (text) =>
    text
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&apos;', "'")
      .replaceAll('&amp;', '&')
  const keys = [...xml.matchAll(/<Key>([^<]*)<\/Key>/g)].map(([, key]) => unescape(key))
  if (!/<IsTruncated>true<\/IsTruncated>/.test(xml)) return { keys, next: '' }
  const next = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1]
  if (!next) throw failure('the listing of the bucket goes on, but names no next page')
  return { keys, next: unescape(next) }
}

/**
 * The variables that point scw at the operator's profile of an environment, `project`: its config
 * file of the deploy commands' own, and their file of scw's own settings, both in the person's
 * directory of scw's files.
 */
export function operatorProfile(env, environment, project) {
  const scwDir = join(env.XDG_CONFIG_HOME ?? join(env.HOME ?? homedir(), '.config'), 'scw')
  return {
    SCW_PROFILE: project,
    SCW_CONFIG_PATH: join(scwDir, `opos-deploy-${environment}.yaml`),
    SCW_CLI_CONFIG_PATH: join(scwDir, 'opos-deploy-cli.yaml'),
  }
}

/** Whether a plan, as `tofu show -json` prints it, changes a resource or an output. */
export const changes = (plan) =>
  [
    ...(plan.resource_changes ?? []).map(({ change }) => change.actions),
    ...Object.values(plan.output_changes ?? {}).map(({ actions }) => actions),
  ].some((actions) => actions.join() !== 'no-op')

export const nodeFs = {
  exists: (path) => existsSync(path),
  read: (path) => readFileSync(path, 'utf8'),
  // A mode given holds for a file already there too, which writeFileSync leaves as it was
  write: (path, text, { mode } = {}) => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text, { mode })
    if (mode !== undefined) chmodSync(path, mode)
  },
  remove: (path) => rmSync(path, { recursive: true, force: true }),
}

/**
 * Runs a tool and returns its status and what it printed. A captured tool prints to this script;
 * one that does not, such as Terragrunt or a sign-in, has the terminal. Its errors reach the
 * terminal, unless `errors` asks for them as `stderr`; `input` goes to its standard input, the
 * one way a secret reaches it.
 */
export function nodeRun(
  file,
  args,
  { env = process.env, input, capture = true, errors = false } = {},
) {
  const result = spawnSync(file, args, {
    env,
    input,
    encoding: 'utf8',
    // A plan of the whole stack, or one shown as JSON, outgrows the default of 1 MiB
    maxBuffer: 256 * 1024 * 1024,
    stdio: [
      input === undefined ? (capture ? 'ignore' : 'inherit') : 'pipe',
      capture ? 'pipe' : 'inherit',
      errors ? 'pipe' : 'inherit',
    ],
  })
  if (result.error) {
    throw failure(
      `${file} could not run (${result.error.code}): run the deploy commands through mise, as mise run deploy:<command>`,
    )
  }
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    ...(errors ? { stderr: result.stderr } : {}),
  }
}

// Terragrunt's colours, which it prints whether or not a terminal reads them
const COLOUR = /\x1b\[[0-9;]*m/g

/**
 * The units of a stack run that failed only because a unit they read is not applied yet, each with
 * those units, read from Terragrunt's errors: a unit never applied, which Terragrunt names with
 * each unit reading it, or one applied before an output another unit reads was added, or a key of
 * a map output, such as a service key of the shared unit. Terragrunt names only the unit reading
 * that output, by its line; `read` gives that unit's generated files,
 * so that it is told from a broken one, and those of the `units` that read a waiting unit.
 */
export function waitingUnits(errors, { units = [], read = () => undefined } = {}) {
  const text = errors.replace(COLOUR, '')
  const waiting = new Map()
  const wait = (unit, dependency) => {
    const reads = waiting.get(unit) ?? []
    if (!reads.includes(dependency)) reads.push(dependency)
    waiting.set(unit, reads)
  }
  const unapplied =
    /resolving dependency "([^"]+)" outputs: \S+ is a dependency of \S*\/([^/\s]+)\/terragrunt\.hcl but detected no outputs/g
  for (const [, dependency, unit] of text.matchAll(unapplied)) wait(unit, dependency)

  // The directory of each dependency a unit's generated file names, by the dependency's name
  const generated = (stack, unit) => read(`${stack}/${unit}/terragrunt.autoinclude.hcl`) ?? ''
  const dependencies = (source) =>
    new Map(
      [...source.matchAll(/dependency "(\w+)" \{\s*config_path = "\.\.\/([^"]+)"/g)].map(
        ([, name, dir]) => [name, dir],
      ),
    )
  const gained =
    /(\S+)\/([^/\s]+)\/terragrunt\.autoinclude\.hcl:(\d+),\d+-\d+: (?:Unsupported attribute; This object does not have an attribute named "(\w+)"|Invalid index;)/g
  let stack
  for (const [, at, unit, line, output] of text.matchAll(gained)) {
    const source = generated(at, unit)
    // An output the dependency gained, by its name, or a key one of its map outputs gained
    const read = output ? `${output}\\b` : '\\w+\\['
    const name = source
      .split('\n')
      [Number(line) - 1]?.match(new RegExp(`dependency\\.(\\w+)\\.outputs\\.${read}`))?.[1]
    const dir = name && dependencies(source).get(name)
    if (!dir) continue
    wait(unit, dir)
    stack = at
  }
  // Terragrunt names a unit reading a waiting one by the waiting one alone
  for (let more = Boolean(stack); more;) {
    more = false
    for (const unit of units.filter((one) => !waiting.has(one))) {
      const dir = [...dependencies(generated(stack, unit)).values()].find((one) => waiting.has(one))
      if (!dir) continue
      wait(unit, dir)
      more = true
    }
  }
  return waiting
}

/** What Terragrunt printed as errors, but its error blocks: a line of ERROR and those under it. */
export function withoutErrors(errors) {
  let inError = false
  return errors
    .split('\n')
    .filter((line) => {
      const plain = line.replace(COLOUR, '')
      if (/^\d{2}:\d{2}:\d{2}\.\d+ /.test(plain)) inError = /^\S+ ERROR /.test(plain)
      return !inError
    })
    .join('\n')
}

/**
 * Asks a question on the terminal, or reads the answer piped in; a hidden answer is not shown as
 * it is typed.
 */
export function nodeAsk(
  question,
  { hidden = false, input = process.stdin, output = process.stderr } = {},
) {
  return new Promise((resolve) => {
    const reader = createInterface({ input, output, terminal: true })
    if (hidden) {
      // The question alone reaches the terminal, never a character of the answer
      reader._writeToOutput = (text) => {
        if (text.includes(question)) output.write(question)
      }
    }
    let answered = false
    const answer = (text) => {
      if (answered) return
      answered = true
      if (hidden) output.write('\n')
      resolve(text)
    }
    reader.question(question, (text) => {
      answer(text)
      reader.close()
    })
    // A value piped in may end with the input, without a line break, as base64 -w0 writes it
    reader.on('close', () => answer(reader.line))
  })
}

/** 64 random characters for the state's passphrase. */
export const newPassphrase = () => randomBytes(48).toString('base64')

/**
 * Runs `args`, a command and its arguments. `run(file, args, { env, input, capture })` returns
 * `{ status, stdout }`; `tunnel(cluster, { env })` opens the SSH tunnel of a k3s cluster and
 * returns what closes it; `request` is `fetch`, for Secret Manager's and Supabase's APIs;
 * `ask(question, { hidden })` an answer; `fs` has `exists`, `read`, `write` and `remove`; `trace`
 * shows a change before it runs, `log` what was made, `write` what a command prints as its output
 * alone.
 */
export async function deploy({
  args = process.argv.slice(2),
  root = ROOT,
  env = process.env,
  fs = nodeFs,
  run = nodeRun,
  tunnel = openTunnel,
  /* node:coverage ignore next */
  request = (url, options) => fetch(url, options),
  ask = nodeAsk,
  random = newPassphrase,
  now = Date.now,
  /* node:coverage ignore next 2 */
  stdin = () => readFileSync(0, 'utf8'),
  write = (text) => process.stdout.write(text),
  isTTY = process.stdout.isTTY,
  log = console.log,
  trace = console.error,
  /* node:coverage ignore next */
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const [command, ...rest] = args
  if (isHelp(command)) return log(helpOf())
  if (Object.hasOwn(HELP, command ?? '') && rest.some(isHelp)) return log(helpOf(command))
  /** The usage of this command, from its help. */
  const misuse = () => usage(`pnpm deploy:${command} ${HELP[command].synopsis}`)
  // The tools as given, for where a helper of a command takes the name run
  const runTool = run

  /** The settings of an environment; it stops for one that has none. */
  function environment(name) {
    const path = join(root, 'infra/live', name, 'env.yaml')
    if (!fs.exists(path))
      throw failure(`no environment has its settings at ${relative(root, path)}`, 2)
    const text = fs.read(path)
    const settings = {
      name,
      path,
      live: dirname(path),
      text,
      get: (block, key) => setting(text, block, key),
    }
    settings.project = settings.get('scaleway', 'project')
    settings.projectId = settings.get('scaleway', 'project_id')
    settings.region = settings.get('scaleway', 'region')
    if (!settings.project || !settings.projectId || !settings.region) {
      throw failure(`${relative(root, path)} names no scaleway project, project_id and region`, 2)
    }
    return settings
  }

  /** scw, under `vars`: what it printed as JSON; a failure stops the command. */
  const scw = (vars) => {
    const read = (words, input) => {
      const { status, stdout } = run('scw', [...words, '-o', 'json'], { env: vars, input })
      if (status !== 0) throw failure(`scw ${words.join(' ')} failed`, status)
      return JSON.parse(stdout)
    }
    // Shows a change before it runs; no secret is ever an argument
    const change = (words, input) => {
      trace(`+ scw ${words.join(' ')}`)
      return read(words, input)
    }
    // A new version of a secret, its value in the body of a request to Secret Manager's API with
    // the profile's own key: scw takes a value from a file alone, and Node hands a child its input
    // on a socket, which Linux does not open as /dev/stdin
    /** The profile's own secret key, for a request or a provider scw does not make itself. */
    const secretKey = () => {
      const key = run('scw', ['config', 'get', 'secret-key'], { env: vars })
      if (key.status !== 0) throw failure('scw config get secret-key failed', key.status)
      return key.stdout.trim()
    }
    const store = async (secretId, region, value, { disablePrevious }) => {
      const key = secretKey()
      const path = `secret-manager/v1beta1/regions/${region}/secrets/${secretId}/versions`
      trace(`+ POST ${path}${disablePrevious ? ' disable_previous' : ''}`)
      return request(`https://api.scaleway.com/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': key },
        body: JSON.stringify({
          data: Buffer.from(value).toString('base64'),
          disable_previous: disablePrevious,
        }),
      })
    }
    return { read, change, store, secretKey }
  }

  /**
   * Stops before a plan or an apply reaches the supabase unit when Supabase no longer knows the
   * access token it reads (infra/SUPABASE.md, The access token): the token lasts days, and its
   * provider fails only midway through a run. Any answer but 401 lets the run go on; the token is
   * read for this request alone.
   */
  async function trySupabaseToken(settings, vars) {
    const ref = settings.get('supabase', 'ref')
    const secret = settings.get('supabase', 'token_secret')
    if (!ref || !secret) return
    const enter = `pnpm deploy:secret:set ${settings.name} ${secret}`
    const tool = scw(vars)
    const id = secretId(settings, tool, secret)
    let token
    try {
      const { data } = tool.read([
        'secret',
        'version',
        'access',
        `secret-id=${id}`,
        'revision=latest_enabled',
        `region=${settings.region}`,
      ])
      token = Buffer.from(data, 'base64').toString()
    } catch {
      throw failure(`${secret} holds no value: ${enter}`)
    }
    let response
    try {
      response = await request(`https://api.supabase.com/v1/projects/${ref}/health?services=auth`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    } catch (error) {
      throw failure(`Supabase could not be reached to try the access token: ${error.message}`)
    }
    if (response.status === 401) {
      throw failure(
        `the Supabase access token in ${secret} has lapsed or was revoked: make a new one (infra/SUPABASE.md, The access token) and store it with ${enter}`,
      )
    }
  }

  /** A tool that has the terminal; its failure stops the command with its status. */
  const interactive = (file, words, vars) => {
    const { status } = run(file, words, { env: vars, capture: false })
    if (status !== 0) throw failure(`${file} ${words.join(' ')} failed`, status)
  }

  /**
   * The variables of a run under the operator's own key; signed out, the profile alone. scw's own
   * settings come from a file of the deploy commands' too, so that none of the person's, such as
   * installing autocomplete at every sign-in, applies.
   */
  function operator(settings, { signedOut = false } = {}) {
    const vars = { ...env, ...operatorProfile(env, settings.name, settings.project) }
    if (signedOut) return vars
    const accessKey = run('scw', ['config', 'get', 'access-key'], { env: vars })
    if (accessKey.status !== 0 || accessKey.stdout.trim() === '') {
      throw failure(
        `scw has no profile ${settings.project}: pnpm deploy:login ${settings.name} first`,
      )
    }
    const secretKey = run('scw', ['config', 'get', 'secret-key'], { env: vars })
    return {
      ...vars,
      AWS_ACCESS_KEY_ID: accessKey.stdout.trim(),
      AWS_SECRET_ACCESS_KEY: secretKey.stdout.trim(),
    }
  }

  /** The id of a secret of the environment's project, by its name. */
  const secretId = (settings, tool, name) =>
    tool.read([
      'secret',
      'secret',
      'list',
      `name=${name}`,
      `project-id=${settings.projectId}`,
      `region=${settings.region}`,
    ])[0]?.id

  /**
   * When the key of the operator's profile expires, as Scaleway tells it; empty for a profile
   * without a key, or with one Scaleway no longer knows. Every user may read their own keys.
   */
  function keyExpiry(settings, vars) {
    const accessKey = run('scw', ['config', 'get', 'access-key'], { env: vars })
    if (accessKey.status !== 0 || !accessKey.stdout.trim()) return ''
    const key = run(
      'scw',
      [
        '-p',
        settings.project,
        'iam',
        'api-key',
        'get',
        accessKey.stdout.trim(),
        'with-policies=false',
        '-o',
        'json',
      ],
      { env: vars },
    )
    return (key.status === 0 && JSON.parse(key.stdout).expires_at) || ''
  }

  /**
   * Runs `work` with a k3s cluster's API server reachable when `unit`, or without one any unit of the
   * stack but shared, reaches the cluster:
   * its kubeconfig, which holds the cluster's client key, beside the environment's settings for
   * the units' providers (infra/cluster.hcl) and kubectl, and the SSH tunnel it points at, both
   * gone once `work` ends. A unit reaches the cluster when the catalog unit its stack names
   * includes infra/cluster.hcl. A Kapsule cluster needs neither: its providers and kubectl ask scw.
   */
  async function withCluster(settings, unit, work) {
    const cluster = clusterOf(settings.text, relative(root, settings.path))
    if (cluster?.kind !== 'k3s') return work()
    const stack = fs.read(join(settings.live, 'terragrunt.stack.hcl'))
    const units = unit
      ? [unit]
      : [...stack.matchAll(/^unit "([^"]+)"/gm)]
          .map((match) => match[1])
          .filter((one) => one !== 'shared')
    const reaches = (unit) => {
      const source = new RegExp(`^unit "${unit}" \\{\\n\\s+source\\s+= "([^"]+)"`, 'm').exec(stack)
      const catalog = source && join(settings.live, source[1], 'terragrunt.hcl')
      return Boolean(catalog) && fs.exists(catalog) && /"cluster\.hcl"/.test(fs.read(catalog))
    }
    if (!units.some(reaches)) return work()
    const { kubeconfig, vars } = kubeconfigOf(settings, {
      env,
      run,
      command: `deploy:${command}`,
    })
    const path = join(settings.live, '.kubeconfig.yaml')
    fs.write(path, kubeconfig, { mode: 0o600 })
    let ssh
    try {
      ssh = await tunnel(cluster, { env: vars })
      return await work()
    } finally {
      ssh?.close()
      fs.remove(path)
    }
  }

  const commands = {
    // Signs the operator in, each unless already signed in: to Scaleway through the browser, with a
    // key that belongs to the environment's project and expires after 24 hours; to GitHub through
    // its CLI. Nothing is written to the repository.
    async login() {
      if (rest.length !== 1) throw misuse()
      const settings = environment(rest[0])
      const vars = operator(settings, { signedOut: true })
      const profile = ['-p', settings.project]

      // The profile's key stands while it has more than an hour left
      const expiresAt = keyExpiry(settings, vars)
      const expires = expiresAt && Date.parse(expiresAt) - now() > 3600e3 ? expiresAt : ''
      if (expires) {
        log(`Scaleway: signed in as profile ${settings.project} until ${expires}`)
      } else {
        // After the browser, scw asks what it finds no answer to: whether to send telemetry, read
        // from the profile; whether to install autocomplete, from its own settings; and whether
        // to replace the profile. The profile is made anew with the first answer, the expiring
        // key in it no loss, and the settings hold the second; an input that ends at once takes
        // the default of the last, yes. Each environment has a file of its own, so that no other
        // profile goes with it.
        const profileYaml = `profiles:\n  ${settings.project}:\n    send_telemetry: false\n`
        fs.write(vars.SCW_CONFIG_PATH, profileYaml, { mode: 0o600 })
        fs.write(vars.SCW_CLI_CONFIG_PATH, 'install_autocomplete: false\n')
        const login = [...profile, 'login', `project-id=${settings.projectId}`, 'expires-at=+24h']
        const { status } = run('scw', login, { env: vars, input: '', capture: false })
        if (status !== 0) throw failure(`scw ${login.join(' ')} failed`, status)
      }
      // The profile holds the key alone: the project and region come from env.yaml on every run
      for (const key of ['default-project-id', 'default-region']) {
        run('scw', [...profile, 'config', 'unset', key], { env: vars })
      }

      if (run('gh', ['auth', 'status'], { env: vars }).status !== 0) {
        interactive('gh', ['auth', 'login'], vars)
      }
    },

    // What an environment needs before its first plan and no unit can make, made once by an
    // administrator of its Scaleway organisation, with their own profile
    // (docs/adr/0035-describe-the-infrastructure-in-opentofu-units-run-by-terragrunt.md): the
    // bucket that holds the state and the passphrase its key derives from, which the state of a unit
    // that made them would need; the project that holds the bucket of uploaded files alone, whose id
    // goes into env.yaml
    // (docs/adr/0069-keep-an-environments-uploaded-files-in-a-scaleway-project-of-their-own.md); and
    // the environment's domain, for which no resource exists. Safe to run again, also to print the
    // DNS records again.
    async bootstrap() {
      if (rest.length !== 1) throw misuse()
      const settings = environment(rest[0])
      const { project, projectId, region } = settings
      const zone = settings.get('dns', 'zone')
      const filesProject = settings.get('files', 'project')
      if (!zone || !filesProject) {
        throw failure(`${relative(root, settings.path)} names no dns zone or no files project`, 2)
      }
      const { read, change, store } = scw(env)
      const inProject = [`project-id=${projectId}`, `region=${region}`]

      // The names infra/root.hcl and the state's key provider derive from the project. The bucket
      // keeps every earlier version of every object: a damaged state is restored from one.
      const bucket = `${project}-tofu-state`
      if (run('scw', ['object', 'bucket', 'get', bucket, ...inProject], { env }).status === 0) {
        change(['object', 'bucket', 'update', bucket, 'enable-versioning=true', ...inProject])
      } else {
        change([
          'object',
          'bucket',
          'create',
          bucket,
          'enable-versioning=true',
          'acl=private',
          ...inProject,
        ])
      }
      log(`state bucket: ${bucket}`)

      // 64 random characters, made here and sent on scw's standard input; protected, so that it
      // cannot be deleted. Losing it loses every state.
      const passphrase = 'tofu-state-passphrase'
      const passphraseId =
        read(['secret', 'secret', 'list', `name=${passphrase}`, 'path=/', ...inProject])[0]?.id ??
        change([
          'secret',
          'secret',
          'create',
          `name=${passphrase}`,
          'path=/',
          'protected=true',
          ...inProject,
          'description=The passphrase the key of the OpenTofu state derives from',
        ]).id
      // Only the first version: a second one would change the passphrase and lose every state
      if (
        read(['secret', 'version', 'list', `secret-id=${passphraseId}`, `region=${region}`])
          .length === 0
      ) {
        const response = await store(passphraseId, region, random(), { disablePrevious: false })
        if (!response.ok) {
          throw failure(`Secret Manager refused the state's passphrase (${response.status})`)
        }
      }
      log(`state passphrase: ${passphrase}`)

      // A project that holds one bucket alone, found by its name; the units read its id from
      // env.yaml, which this writes once and checks after. The bucket of uploaded files has one in
      // every environment, the backups in production
      // (docs/specs/0020-production-deployment.md, P1).
      const next = () => {
        log(
          `next: pnpm deploy:login ${settings.name}, pnpm deploy:apply ${settings.name} shared, then`,
        )
        log(`pnpm deploy:access:grant ${settings.name} <email>... for each operator`)
      }
      let text = settings.text
      const holdingProject = (section, name, holds) => {
        const id =
          read(['account', 'project', 'list', `name=${name}`]).find(
            (candidate) => candidate.name === name,
          )?.id ??
          change([
            'account',
            'project',
            'create',
            `name=${name}`,
            `description=The ${holds} of the ${project} project, alone`,
          ]).id
        const written = setting(text, section, 'project_id')
        if (!written) {
          text = withSetting(text, section, 'project_id', id)
          fs.write(settings.path, text)
          log(`${relative(root, settings.path)}: ${section}.project_id written; commit it`)
        } else if (written !== id) {
          throw failure(
            `${relative(root, settings.path)}: ${section}.project_id is ${written}, but ${name} is ${id}`,
          )
        }
        log(`${section} project: ${name}, ${id}`)
      }
      holdingProject('files', filesProject, 'bucket of uploaded files')
      const backupsProject = settings.get('backups', 'project')
      if (backupsProject) holdingProject('backups', backupsProject, 'bucket of backups')

      // A zone at Cloudflare is written there by the environment's dns unit, and Scaleway holds no
      // domain of it (docs/adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md)
      if (settings.get('dns', 'provider') === 'cloudflare') {
        log(`records of ${zone}: written at Cloudflare by the dns unit`)
        next()
        return
      }

      // The environment's domain, held as an external domain: Scaleway makes its zone, which the
      // parent zone delegates, and removes the domain unless the TXT record proves it within 48
      // hours and the NS records point at its name servers within 14 days. A listing, not a get: a
      // failure stops the bootstrap instead of reading as "not registered".
      const registered = read([
        'domain',
        'domain',
        'list',
        `domain=${zone}`,
        `project-id=${projectId}`,
      ]).some((domain) => domain.domain === zone)
      if (!registered) {
        change([
          'domain',
          'external-domain',
          'register',
          `domain=${zone}`,
          `project-id=${projectId}`,
        ])
      }
      const domain = read(['domain', 'domain', 'get', `domain=${zone}`])
      const token = domain.external_domain_registration_status?.validation_token ?? ''
      const label = zone.split('.')[0]
      log(`domain: ${zone}, ${domain.status}`)
      log(
        `records in the zone of ${zone.slice(label.length + 1)}: the TXT first, the NS once Scaleway has validated it`,
      )
      log(`  _scaleway-challenge.${label} TXT ${token}`)
      log(`  ${label} NS ns0.dom.scw.cloud`)
      log(`  ${label} NS ns1.dom.scw.cloud`)
      next()
    },

    'access:grant': () => access('grant'),
    'access:revoke': () => access('revoke'),

    'admin:grant': () => adminRole('grant'),
    'admin:revoke': () => adminRole('revoke'),

    async 'secret:check'() {
      if (rest.length !== 1) throw misuse()
      await checkSecrets(rest[0])
    },

    plan: () => stack('plan'),
    apply: () => stack('apply'),

    // Destroys one unit, after showing its plan and asking, one unit at a time
    async destroy() {
      if (rest.length !== 2) throw misuse()
      const settings = environment(rest[0])
      const vars = operator(settings)
      await withCluster(settings, rest[1], () =>
        interactive(
          'terragrunt',
          ['stack', 'run', '--working-dir', settings.live, '--filter', rest[1], '--', 'destroy'],
          {
            ...vars,
            TG_NO_DEPENDENCY_FETCH_OUTPUT_FROM_STATE: 'true',
            TG_NO_AUTO_APPROVE: 'true',
            TG_PARALLELISM: '1',
          },
        ),
      )
    },

    // Takes an object that exists, but that no state holds, into one unit's state under the
    // address the unit's code gives it: a DNS record made by hand before the unit wrote it, which
    // the unit then fails to create. The next apply plans the rest.
    // Terragrunt refuses an import across a stack, so it runs in the generated unit's directory.
    async import() {
      if (rest.length !== 4) {
        throw misuse()
      }
      const [name, unit, address, id] = rest
      const settings = environment(name)
      const units = [
        ...fs.read(join(settings.live, 'terragrunt.stack.hcl')).matchAll(/^unit "([^"]+)"/gm),
      ].map(([, one]) => one)
      if (!units.includes(unit)) throw failure(`${name} has no unit ${unit}`, 2)
      const vars = { ...operator(settings), TG_NO_DEPENDENCY_FETCH_OUTPUT_FROM_STATE: 'true' }
      interactive('terragrunt', ['stack', 'generate', '--working-dir', settings.live], vars)
      interactive(
        'terragrunt',
        [
          'run',
          '--working-dir',
          join(settings.live, '.terragrunt-stack', unit),
          '--',
          'import',
          address,
          id,
        ],
        vars,
      )
    },

    async output() {
      if (rest.length < 1 || rest.length > 2) throw misuse()
      const settings = environment(rest[0])
      interactive(
        'terragrunt',
        ['stack', 'output', '--working-dir', settings.live, ...rest.slice(1)],
        operator(settings),
      )
    },

    // Stores a new value of a secret whose value a person enters, read without echo unless asked
    // for, and sent to Secret Manager in a request's body: never an argument, a file or the
    // shell's history. The version before it is disabled.
    async 'secret:set'() {
      const { values, positionals } = parseArgs({
        args: rest,
        options: { echo: { type: 'boolean' } },
        allowPositionals: true,
      })
      if (positionals.length !== 2) throw misuse()
      const [name, secret] = positionals
      const settings = environment(name)
      const tool = scw(operator(settings))
      const id = secretId(settings, tool, secret)
      if (!id)
        throw failure(
          `the project has no secret ${secret}: apply the environment's secrets unit first`,
        )
      const value = await ask(`The value of ${secret}: `, { hidden: !values.echo })
      if (!value) throw failure(`nothing entered; ${secret} is unchanged`)
      const response = await tool.store(id, settings.region, value, { disablePrevious: true })
      if (!response.ok) {
        throw failure(`Secret Manager refused a new version of ${secret} (${response.status})`)
      }
      log(`${secret} has a new value; apply the units that read it`)
    },

    // Prints the current value of a secret, entered or generated: exactly the value, so that it
    // pipes into a password manager or the clipboard, and a line break after it only on a
    // terminal. It changes nothing.
    async 'secret:get'() {
      if (rest.length !== 2) throw misuse()
      const [name, secret] = rest
      const settings = environment(name)
      const tool = scw(operator(settings))
      const id = secretId(settings, tool, secret)
      if (!id) throw failure(`the project has no secret ${secret}`)
      // Secret Manager hands out the value in base64
      const { data } = tool.read([
        'secret',
        'version',
        'access',
        `secret-id=${id}`,
        'revision=latest_enabled',
        `region=${settings.region}`,
      ])
      write(Buffer.from(data, 'base64').toString())
      if (isTTY) write('\n')
    },

    // Runs turbo tasks with the remote cache of CI, reading it and writing to it
    // (docs/adr/0111-let-operators-write-to-the-turborepo-remote-cache-from-their-machines.md). The
    // token and the key reach turbo in its environment alone, never as an argument or on the
    // terminal, and the profile's own key stays behind. With --or-local, the pre-push hook's form,
    // a run that cannot reach the remote cache says why, waits long enough to be read and goes on
    // with the local cache alone: a push never waits for a sign-in.
    async 'cache:run'() {
      const orLocal = rest.includes('--or-local')
      const words = rest.filter((word) => word !== '--or-local')
      if (words.length < 2) throw misuse()
      const [name, ...tasks] = words
      const settings = environment(name)
      const host = settings.get('cache', 'host_rw')
      const tokenSecret = settings.get('cache', 'token_rw_secret')
      const keySecret = settings.get('cache', 'signature_key_secret')
      if (!host || !tokenSecret || !keySecret) {
        throw failure(
          `${relative(root, settings.path)} names no cache host_rw, token_rw_secret and signature_key_secret`,
          2,
        )
      }
      const remote = () => {
        const expiresAt = keyExpiry(settings, operator(settings, { signedOut: true }))
        if (!expiresAt || Date.parse(expiresAt) <= now()) {
          throw failure(`You are not signed in to Scaleway: pnpm deploy:login ${name} first`)
        }
        const tool = scw(operator(settings))
        const value = (secret) => {
          const id = secretId(settings, tool, secret)
          if (!id) throw failure(`the project has no secret ${secret}`)
          const { data } = tool.read([
            'secret',
            'version',
            'access',
            `secret-id=${id}`,
            'revision=latest_enabled',
            `region=${settings.region}`,
          ])
          return Buffer.from(data, 'base64').toString()
        }
        return {
          TURBO_API: `https://${host}`,
          // The team CI names in .github/workflows/ci.yml: the cache keeps each team apart
          TURBO_TEAM: 'opos',
          TURBO_TOKEN: value(tokenSecret),
          TURBO_REMOTE_CACHE_SIGNATURE_KEY: value(keySecret),
          TURBO_CACHE: 'local:rw,remote:rw',
        }
      }
      let cache
      try {
        cache = remote()
      } catch (error) {
        if (!orLocal) throw error
        log(`${error.message}. Running with the local cache alone in 3 seconds.`)
        await sleep(3000)
        cache = {}
      }
      interactive('pnpm', ['turbo', 'run', ...tasks], { ...env, ...cache })
    },

    // Copies what rebuilding the environment without Scaleway needs into one item of the operators'
    // Bitwarden (docs/adr/0148-keep-a-copy-of-each-environments-state-and-secrets-in-bitwarden.md):
    // the state's passphrase and the secrets env.yaml names as hidden fields, and the states, as
    // the bucket holds them, encrypted with that passphrase, in a JSON file attached to it. Secrets
    // reach bw on its input alone and the operator's key reaches curl the same way; bw never
    // prompts, so a locked vault stops the command before it reads anything.
    async 'recovery:copy'() {
      const { values, positionals } = parseArgs({
        args: rest,
        options: {
          collection: { type: 'string' },
          item: { type: 'string' },
          folder: { type: 'string' },
        },
        allowPositionals: true,
      })
      if (positionals.length !== 1) throw misuse()
      const settings = environment(positionals[0])
      if (values.item !== undefined && values.collection === undefined) {
        throw failure('--item requires --collection')
      }

      const bw = (words, input) => {
        const { status, stdout } = run('bw', [...words, '--nointeraction'], { env, input })
        if (status !== 0) throw failure(`bw ${words.join(' ')} failed`, status)
        return stdout
      }
      const bwJson = (words, input) => JSON.parse(bw(words, input))
      const encoded = (item) => Buffer.from(JSON.stringify(item)).toString('base64')
      const { status } = bwJson(['status'])
      if (status === 'unauthenticated') {
        throw failure(
          'Bitwarden is signed out: bw login, then export BW_SESSION="$(bw unlock --raw)" and run again',
        )
      }
      if (status !== 'unlocked') {
        throw failure('Bitwarden is locked: export BW_SESSION="$(bw unlock --raw)", then run again')
      }
      bw(['sync'])

      // A name finds a candidate; only the personal vault or an explicitly approved shared
      // destination may receive a copy. CLI sync can omit collections the operator cannot see,
      // so for a shared update the operator must verify the full scope of the supplied item ID.
      const itemName = `${settings.project} recovery copy`
      const found = bwJson(['list', 'items', '--search', itemName]).filter(
        (candidate) => candidate.name === itemName,
      )
      if (found.length > 1) {
        throw failure(`Bitwarden holds ${found.length} items named ${itemName}: keep one`)
      }
      const [existing] = found
      let place = { organizationId: null, collectionIds: [] }
      if (values.collection !== undefined) {
        const collection = bwJson(['list', 'collections']).find(
          (candidate) => candidate.id === values.collection,
        )
        if (!collection?.organizationId) {
          throw failure(`Bitwarden has no collection ${values.collection} that you can reach`)
        }
        place = { organizationId: collection.organizationId, collectionIds: [collection.id] }
        if (existing && values.item === undefined) {
          throw failure(`Updating ${itemName} in an organisation requires --item <id>`)
        }
        if (values.item !== existing?.id) {
          throw failure(`${itemName} does not match --item ${values.item}`)
        }
        if (
          existing &&
          (existing.organizationId !== collection.organizationId ||
            existing.collectionIds?.length !== 1 ||
            existing.collectionIds[0] !== collection.id)
        ) {
          throw failure(`${itemName} must belong only to collection ${collection.id}`)
        }
      } else if (existing && (existing.organizationId != null || existing.collectionIds?.length)) {
        throw failure(
          `${itemName} is not in your personal vault; verify its sharing in Bitwarden and use --collection and --item`,
        )
      }
      if (existing && !existing.id) throw failure(`${itemName} has no Bitwarden item ID`)
      let folderId = existing ? existing.folderId : null
      if (values.folder) {
        const folders = bwJson(['list', 'folders']).filter(
          ({ id, name }) => id === values.folder || name === values.folder,
        )
        if (folders.length === 0) throw failure(`Bitwarden has no folder ${values.folder}`)
        if (folders.length > 1) {
          throw failure(
            `Bitwarden holds ${folders.length} folders named ${values.folder}: keep one`,
          )
        }
        folderId = folders[0].id
      }

      // The passphrase first: without it no state opens, and the copy is worth nothing
      const vars = operator(settings)
      const tool = scw(vars)
      const value = (name) => {
        const id = secretId(settings, tool, name)
        if (!id) return undefined
        const { status: read, stdout } = run(
          'scw',
          [
            'secret',
            'version',
            'access',
            `secret-id=${id}`,
            'revision=latest_enabled',
            `region=${settings.region}`,
            '-o',
            'json',
          ],
          { env: vars },
        )
        return read === 0 ? Buffer.from(JSON.parse(stdout).data, 'base64').toString() : undefined
      }
      const PASSPHRASE = 'tofu-state-passphrase'
      const { entered, generated } = secretNames(settings.text)
      const names = [...new Set([PASSPHRASE, ...entered, ...generated])]
      const fields = []
      const leftOut = []
      for (const name of names) {
        const secret = value(name)
        if (secret === undefined && name === PASSPHRASE) {
          throw failure(`${PASSPHRASE} holds no value: no state can be opened without it`)
        }
        if (secret === undefined) leftOut.push(name)
        else fields.push({ name, value: secret, type: 1, linkedId: null })
      }

      // Every unit's state, as the bucket holds it: the lock files and anything else stay behind
      const bucket = `${settings.project}-tofu-state`
      const endpoint = `https://s3.${settings.region}.scw.cloud/${bucket}`
      const s3 = (url) => {
        const got = run(
          'curl',
          [
            '--fail',
            '--silent',
            '--show-error',
            '--aws-sigv4',
            `aws:amz:${settings.region}:s3`,
            '-K',
            '-',
            url,
          ],
          { env, input: `user = "${vars.AWS_ACCESS_KEY_ID}:${vars.AWS_SECRET_ACCESS_KEY}"\n` },
        )
        if (got.status !== 0) throw failure(`reading the bucket ${bucket} failed`, got.status)
        return got.stdout
      }
      const keys = []
      let next = ''
      do {
        const token = next ? `&continuation-token=${encodeURIComponent(next)}` : ''
        const page = listedKeys(s3(`${endpoint}?list-type=2${token}`))
        keys.push(...page.keys)
        next = page.next
      } while (next)
      const stateKeys = keys.filter(
        (key) => key === 'tofu.tfstate' || key.endsWith('/tofu.tfstate'),
      )
      if (stateKeys.length === 0) throw failure(`the bucket ${bucket} holds no state`)
      const copiedAt = new Date(now()).toISOString()
      const states = Object.fromEntries(
        stateKeys.map((key) => [
          key,
          s3(`${endpoint}/${key.split('/').map(encodeURIComponent).join('/')}`),
        ]),
      )

      // The item, written whole each time
      const notes = [
        `The secrets of ${settings.project} in Scaleway's Secret Manager, and its OpenTofu states as the bucket ${bucket} holds them, encrypted with ${PASSPHRASE}.`,
        `Copied by pnpm deploy:recovery:copy ${settings.name} at ${copiedAt}.`,
        'Restoring: infra/README.md, State.',
      ].join('\n')
      let itemId = existing?.id
      if (itemId) {
        trace(`+ bw edit item ${itemId}`)
        bw(['edit', 'item', itemId], encoded({ ...existing, notes, fields, folderId }))
      } else {
        trace(`+ bw create item ${itemName}`)
        itemId = bwJson(
          ['create', 'item'],
          encoded({
            type: 2,
            name: itemName,
            notes,
            secureNote: { type: 0 },
            fields,
            folderId,
            favorite: false,
            reprompt: 0,
            ...place,
          }),
        ).id
      }

      // The states in a file of their own, for the owner alone, only until Bitwarden holds them
      const prefix = `${bucket}-`
      const fileName = `${prefix}${copiedAt.replace(/\.\d+Z$/, 'Z').replaceAll(':', '-')}.json`
      const directory = join(settings.live, '.recovery')
      const path = join(directory, fileName)
      try {
        fs.write(
          path,
          JSON.stringify(
            { environment: settings.name, bucket, copied_at: copiedAt, states },
            null,
            2,
          ),
          { mode: 0o600 },
        )
        trace(`+ bw create attachment ${fileName}`)
        bw(['create', 'attachment', '--file', path, '--itemid', itemId])
      } finally {
        fs.remove(directory)
      }
      // The five newest copies stay; their names sort by when they were made
      const KEEP = 5
      const copies = bwJson(['get', 'item', itemId])
        .attachments.filter(
          ({ fileName: name }) =>
            name.startsWith(prefix) && /\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ\.json$/.test(name),
        )
        .sort((a, b) => a.fileName.localeCompare(b.fileName))
      for (const attachment of copies.slice(0, Math.max(0, copies.length - KEEP))) {
        trace(`+ bw delete attachment ${attachment.fileName}`)
        bw(['delete', 'attachment', attachment.id, '--itemid', itemId])
      }

      log(`${itemName}: ${fields.length} secrets and ${stateKeys.length} states, ${fileName}`)
      if (leftOut.length > 0) log(`Left out, holding no value: ${leftOut.join(', ')}`)
    },

    // OpenTofu's external key provider: a header, then the stored metadata on its input, then the
    // keys on its output, nothing else. "null" metadata means OpenTofu only encrypts; then no
    // decryption key is handed back. Secret Manager hands out the passphrase in base64, the form the
    // protocol wants it in.
    async 'state-passphrase'() {
      if (rest.length !== 3) {
        throw usage('node scripts/deploy.mjs state-passphrase <project-id> <region> <revision>')
      }
      const [projectId, region, revision] = rest
      write('{"magic":"OpenTofu-External-Key-Provider","version":1}\n')
      const meta = stdin().trim()
      const { data } = scw(env).read([
        'secret',
        'version',
        'access-by-path',
        'secret-path=/',
        'secret-name=tofu-state-passphrase',
        `revision=${revision}`,
        `project-id=${projectId}`,
        `region=${region}`,
      ])
      if (!data) throw failure('the state has no passphrase')
      const keys = { encryption_key: data }
      if (meta !== 'null') keys.decryption_key = data
      write(JSON.stringify({ keys, meta: { external_data: {} } }))
    },
  }

  // Grants the admin role or takes it away (docs/ARCHITECTURE.md, Applications and packages): the
  // script runs as postgres, whose password the cluster alone holds, so it runs there, in a Job made
  // from the pod of the release's database steps, with their image, secrets and security. The Job
  // is not Argo CD's to track, and is deleted once its log is printed; its TTL deletes it if this
  // command is stopped first. The cluster's kubeconfig is written beside the environment's settings,
  // where tool:kubeconfig writes it; a k3s cluster's, which holds its client key, is removed again
  // and its API server reached through the SSH tunnel for the length of the command.
  async function adminRole(action) {
    if (rest.length !== 2 || !/^[^\s@]+@[^\s@]+$/.test(rest[1])) throw misuse()
    const [name, email] = rest
    const settings = environment(name)
    const path = relative(root, settings.path)
    if (!clusterOf(settings.text, path)) throw failure(`${path} names no cluster`, 2)
    const reached = reachCluster(settings, `deploy:admin:${action}`)
    await inCluster(reached, ({ kubeconfig, vars }) =>
      runAdminJob(action, email, { name, kubeconfig, vars }),
    )
  }

  /**
   * The kubeconfig of the environment's cluster, the variables kubectl runs under and the cluster
   * a k3s cluster's tunnel goes through: a failure stops before anything is written.
   */
  const reachCluster = (settings, task) => ({
    settings,
    ...kubeconfigOf(settings, { env, run, command: task }),
  })

  /**
   * Runs `work` with the cluster `reachCluster` found reachable: its kubeconfig written beside the
   * environment's settings, where tool:kubeconfig writes it, and a k3s cluster's, which holds its
   * client key, removed again and its API server reached through the SSH tunnel for the length of
   * `work`.
   */
  async function inCluster({ settings, kubeconfig: text, vars, tunnel: through }, work) {
    const kubeconfig = join(settings.live, '.kubeconfig.yaml')
    fs.write(kubeconfig, text, { mode: 0o600 })
    let ssh
    try {
      if (through) ssh = await tunnel(through, { env: vars })
      return await work({ kubeconfig, vars })
    } finally {
      ssh?.close()
      if (through) fs.remove(kubeconfig)
    }
  }

  // What External Secrets may read in the environment's cluster (infra/README.md, Secrets). The
  // shared unit lets its key read the values the workloads use alone, by a condition of an IAM
  // rule, and Scaleway checks only a condition's syntax: a rule that matches nothing or too much
  // applies without an error. So every ExternalSecret of OPOS's namespace must sync after a request,
  // which shows the key still reads each value the workloads use, and a probe, a throwaway secret
  // off their list, must be refused, as External Secrets' log tells: its status keeps a provider's
  // error to itself. After an apply of shared, a cluster or a release that does not exist yet is
  // said and left unchecked.
  async function checkSecrets(name, { afterApply = false } = {}) {
    const settings = environment(name)
    const path = relative(root, settings.path)
    if (!clusterOf(settings.text, path)) {
      if (afterApply) return
      throw failure(`${path} names no cluster`, 2)
    }
    const notYet = (error) => {
      if (!afterApply) throw error
      log(
        `Not checked what External Secrets may read: ${error.message}. Check it once a release runs: pnpm deploy:secret:check ${name}`,
      )
    }
    let reached
    try {
      reached = reachCluster(settings, 'deploy:secret:check')
    } catch (error) {
      return notYet(error)
    }
    await inCluster(reached, async ({ kubeconfig, vars }) => {
      const kubectl = (namespace, words, input) =>
        run('kubectl', ['--kubeconfig', kubeconfig, '--namespace', namespace, ...words], {
          env: vars,
          input,
        })
      const read = (namespace, words) => {
        const result = kubectl(namespace, [...words, '--output', 'json'])
        if (result.status !== 0) throw failure(`kubectl ${words.join(' ')} failed`, result.status)
        return JSON.parse(result.stdout)
      }
      // The namespace of infra/k8s, and External Secrets' own: OPOS's in production, the cluster's
      // in Dev, as env.yaml names it
      const opos = 'opos'
      const controller = settings.get('cluster', 'external_secrets_namespace') || 'external-secrets'
      const PROBE = 'eso-scope-probe'

      const names = read(opos, ['get', 'externalsecret'])
        .items.map(({ metadata }) => metadata.name)
        .filter((one) => one !== PROBE)
      if (names.length === 0) {
        return notYet(failure(`no ExternalSecret in the namespace ${opos}: a release makes them`))
      }

      // A sync moves an ExternalSecret's refresh time, in whole seconds, and only a sync that read
      // every value: each must pass the second of the request
      const asked = Math.floor(now() / 1000) * 1000
      await sleep(1000)
      trace(`+ kubectl annotate externalsecret --all force-sync in ${name}'s cluster`)
      const force = kubectl(opos, [
        'annotate',
        'externalsecret',
        '--all',
        `force-sync=${Math.floor(now() / 1000)}`,
        '--overwrite',
      ])
      if (force.status !== 0) throw failure('kubectl annotate failed', force.status)
      const SYNC = 120
      let behind = names
      for (let polls = 0; polls <= SYNC / 5 && behind.length > 0; polls++) {
        if (polls > 0) await sleep(5000)
        const items = read(opos, ['get', 'externalsecret']).items
        behind = names.filter((one) => {
          const refreshed = items.find(({ metadata }) => metadata.name === one)?.status?.refreshTime
          return !(Date.parse(refreshed ?? '') > asked)
        })
      }
      if (behind.length > 0) {
        throw failure(
          `External Secrets did not sync ${behind.join(', ')} within ${SYNC} s of the request: kubectl -n ${opos} describe externalsecret ${behind[0]}`,
        )
      }
      log(
        `External Secrets synced the ${names.length} ExternalSecrets of ${opos} after the request`,
      )

      const tool = scw(vars)
      // Whether scw deleted the probe's secret; it prints no JSON for a deletion
      const remove = (id) => {
        const words = ['secret', 'secret', 'delete', `secret-id=${id}`, `region=${settings.region}`]
        trace(`+ scw ${words.join(' ')}`)
        return run('scw', words, { env: vars }).status === 0
      }
      // A run stopped midway leaves its probe behind: its secret, by its exact name, as scw's
      // filter may match a part of it, and its ExternalSecret, whose status would be read again
      const left = tool
        .read([
          'secret',
          'secret',
          'list',
          `name=${PROBE}`,
          `project-id=${settings.projectId}`,
          `region=${settings.region}`,
        ])
        .filter((secret) => secret.name === PROBE)
      for (const { id } of left) {
        if (!remove(id)) throw failure(`scw could not delete the probe ${id} a run left behind`)
      }
      const gone = kubectl(opos, ['delete', 'externalsecret', PROBE, '--ignore-not-found'])
      if (gone.status !== 0) throw failure('kubectl delete failed', gone.status)
      const { id } = tool.change([
        'secret',
        'secret',
        'create',
        `name=${PROBE}`,
        'path=/',
        `project-id=${settings.projectId}`,
        `region=${settings.region}`,
      ])
      let outcome
      try {
        const stored = await tool.store(id, settings.region, 'probe', { disablePrevious: false })
        if (!stored.ok) throw failure(`Secret Manager refused the probe's value: ${stored.status}`)
        const since = new Date(Math.floor(now() / 1000) * 1000).toISOString()
        const external = {
          apiVersion: 'external-secrets.io/v1',
          kind: 'ExternalSecret',
          metadata: { name: PROBE },
          spec: {
            refreshInterval: '0s',
            secretStoreRef: { kind: 'ClusterSecretStore', name: 'scaleway' },
            target: { name: PROBE },
            data: [
              {
                secretKey: 'value',
                remoteRef: { key: `name:${PROBE}`, version: 'latest_enabled' },
              },
            ],
          },
        }
        trace(`+ kubectl apply ExternalSecret ${PROBE} in ${name}'s cluster`)
        const applied = kubectl(opos, ['apply', '--filename', '-'], JSON.stringify(external))
        if (applied.status !== 0) throw failure('kubectl apply failed', applied.status)

        const WAIT = 60
        let refused = false
        for (let polls = 0; polls <= WAIT / 2 && !refused; polls++) {
          if (polls > 0) await sleep(2000)
          const ready = (
            read(opos, ['get', 'externalsecret', PROBE]).status?.conditions ?? []
          ).find(({ type }) => type === 'Ready')
          if (ready?.status === 'True') {
            throw failure(
              `External Secrets read ${PROBE}, which no workload uses: the rule of the shared unit lets the cluster read more than the workloads' values`,
            )
          }
          const logs = kubectl(controller, [
            'logs',
            '--selector',
            'app.kubernetes.io/name=external-secrets',
            '--tail=-1',
            `--since-time=${since}`,
          ])
          if (logs.status !== 0) {
            throw failure(`kubectl logs of External Secrets in ${controller} failed`, logs.status)
          }
          const said = logs.stdout.split('\n').filter((line) => line.includes(PROBE))
          if (said.some((line) => line.includes('insufficient permissions'))) refused = true
          else if (said.some((line) => line.includes('no secret for this name'))) {
            throw failure(
              `External Secrets found no ${PROBE}: its store reads another project or region than ${settings.projectId} in ${settings.region}, so nothing is proven`,
            )
          }
        }
        if (!refused) {
          throw failure(
            `Scaleway did not refuse ${PROBE} within ${WAIT} s: kubectl -n ${opos} describe externalsecret ${PROBE}, and the log of External Secrets in ${controller}`,
          )
        }
        log(
          `Scaleway refused External Secrets ${PROBE}, a value no workload uses: the cluster reads the workloads' values alone`,
        )
      } catch (error) {
        outcome = error
        throw error
      } finally {
        // The ExternalSecret first, so that External Secrets stops asking for the secret
        kubectl(opos, ['delete', 'externalsecret', PROBE, '--ignore-not-found', '--wait=false'])
        if (!remove(id)) {
          const stays = `the probe stays in Secret Manager: scw secret secret delete secret-id=${id} region=${settings.region}`
          // A failure of the check is the one to tell; the probe left behind is said beside it
          if (outcome) trace(stays)
          else throw failure(stays)
        }
      }
    })
  }

  /** The Job of adminRole, in the cluster `kubeconfig` reaches. */
  async function runAdminJob(action, email, { name, kubeconfig, vars }) {
    // The namespace of infra/k8s
    const kubectl = (words, input) =>
      run('kubectl', ['--kubeconfig', kubeconfig, '--namespace', 'opos', ...words], {
        env: vars,
        input,
      })

    const steps = kubectl(['get', 'job', 'database-steps', '--output', 'json'])
    if (steps.status !== 0) {
      throw failure(
        'no Job database-steps in the namespace opos: the grant runs in its pod, which a release makes',
      )
    }
    const pod = JSON.parse(steps.stdout).spec.template.spec
    const labels = { 'app.kubernetes.io/name': 'admin-role' }
    const job = {
      apiVersion: 'batch/v1',
      kind: 'Job',
      metadata: { generateName: `admin-${action}-`, labels },
      spec: {
        backoffLimit: 0,
        activeDeadlineSeconds: 300,
        ttlSecondsAfterFinished: 600,
        template: {
          metadata: { labels },
          spec: {
            ...pod,
            containers: [
              {
                ...pod.containers[0],
                name: 'admin-role',
                args: ['pnpm', 'run', `db:admin:${action}`, '--email', email],
              },
            ],
          },
        },
      },
    }
    trace(`+ kubectl create Job admin-${action}-… in ${name}'s cluster`)
    const created = kubectl(['create', '--filename', '-', '--output', 'name'], JSON.stringify(job))
    if (created.status !== 0) throw failure(`kubectl create failed`, created.status)
    const made = created.stdout.trim()

    try {
      // Its deadline and the pull of its image, polled every 2 s
      const WAIT = 330
      let ended = ''
      for (let polls = 0; polls < WAIT / 2 && !ended; polls++) {
        if (polls > 0) await sleep(2000)
        const types = kubectl([
          'get',
          made,
          '--output',
          'jsonpath={.status.conditions[?(@.status=="True")].type}',
        ]).stdout.split(/\s+/)
        ended = types.find((type) => type === 'Complete' || type === 'Failed') ?? ''
      }
      log(kubectl(['logs', made]).stdout.trimEnd())
      if (!ended) throw failure(`${made} did not end within ${WAIT} s`)
      if (ended === 'Failed') throw failure(`${made} failed: its log is above`)
    } finally {
      kubectl(['delete', made, '--wait=false'])
    }
  }

  // Lets people run the deploy commands of an environment, or stops them: puts them into its
  // operators' group or takes them out of it. The shared unit makes the group and leaves its
  // members alone, so that who they are stays out of the repository. Run by an administrator, with
  // their own profile; each person is a member of the organisation. Safe to run again.
  function access(way) {
    const { positionals } = parseArgs({ args: rest, allowPositionals: true })
    if (positionals.length < 2) throw misuse()
    const [name, ...emails] = positionals
    const settings = environment(name)
    const { read, change } = scw(env)

    // The name the shared unit gives the group
    const groupName = `${settings.project}-operators`
    const group = read(['iam', 'group', 'list', `name=${groupName}`]).find(
      (candidate) => candidate.name === groupName,
    )
    if (!group) throw failure(`no group ${groupName}: first pnpm deploy:apply ${name} shared`)

    // Every person is found before anyone changes
    const users = read(['iam', 'user', 'list'])
    const people = emails.map((email) => {
      const user = users.find((candidate) => candidate.email === email)
      if (!user) throw failure(`${email} is not a member of the organisation`)
      return { email, id: user.id }
    })
    for (const { email, id } of people) {
      if (way === 'revoke') {
        if ((group.user_ids ?? []).includes(id)) {
          change(['iam', 'group', 'remove-member', `group-id=${group.id}`, `user-id=${id}`])
        }
        log(`${email} can no longer run the deploy commands in ${settings.project}`)
      } else {
        change(['iam', 'group', 'add-members', `group-id=${group.id}`, `user-ids.0=${id}`])
        log(`${email} can run the deploy commands in ${settings.project}`)
      }
    }
  }

  // plan and apply. A plan meant for an apply allows no mocked dependency outputs
  // (DEPLOY_EXACT_PLAN): a saved plan keeps every value a unit was handed, so a unit whose
  // dependencies are not applied yet fails to plan instead, and is applied in a later run. The
  // plans are encrypted like the state. Without a unit, every unit but shared, which only an
  // administrator applies and only by its name.
  async function stack(mode) {
    const options =
      mode === 'plan'
        ? { save: { type: 'boolean', default: false } }
        : {
            saved: { type: 'boolean', default: false },
            'no-plan': { type: 'boolean', default: false },
          }
    const { values, positionals } = parseArgs({ args: rest, options, allowPositionals: true })
    if (positionals.length < 1 || positionals.length > 2 || (values.saved && values['no-plan'])) {
      throw misuse()
    }
    const [name, unit] = positionals
    const settings = environment(name)
    const vars = {
      ...operator(settings),
      TG_NO_DEPENDENCY_FETCH_OUTPUT_FROM_STATE: 'true',
    }
    await withCluster(settings, unit, async () => {
      const filter = unit ?? '!shared'
      if (!unit || unit === 'supabase') await trySupabaseToken(settings, vars)
      // Grafana's provider of the cockpit unit signs in to Cockpit's Grafana with the operator's own
      // key, an ephemeral variable of the unit, so it reaches neither a plan nor the state
      const withCockpit = /^unit "cockpit"/m.test(
        fs.read(join(settings.live, 'terragrunt.stack.hcl')),
      )
      if (withCockpit && (!unit || unit === 'cockpit')) {
        vars.TF_VAR_operator_secret_key = scw(vars).secretKey()
      }
      const plans = join(settings.live, '.terragrunt-plans')
      const withUnit = unit ? `${unit} ` : ''
      const stackRun = (filters, words) => [
        'stack',
        'run',
        '--working-dir',
        settings.live,
        ...filters.flatMap((one) => ['--filter', one]),
        ...words,
      ]
      const run = (words, extra = {}, filters = [filter]) =>
        interactive('terragrunt', stackRun(filters, words), { ...vars, ...extra })

      const planExact = () => {
        fs.remove(plans)
        try {
          run(['--out-dir', plans, '--', 'plan'], { DEPLOY_EXACT_PLAN: 'true' })
        } catch (error) {
          throw failure(
            `A unit did not plan. If its dependencies are not applied yet, apply them first by name: pnpm deploy:apply ${name} <unit>`,
            error.exitCode,
          )
        }
      }
      // The one answer of an apply, or of a round of one: Terragrunt asks nothing more
      const confirm = async (question) => {
        if (!/^(y|Y|yes)$/.test(await ask(question))) throw failure('Nothing applied.')
      }

      /** The units of the environment, in the order of terragrunt.stack.hcl, but shared. */
      const stackUnits = () =>
        [...fs.read(join(settings.live, 'terragrunt.stack.hcl')).matchAll(/^unit "([^"]+)"/gm)]
          .map((match) => match[1])
          .filter((one) => one !== 'shared')

      if (mode === 'plan' && !values.save) {
        // Plans into a directory of its own, so that the plans --save kept stay, then shows the plan
        // of each unit that would change, read as JSON from OpenTofu and never written to disk: the
        // JSON holds sensitive values in plain text. Exactly, as an apply's round does: a unit whose
        // dependencies are not applied yet would plan against mocked outputs, which show nothing
        // true and which a provider of the cluster refuses, so it is named as waiting instead.
        const shown = join(settings.live, '.terragrunt-cache', 'plan')
        const quiet = ['--log-level', 'warn', '--summary-disable']
        const showOf = (one, words) =>
          stackRun([one], [...quiet, '--tf-forward-stdout', '--out-dir', shown, '--', ...words])
        const exact = { ...vars, DEPLOY_EXACT_PLAN: 'true' }
        fs.remove(shown)
        try {
          // A unit that failed is told apart by the plan it did not keep, not by the status. The
          // plans as they ran are not shown, each is below; nor are the errors of a unit that waits
          // for another, unless a unit failed for another reason
          const { stderr } = runTool(
            'terragrunt',
            stackRun(
              [filter],
              [...quiet, '--queue-ignore-errors', '--out-dir', shown, '--', 'plan'],
            ),
            { env: exact, capture: true, errors: true },
          )
          const units = unit ? [unit] : stackUnits()
          const planned = units.filter((one) =>
            fs.exists(join(shown, '.terragrunt-stack', one, 'tfplan.tfplan')),
          )
          const reads = waitingUnits(stderr, {
            units,
            read: (path) => (fs.exists(path) ? fs.read(path) : undefined),
          })
          const waiting = units.filter((one) => !planned.includes(one) && reads.has(one))
          const failed = units.filter((one) => !planned.includes(one) && !reads.has(one))
          const printed = failed.length > 0 ? stderr : withoutErrors(stderr)
          if (printed.trim()) trace(printed.trimEnd())
          // Said after the plans, where it is read
          const unplanned = () => {
            if (waiting.length > 0) {
              log(
                `Not planned until the units they read are applied: ${waiting.map((one) => `${one} (${reads.get(one).join(', ')})`).join(', ')}`,
              )
            }
            if (failed.length > 0) log(`Not planned, for the errors above: ${failed.join(', ')}`)
          }
          if (planned.length === 0) {
            unplanned()
            throw failure(
              `No unit planned: see the errors above. A unit plans once the units it reads are applied: pnpm deploy:apply ${name}`,
            )
          }
          let changed = 0
          for (const one of planned) {
            const json = runTool('terragrunt', showOf(one, ['show', '-json']), { env: exact })
            if (json.status !== 0) {
              throw failure(`the plan of ${one} could not be shown`, json.status)
            }
            if (!changes(JSON.parse(json.stdout))) continue
            changed++
            log(`\n══════ ${one} ══════`)
            interactive('terragrunt', showOf(one, ['show']), exact)
          }
          unplanned()
          if (planned.length === units.length && changed === 0) {
            log(`No changes: applying ${name}${unit ? ` (${unit})` : ''} would change nothing`)
          }
        } finally {
          fs.remove(shown)
        }
        return
      }
      if (mode === 'plan') {
        planExact()
        log(`The plans are kept for pnpm deploy:apply ${name} ${withUnit}--saved`)
        return
      }
      const target = `${name}${unit ? ` (${unit})` : ''}`
      if (values['no-plan']) {
        // Each unit plans at its apply, after the units it reads, with their real outputs: the way
        // through a first setup, where an exact plan of a later unit fails
        await confirm(`Apply ${target} with no plan shown first? [y/N] `)
        return run(['--', 'apply'], { TG_NON_INTERACTIVE: 'true' })
      }
      // A unit without a kept plan would otherwise be planned and approved here unseen: OpenTofu asks
      // for it instead. A kept plan applies without asking.
      const applyKept = (filters) =>
        run(['--out-dir', plans, '--', 'apply'], { TG_NO_AUTO_APPROVE: 'true' }, filters)
      if (values.saved || unit) {
        if (values.saved && !fs.exists(plans)) {
          throw failure(`No plans are kept: pnpm deploy:plan ${name} ${withUnit}--save first`)
        }
        if (!values.saved) planExact()
        await confirm(`Apply the plans above to ${target}? [y/N] `)
        applyKept([filter])
        fs.remove(plans)
        return
      }
      // Every unit but shared, in rounds: an exact plan takes no mocked output, so a unit whose
      // dependencies are not applied yet cannot plan before them. Each round plans every unit still
      // waiting and goes on past those that fail, shows the plans, asks once and applies exactly the
      // plans it showed; the next round plans those that waited, with the outputs just applied. A
      // round that plans nothing stops the apply.
      const units = stackUnits()
      let waiting = units
      for (;;) {
        const filters = waiting === units ? [filter] : waiting
        fs.remove(plans)
        // A unit that failed is told apart by the plan it did not keep, not by the status
        runTool(
          'terragrunt',
          stackRun(filters, ['--queue-ignore-errors', '--out-dir', plans, '--', 'plan']),
          {
            env: { ...vars, DEPLOY_EXACT_PLAN: 'true' },
            capture: false,
          },
        )
        const planned = waiting.filter((one) =>
          fs.exists(join(plans, '.terragrunt-stack', one, 'tfplan.tfplan')),
        )
        const later = waiting.filter((one) => !planned.includes(one))
        if (planned.length === 0) {
          throw failure(
            `No unit planned: see the errors above. A unit that reads shared plans once an administrator applied it: pnpm deploy:apply ${name} shared`,
          )
        }
        const every = planned.length === units.length
        if (later.length > 0) log(`Planned once those are applied: ${later.join(', ')}`)
        await confirm(
          `Apply the plans above to ${every ? name : `${name} (${planned.join(', ')})`}? [y/N] `,
        )
        applyKept(every ? [filter] : planned)
        fs.remove(plans)
        if (later.length === 0) return
        waiting = later
      }
    })
    // The shared unit makes External Secrets' key and its rule
    if (mode === 'apply' && unit === 'shared') await checkSecrets(name, { afterApply: true })
  }

  if (!Object.hasOwn(commands, command ?? ''))
    throw usage(`pnpm deploy:<command>, one of ${COMMANDS}`)
  await commands[command]()
}

/* node:coverage ignore next 6 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  deploy().catch((error) => {
    console.error(error.message)
    process.exitCode = error.exitCode ?? 1
  })
}
