import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { describe, it } from 'node:test'
import { parse } from 'yaml'
import {
  deploy,
  newPassphrase,
  nodeAsk,
  nodeFs,
  nodeRun,
  secretNames,
  setting,
  waitingUnits,
  withSetting,
} from './deploy.mjs'

const ROOT = '/repo'
const LIVE = `${ROOT}/infra/live/dev`
const SETTINGS = `${LIVE}/env.yaml`
const PLANS = `${LIVE}/.terragrunt-plans`
const STACK = `${LIVE}/terragrunt.stack.hcl`
const UNITS = ['secrets', 'cache', 'mail', 'files', 'supabase', 'deployment', 'github', 'shared']
const STACK_HCL = UNITS.map((unit) => `unit "${unit}" {\n  path = "${unit}"\n}\n`).join('\n')
const planned = (unit) => `${PLANS}/.terragrunt-stack/${unit}/tfplan.tfplan`
const PROJECT_ID = '11111111-1111-1111-1111-111111111111'
const FILES_ID = '22222222-2222-2222-2222-222222222222'
const BACKUPS_ID = '33333333-3333-3333-3333-333333333333'
const PASSPHRASE = 'p'.repeat(64)
const NOW = Date.parse('2026-11-20T12:00:00Z')
const CLUSTER_ID = '7c299572-981c-46b6-92d4-84ff185e8ebf'
const KUBECONFIG = 'apiVersion: v1\nkind: Config\n'

/** The Job of a release's database steps, as the cluster holds it. */
const DATABASE_STEPS = {
  apiVersion: 'batch/v1',
  kind: 'Job',
  metadata: {
    name: 'database-steps',
    namespace: 'opos',
    uid: 'job-uid',
    labels: { 'app.kubernetes.io/instance': 'opos' },
    annotations: { 'argocd.argoproj.io/hook': 'Sync' },
  },
  spec: {
    backoffLimit: 0,
    activeDeadlineSeconds: 900,
    selector: { matchLabels: { 'batch.kubernetes.io/controller-uid': 'job-uid' } },
    template: {
      metadata: {
        labels: {
          'app.kubernetes.io/name': 'database-steps',
          'batch.kubernetes.io/controller-uid': 'job-uid',
        },
      },
      spec: {
        restartPolicy: 'Never',
        imagePullSecrets: [{ name: 'registry' }],
        securityContext: { runAsNonRoot: true, runAsUser: 1000 },
        containers: [
          {
            name: 'database-steps',
            image: 'rg.nl-ams.scw.cloud/opos/tools:4f1c2d9',
            args: ['tools', 'once'],
            env: [
              {
                name: 'POSTGRES_PASSWORD',
                valueFrom: { secretKeyRef: { name: 'database-steps' } },
              },
              {
                name: 'DATABASE_MIGRATION_URL',
                value: 'postgres://postgres:$(POSTGRES_PASSWORD)@db',
              },
            ],
            securityContext: { allowPrivilegeEscalation: false },
          },
        ],
      },
    },
  },
  status: { succeeded: 1 },
}

const ENV_YAML = [
  '# Dev',
  'scaleway:',
  '  # the project',
  '  project: opos-land-dev',
  `  project_id: ${PROJECT_ID}`,
  '  region: fr-par',
  '',
  'dns:',
  '  zone: dev.opos.land',
  '',
  'files:',
  '  # made by the bootstrap',
  '  project: dev-opos-land-files',
  '  project_id:',
  '  bucket: dev-opos-land-files',
  '',
].join('\n')

/**
 * Scaleway, Terragrunt and gh as `state` describes them; records every call with its environment
 * and input.
 */
function fakeTools(state = {}) {
  const world = {
    accessKey: 'SCWOPERATOR',
    expiresAt: undefined,
    buckets: new Set(),
    secrets: [],
    versions: 0,
    projects: [],
    domains: [],
    validated: false,
    groups: [{ id: 'group-id', name: 'opos-land-dev-operators', user_ids: ['user-a'] }],
    users: [
      { id: 'user-a', email: 'a@example.com' },
      { id: 'user-b', email: 'b@example.com' },
    ],
    stored: {},
    ghSignedIn: true,
    status: {},
    // The status each HTTP API answers with, by the start of its address
    http: {},
    // The units each exact plan of an apply's rounds plans, in turn; every one it is given when unset
    rounds: undefined,
    // The plan each unit shows as JSON, by its name; a unit not here changes nothing
    plans: {},
    clusters: [
      { id: 'other', name: 'opos-dev-old' },
      { id: CLUSTER_ID, name: 'opos-dev' },
    ],
    databaseSteps: DATABASE_STEPS,
    conditions: ['', 'Complete'],
    logs: 'Granted the admin role to account a1b2.\n',
    vault: [],
    objects: {},
    // OPOS's ExternalSecrets, each synced after a request unless `stale` names it, and how the
    // store answers the probe of secret:check: refused, read, missing or silent
    externalSecrets: [
      { name: 'api', refreshTime: '2026-11-20T11:00:00Z' },
      { name: 'database-steps', refreshTime: '2026-11-20T11:00:00Z' },
    ],
    stale: [],
    probe: 'refused',
    ...state,
  }
  world.buckets = new Set(world.buckets)
  const calls = []
  const ok = (value) => ({ status: 0, stdout: JSON.stringify(value) })

  function scw(args) {
    const words = args[0] === '-p' ? args.slice(2) : args
    const value = (name) => words.find((word) => word.startsWith(`${name}=`))?.split('=')[1]
    const command = words.slice(0, 3).join(' ')
    if (words[0] === 'login') return { status: world.status.login ?? 0, stdout: '' }
    switch (command) {
      case 'config get access-key':
        return world.accessKey
          ? { status: 0, stdout: `${world.accessKey}\n` }
          : { status: 1, stdout: '' }
      case 'config get secret-key':
        return { status: 0, stdout: 'operator-secret\n' }
      case 'config unset default-project-id':
      case 'config unset default-region':
        return { status: 0, stdout: '' }
      case `iam api-key get`:
        return world.expiresAt === null
          ? { status: 1, stdout: '' }
          : ok({ expires_at: world.expiresAt })
      case 'object bucket get':
        return { status: world.buckets.has(words[3]) ? 0 : 1, stdout: '' }
      case 'object bucket create':
        world.buckets.add(words[3])
        return ok({})
      case 'object bucket update':
        return ok({})
      case 'secret secret list':
        // `partialNames`: a filter that matches a part of the name, as scw's may
        return ok(
          world.secrets.filter((secret) =>
            world.partialNames
              ? secret.name.includes(value('name'))
              : secret.name === value('name'),
          ),
        )
      case 'secret secret create': {
        const id = value('name') === 'eso-scope-probe' ? 'probe-id' : 'passphrase-id'
        world.secrets.push({ id, name: value('name') })
        return ok({ id })
      }
      case 'secret secret delete':
        world.secrets = world.secrets.filter(({ id }) => id !== value('secret-id'))
        // scw prints a sentence, no JSON, for a deletion
        return { status: 0, stdout: '✅ Secret has been successfully deleted.\n' }
      case 'secret version list':
        return ok(Array.from({ length: world.versions }, () => ({})))
      case 'secret version create':
        world.versions++
        return ok({})
      case 'secret version access':
        // A secret with no version enabled, as Scaleway answers it
        if (world.stored[value('secret-id')] === undefined) return { status: 1, stdout: '' }
        return ok({ data: Buffer.from(world.stored[value('secret-id')]).toString('base64') })
      case 'secret version access-by-path':
        if (value('secret-name') === 'cluster-kubeconfig') {
          // The operator entered k3s's file in base64, and Secret Manager hands it out in base64
          if (world.k3sKubeconfig === undefined) return { status: 1, stdout: '' }
          const entered = Buffer.from(world.k3sKubeconfig).toString('base64')
          return ok({ data: Buffer.from(entered).toString('base64') })
        }
        return ok(world.passphrase ? { data: world.passphrase } : {})
      case 'account project list':
        return ok(world.projects)
      case 'account project create': {
        const id = value('name').endsWith('-backups') ? BACKUPS_ID : FILES_ID
        world.projects.push({ id, name: value('name') })
        return ok({ id })
      }
      case 'domain domain list':
        return ok(world.domains.map((domain) => ({ domain })))
      case 'domain external-domain register':
        world.domains.push(value('domain'))
        return ok({})
      case 'domain domain get':
        return ok(
          world.validated
            ? { status: 'active' }
            : {
                status: 'pending',
                external_domain_registration_status: { validation_token: 'the-token' },
              },
        )
      case 'iam group list':
        return ok(world.groups)
      case 'iam user list':
        return ok(world.users)
      case 'iam group add-members':
      case 'iam group remove-member':
        return ok({})
      case 'k8s cluster list':
        return ok(world.clusters)
      case 'k8s kubeconfig get':
        return { status: 0, stdout: KUBECONFIG }
      default:
        throw new Error(`unexpected scw ${args.join(' ')}`)
    }
  }

  // The SSH tunnel of a k3s cluster, its opening and closing in turn among the calls of the tools
  const tunnel = async (cluster, { env }) => {
    calls.push({ file: 'tunnel', args: ['open', cluster.sshHost, cluster.apiAddress], env })
    if (world.tunnelFails) throw Object.assign(new Error('ssh exited with 255'), { exitCode: 1 })
    return { close: () => calls.push({ file: 'tunnel', args: ['close'] }) }
  }

  const run = (file, args, options = {}) => {
    calls.push({
      file,
      args,
      env: options.env,
      input: options.input,
      capture: options.capture,
      errors: options.errors,
    })
    const line = `${file} ${args.join(' ')}`
    const failing = Object.keys(world.status).find((prefix) => line.startsWith(prefix))
    if (failing) return { status: world.status[failing], stdout: '' }
    if (file === 'scw') return scw(args)
    if (file === 'terragrunt') {
      if (args.includes('-json')) {
        const unit = args[args.indexOf('--filter') + 1]
        return { status: 0, stdout: JSON.stringify(world.plans[unit] ?? { resource_changes: [] }) }
      }
      // An exact plan keeps a plan per unit it planned, where the apply finds it
      if (args.at(-1) === 'plan' && args.includes('--out-dir') && world.keep) {
        const filters = args.flatMap((arg, idx) => (args[idx - 1] === '--filter' ? [arg] : []))
        const given = filters.includes('!shared')
          ? UNITS.filter((unit) => unit !== 'shared')
          : filters
        const plans = world.rounds ? (world.rounds.shift() ?? []) : given
        const out = args[args.indexOf('--out-dir') + 1]
        for (const unit of given.filter((name) => plans.includes(name))) {
          world.keep(`${out}/.terragrunt-stack/${unit}/tfplan.tfplan`)
        }
        // Terragrunt's errors: a unit whose dependency is not applied, or one broken otherwise
        const unplanned = given.filter((name) => !plans.includes(name))
        const stack = `${LIVE}/.terragrunt-stack`
        const stderr = [
          ...(unplanned.length > 0
            ? [
                '16:58:06.100 WARN   a warning of the run',
                `\x1b[31m16:58:14.984 ERROR\x1b[0m  Run failed: ${unplanned.length} errors occurred:`,
              ]
            : []),
          ...unplanned.map((name) =>
            world.broken?.includes(name)
              ? `* the configuration of ${name} is broken`
              : world.gained?.includes(name)
                ? `* failed to parse ${stack}/${name}/terragrunt.autoinclude.hcl: error occurred:\n  * ${stack}/${name}/terragrunt.autoinclude.hcl:4,20-30: Unsupported attribute; This object does not have an attribute named "new_output"., and 1 other diagnostic(s)`
                : `* resolving dependency "secrets" outputs: ${stack}/secrets/terragrunt.hcl is a dependency of ${stack}/${name}/terragrunt.hcl but detected no outputs. Either the target module has not been applied yet, or the module has no outputs.\n  consider using mock_outputs`,
          ),
          ...(unplanned.length > 0 ? ['16:58:15.000 WARN   another warning'] : []),
        ].join('\n')
        return { status: unplanned.length > 0 ? 1 : 0, stdout: 'the plans as they ran', stderr }
      }
      return { status: 0, stdout: '' }
    }
    if (file === 'gh')
      return { status: args[1] === 'status' && !world.ghSignedIn ? 1 : 0, stdout: '' }
    if (file === 'pnpm' && args[0] === 'turbo') return { status: 0, stdout: '' }
    if (file === 'kubectl') return kubectl(args.slice(4), options.input, args[3])
    if (file === 'bw') return bw(args, options.input)
    if (file === 'curl') return curl(args)
    throw new Error(`unexpected ${line}`)
  }

  // Bitwarden's CLI over `world.vault`, its items, `world.folders` and `world.collections`; an attachment keeps
  // what the file held when it was attached, read from the files of the run
  function bw(args, input) {
    if (args.at(-1) !== '--nointeraction') throw new Error(`bw ${args.join(' ')} may prompt`)
    const words = args.slice(0, -1)
    const line = words.join(' ')
    const flag = (name) => words[words.indexOf(name) + 1]
    const item = (id) => world.vault.find((candidate) => candidate.id === id)
    const decoded = () => JSON.parse(Buffer.from(input, 'base64').toString())
    if (line === 'status') return ok({ status: world.bwStatus ?? 'unlocked' })
    if (line === 'sync') return { status: 0, stdout: 'Syncing complete.' }
    if (line === 'list collections') return ok(world.collections ?? [])
    if (line === 'list folders')
      return ok([{ id: null, name: 'No Folder' }, ...(world.folders ?? [])])
    if (line.startsWith('list items --search ')) {
      return ok(world.vault.filter(({ name }) => name.includes(flag('--search'))))
    }
    if (line === 'create item') {
      const made = { ...decoded(), id: `item-${world.vault.length + 1}`, attachments: [] }
      world.vault.push(made)
      return ok(made)
    }
    if (line.startsWith('edit item ')) {
      const index = world.vault.findIndex(({ id }) => id === words[2])
      world.vault[index] = { ...decoded(), attachments: world.vault[index].attachments }
      return ok(world.vault[index])
    }
    if (line.startsWith('get item ')) return ok(item(words[2]))
    if (line.startsWith('create attachment ')) {
      const path = flag('--file')
      const held = item(flag('--itemid'))
      held.attachments.push({
        id: `attachment-${held.attachments.length + 1}`,
        fileName: path.split('/').at(-1),
        content: world.files[path],
      })
      return ok(held)
    }
    if (line.startsWith('delete attachment ')) {
      const held = item(flag('--itemid'))
      held.attachments = held.attachments.filter(({ id }) => id !== words[2])
      return { status: 0, stdout: '' }
    }
    throw new Error(`unexpected bw ${line}`)
  }

  // The S3 API of the state's bucket, `world.objects` by key, listed `world.pageSize` keys a page;
  // `world.lostToken` leaves out the token of the next page
  function curl(args) {
    const url = new URL(args.at(-1))
    if (url.searchParams.get('list-type') === '2') {
      const keys = Object.keys(world.objects)
      const from = Number(url.searchParams.get('continuation-token') ?? 0)
      const size = world.pageSize ?? 1000
      const page = keys.slice(from, from + size)
      const more = from + size < keys.length
      return {
        status: 0,
        stdout: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">',
          `<IsTruncated>${more}</IsTruncated>`,
          ...page.map(
            (key) =>
              `<Contents><Key>${key.replaceAll('&', '&amp;')}</Key><Size>1</Size></Contents>`,
          ),
          ...(more && !world.lostToken
            ? [`<NextContinuationToken>${from + size}</NextContinuationToken>`]
            : []),
          '</ListBucketResult>',
        ].join(''),
      }
    }
    const key = decodeURIComponent(url.pathname.split('/').slice(2).join('/'))
    return { status: 0, stdout: world.objects[key] }
  }

  // The cluster's namespace: the Job of the database steps, and each Job made from it, whose
  // conditions come from `world.conditions` in turn, one each time it is read
  function kubectl(args, input, namespace) {
    const line = args.join(' ')
    const externalSecrets = externalSecretsOf(line, input, namespace)
    if (externalSecrets) return externalSecrets
    if (line === 'get job database-steps --output json') {
      return world.databaseSteps
        ? { status: 0, stdout: JSON.stringify(world.databaseSteps) }
        : { status: 1, stdout: '' }
    }
    if (line === 'create --filename - --output name') {
      world.created = JSON.parse(input)
      return { status: 0, stdout: `job.batch/${world.created.metadata.generateName}x7k2p\n` }
    }
    if (/^get job\.batch\/\S+ --output jsonpath=/.test(line)) {
      return { status: 0, stdout: world.conditions.shift() ?? '' }
    }
    if (/^logs job\.batch\/\S+$/.test(line)) return { status: 0, stdout: world.logs }
    if (/^delete job\.batch\/\S+ --wait=false$/.test(line)) return { status: 0, stdout: '' }
    throw new Error(`unexpected kubectl ${line}`)
  }
  // OPOS's ExternalSecrets, the probe of secret:check and the log of External Secrets' controller
  function externalSecretsOf(line, input, namespace) {
    const items = () =>
      world.externalSecrets.map(({ name, refreshTime }) => ({
        metadata: { name },
        ...(refreshTime ? { status: { refreshTime } } : {}),
      }))
    // After the request, External Secrets syncs once `syncAfter` reads went by without it
    if (line === 'get externalsecret --output json') {
      if (world.pending === 0) {
        for (const one of world.externalSecrets) {
          if (!world.stale.includes(one.name)) one.refreshTime = '2026-11-20T12:00:01Z'
        }
      } else if (world.pending > 0) world.pending--
      return ok({ items: items() })
    }
    if (/^annotate externalsecret --all force-sync=\d+ --overwrite$/.test(line)) {
      world.pending = world.syncAfter ?? 0
      return ok({})
    }
    if (line === 'apply --filename -') {
      world.applied = JSON.parse(input)
      return ok({})
    }
    if (line === 'get externalsecret eso-scope-probe --output json') {
      if (world.probe === 'silent') return ok({ status: {} })
      const read = world.probe === 'read'
      return ok({
        status: {
          conditions: [
            {
              type: 'Ready',
              status: read ? 'True' : 'False',
              reason: read ? 'SecretSynced' : 'SecretSyncedError',
            },
          ],
        },
      })
    }
    if (line.startsWith('logs --selector app.kubernetes.io/name=external-secrets')) {
      world.logsRead = { line, namespace }
      // The controller logs the refusal once `refusedAfter` reads went by without it
      const logged = (world.refusedAfter ?? 0) === 0
      if (!logged) world.refusedAfter--
      const error = logged
        ? {
            refused: 'scaleway-sdk-go: insufficient permissions: read secret_manager',
            missing: 'no secret for this name',
          }[world.probe]
        : undefined
      // `otherRefused`: another ExternalSecret refused, which proves nothing of the probe
      const other = world.otherRefused
        ? '{"msg":"Reconciler error","ExternalSecret":{"name":"api"},"error":"scaleway-sdk-go: insufficient permissions"}'
        : '{"msg":"reconciled secret","ExternalSecret":{"name":"api"}}'
      return {
        status: 0,
        stdout: error
          ? `${other}\n{"msg":"Reconciler error","ExternalSecret":{"name":"eso-scope-probe"},"error":"key: name:eso-scope-probe, err: ${error}"}\n`
          : `${other}\n`,
      }
    }
    if (
      line === 'delete externalsecret eso-scope-probe --ignore-not-found --wait=false' ||
      line === 'delete externalsecret eso-scope-probe --ignore-not-found'
    )
      return ok({})
    return null
  }

  // Secret Manager's API and Supabase's Management API
  const requests = []
  const request = async (url, options = {}) => {
    requests.push({ url, ...options, body: options.body && JSON.parse(options.body) })
    const answering = Object.keys(world.http).find((prefix) => url.startsWith(prefix))
    const status = answering ? world.http[answering] : 200
    if (status === 'unreachable') throw new TypeError('fetch failed')
    if (status === 200 && options.method === 'POST' && url.endsWith('/versions')) world.versions++
    return { ok: status === 200, status, json: async () => ({}) }
  }
  return { run, tunnel, calls, world, request, requests }
}

async function call(
  args,
  { tools = fakeTools(), files = { [SETTINGS]: ENV_YAML, [STACK]: STACK_HCL }, answers = [] } = {},
) {
  tools.world.keep = (path) => {
    files[path] = ''
  }
  tools.world.files = files
  const out = []
  const traced = []
  const written = []
  const asked = []
  const removed = []
  const slept = []
  const modes = {}
  await deploy({
    args,
    root: ROOT,
    env: { HOME: '/home/op', PATH: '/bin' },
    fs: {
      exists: (path) => path in files,
      read: (path) => files[path],
      write: (path, text, options) => {
        files[path] = text
        if (options?.mode !== undefined) modes[path] = options.mode
      },
      remove: (path) => {
        removed.push(path)
        for (const name of Object.keys(files)) {
          if (name === path || name.startsWith(`${path}/`)) delete files[name]
        }
      },
    },
    run: tools.run,
    tunnel: tools.tunnel,
    request: tools.request,
    ask: async (question, options) => {
      asked.push({ question, hidden: options?.hidden ?? false })
      return answers.shift() ?? ''
    },
    random: () => PASSPHRASE,
    now: () => NOW,
    stdin: () => 'null',
    write: (text) => written.push(text),
    isTTY: false,
    log: (line) => out.push(line),
    trace: (line) => traced.push(line),
    sleep: async (ms) => {
      slept.push(ms)
    },
  })
  return {
    out: out.join('\n'),
    traced,
    written: written.join(''),
    asked,
    removed,
    slept,
    modes,
    files,
    tools,
  }
}

const lines = (calls, file) =>
  calls.filter((entry) => entry.file === file).map(({ args }) => args.join(' '))
const scwChanges = (calls) =>
  calls
    .filter(({ file }) => file === 'scw')
    .map(({ args }) => args.slice(0, 3).join(' '))
    .filter((command) => /create|update|register|add-members|remove-member/.test(command))

describe('setting', () => {
  it('reads a plain value one level inside a top-level block', () => {
    assert.equal(setting(ENV_YAML, 'scaleway', 'project'), 'opos-land-dev')
    assert.equal(setting(ENV_YAML, 'files', 'project'), 'dev-opos-land-files')
    assert.equal(setting(ENV_YAML, 'dns', 'zone'), 'dev.opos.land')
  })

  it('reads nothing for an empty value, a missing key or a missing block', () => {
    assert.equal(setting(ENV_YAML, 'files', 'project_id'), '')
    assert.equal(setting(ENV_YAML, 'dns', 'project'), '')
    assert.equal(setting(ENV_YAML, 'cache', 'image'), '')
  })
})

describe('withSetting', () => {
  it('fills the value of a key in its block alone', () => {
    const filled = withSetting(ENV_YAML, 'files', 'project_id', FILES_ID)
    assert.equal(setting(filled, 'files', 'project_id'), FILES_ID)
    assert.equal(setting(filled, 'scaleway', 'project_id'), PROJECT_ID)
    assert.equal(filled.split('\n').length, ENV_YAML.split('\n').length)
  })

  it('refuses a key its block does not hold', () => {
    assert.throws(() => withSetting(ENV_YAML, 'dns', 'project_id', FILES_ID), /dns\.project_id/)
  })
})

describe('deploy', () => {
  it('names its commands when given none or another', async () => {
    await assert.rejects(call([]), /usage: pnpm deploy:<command>/)
    await assert.rejects(call(['unknown', 'dev']), /usage: pnpm deploy:<command>/)
  })

  const COMMANDS = [
    'login',
    'bootstrap',
    'access:grant',
    'access:revoke',
    'plan',
    'apply',
    'destroy',
    'import',
    'output',
    'secret:set',
    'secret:get',
    'cache:run',
    'admin:grant',
    'admin:revoke',
    'secret:check',
  ]

  it('lists every command with its arguments on --help alone, and runs nothing', async () => {
    const tools = fakeTools()
    const { out } = await call(['--help'], { tools })
    for (const command of COMMANDS) assert.match(out, new RegExp(`pnpm deploy:${command} <`))
    assert.deepEqual(tools.calls, [])
  })

  it("tells a command's arguments, flags and who runs it on --help or -h, and runs nothing", async () => {
    for (const command of COMMANDS) {
      for (const args of [
        [command, '--help'],
        [command, 'dev', '-h'],
      ]) {
        const tools = fakeTools()
        const { out } = await call(args, { tools })
        assert.match(out, new RegExp(`^usage: pnpm deploy:${command} <environment>`), command)
        assert.match(out, /\n\nRun by (an operator|an administrator)/, command)
        for (const line of out.split('\n')) assert.ok(line.length <= 100, `${command}: ${line}`)
        assert.deepEqual(tools.calls, [], command)
      }
    }
  })

  it('keeps out of the help of a command what the task list no longer says', async () => {
    const help = async (command) => (await call([command, '--help'])).out
    assert.match(await help('apply'), /--saved +applies the plans of pnpm deploy:plan --save/)
    assert.match(await help('apply'), /--no-plan +/)
    assert.doesNotMatch((await help('apply')) + (await help('plan')), /--ref/)
    assert.match(await help('plan'), /--save +/)
    assert.match(await help('apply'), /never by an agent/)
    assert.match(await help('bootstrap'), /an administrator of the Scaleway organisation/)
    assert.match(await help('access:grant'), /an administrator of the Scaleway organisation/)
    assert.match(await help('import'), /a DNS record made by hand/)
    assert.match(await help('login'), /24 hours/)
    assert.doesNotMatch(await help('output'), /never by an agent/)
  })

  it('stops for an environment without settings, before running anything', async () => {
    const tools = fakeTools()
    await assert.rejects(
      call(['plan', 'prod'], { tools }),
      /no environment has its settings at infra\/live\/prod\/env\.yaml/,
    )
    assert.equal(tools.calls.length, 0)
  })

  it('stops for settings that name no project, project id or region', async () => {
    for (const line of [
      '  project: opos-land-dev',
      `  project_id: ${PROJECT_ID}`,
      '  region: fr-par',
    ]) {
      const tools = fakeTools()
      const files = { [SETTINGS]: ENV_YAML.replace(`${line}\n`, '') }
      await assert.rejects(
        call(['output', 'dev'], { tools, files }),
        /names no scaleway project/,
        line,
      )
      assert.equal(tools.calls.length, 0)
    }
  })
})

describe('the operator key', () => {
  it("runs a command under the operator's profile, kept apart from the person's own", async () => {
    const { tools } = await call(['output', 'dev'])
    const terragrunt = tools.calls.find(({ file }) => file === 'terragrunt')
    assert.equal(terragrunt.env.SCW_PROFILE, 'opos-land-dev')
    assert.equal(terragrunt.env.SCW_CONFIG_PATH, '/home/op/.config/scw/opos-deploy-dev.yaml')
    // scw's own settings, such as whether its sign-in installs autocomplete, apart as well
    assert.equal(terragrunt.env.SCW_CLI_CONFIG_PATH, '/home/op/.config/scw/opos-deploy-cli.yaml')
    assert.equal(terragrunt.env.AWS_ACCESS_KEY_ID, 'SCWOPERATOR')
    assert.equal(terragrunt.env.AWS_SECRET_ACCESS_KEY, 'operator-secret')
    assert.equal(terragrunt.env.PATH, '/bin')
  })

  it('keeps the profile under XDG_CONFIG_HOME when it is set', async () => {
    const tools = fakeTools()
    await deploy({
      args: ['output', 'dev'],
      root: ROOT,
      env: { HOME: '/home/op', XDG_CONFIG_HOME: '/xdg' },
      fs: { exists: () => true, read: () => ENV_YAML },
      run: tools.run,
      log: () => {},
    })
    assert.equal(tools.calls.at(-1).env.SCW_CONFIG_PATH, '/xdg/scw/opos-deploy-dev.yaml')
    assert.equal(tools.calls.at(-1).env.SCW_CLI_CONFIG_PATH, '/xdg/scw/opos-deploy-cli.yaml')
  })

  it("keeps the profile under the user's home without HOME", async () => {
    const tools = fakeTools()
    await deploy({
      args: ['output', 'dev'],
      root: ROOT,
      env: {},
      fs: { exists: () => true, read: () => ENV_YAML },
      run: tools.run,
    })
    assert.equal(
      tools.calls.at(-1).env.SCW_CONFIG_PATH,
      join(homedir(), '.config/scw/opos-deploy-dev.yaml'),
    )
  })

  it('asks to sign in first when the profile holds no key', async () => {
    const tools = fakeTools({ accessKey: '' })
    await assert.rejects(call(['output', 'dev'], { tools }), /pnpm deploy:login dev first/)
    assert.deepEqual(lines(tools.calls, 'terragrunt'), [])
  })
})

describe('login', () => {
  it('signs in to Scaleway for 24 hours and to GitHub, then clears the profile of its project', async () => {
    const tools = fakeTools({ accessKey: '', ghSignedIn: false })
    await call(['login', 'dev'], { tools })
    assert.deepEqual(lines(tools.calls, 'scw'), [
      'config get access-key',
      `-p opos-land-dev login project-id=${PROJECT_ID} expires-at=+24h`,
      '-p opos-land-dev config unset default-project-id',
      '-p opos-land-dev config unset default-region',
    ])
    assert.deepEqual(lines(tools.calls, 'gh'), ['auth status', 'auth login'])
    const login = tools.calls.find(({ args }) => args.includes('login'))
    assert.equal(login.capture, false)
  })

  it("asks nothing after the browser: no telemetry, no autocomplete, the profile's old key replaced", async () => {
    const tools = fakeTools({ expiresAt: '2026-11-20T12:30:00Z' })
    const { files, modes } = await call(['login', 'dev'], { tools })
    // The profile made anew, its expiring key gone, with the answer to the telemetry question
    // that scw then never asks; readable by the person alone, as scw wants it
    const config = '/home/op/.config/scw/opos-deploy-dev.yaml'
    assert.equal(files[config], 'profiles:\n  opos-land-dev:\n    send_telemetry: false\n')
    assert.equal(modes[config], 0o600)
    const login = tools.calls.findIndex(({ args }) => args.includes('login'))
    assert.equal(tools.calls[login].env.SCW_CONFIG_PATH, config)
    // A settings file of the deploy commands' own, so that the sign-in installs no autocomplete
    // and the person's own settings stay as they are
    assert.equal(
      files['/home/op/.config/scw/opos-deploy-cli.yaml'],
      'install_autocomplete: false\n',
    )
    assert.equal(
      tools.calls[login].env.SCW_CLI_CONFIG_PATH,
      '/home/op/.config/scw/opos-deploy-cli.yaml',
    )
    // An input that ends at once: scw takes the default of the one question left, to replace the
    // profile's expiring key, without waiting for the terminal
    assert.equal(tools.calls[login].input, '')
    assert.equal(tools.calls[login].capture, false)
  })

  it('keeps a key with more than an hour left, and a GitHub sign-in', async () => {
    const tools = fakeTools({ expiresAt: '2026-11-20T18:00:00Z' })
    const { out, files } = await call(['login', 'dev'], { tools })
    assert.ok(!lines(tools.calls, 'scw').some((line) => / login |send-telemetry/.test(line)))
    assert.ok(!('/home/op/.config/scw/opos-deploy-cli.yaml' in files))
    assert.ok(!('/home/op/.config/scw/opos-deploy-dev.yaml' in files))
    assert.match(out, /signed in as profile opos-land-dev until 2026-11-20T18:00:00Z/)
    assert.deepEqual(lines(tools.calls, 'gh'), ['auth status'])
  })

  it('signs in again for a key about to expire, one with no expiry or one it cannot read', async () => {
    for (const expiresAt of ['2026-11-20T12:30:00Z', '', null]) {
      const tools = fakeTools({ expiresAt })
      await call(['login', 'dev'], { tools })
      assert.ok(
        lines(tools.calls, 'scw').some((line) => line.includes(' login ')),
        String(expiresAt),
      )
    }
  })

  it('asks for one environment', async () => {
    await assert.rejects(call(['login']), /usage: pnpm deploy:login <environment>/)
  })

  it('stops when the sign-in fails', async () => {
    const tools = fakeTools({ accessKey: '', status: { 'scw -p opos-land-dev login': 1 } })
    await assert.rejects(call(['login', 'dev'], { tools }), /scw -p opos-land-dev login .* failed/)
  })
})

describe('bootstrap', () => {
  it('makes everything a new environment needs and writes the files project into env.yaml', async () => {
    const { tools, out, traced, files } = await call(['bootstrap', 'dev'])
    const { calls, world } = tools

    assert.deepEqual(scwChanges(calls), [
      'object bucket create',
      'secret secret create',
      'account project create',
      'domain external-domain register',
    ])
    assert.ok(
      lines(calls, 'scw').includes(
        `object bucket create opos-land-dev-tofu-state enable-versioning=true acl=private project-id=${PROJECT_ID} region=fr-par -o json`,
      ),
    )
    assert.ok(
      lines(calls, 'scw').some((line) => /^secret secret create .*protected=true/.test(line)),
    )
    // The passphrase reaches Secret Manager in a request's body, never as an argument
    assert.deepEqual(tools.requests, [
      {
        url: 'https://api.scaleway.com/secret-manager/v1beta1/regions/fr-par/secrets/passphrase-id/versions',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': 'operator-secret' },
        body: { data: Buffer.from(PASSPHRASE).toString('base64'), disable_previous: false },
      },
    ])
    assert.ok(
      calls.every(
        ({ args, input }) => !args.some((arg) => arg.includes(PASSPHRASE)) && input === undefined,
      ),
    )
    assert.ok(
      traced.includes(
        '+ POST secret-manager/v1beta1/regions/fr-par/secrets/passphrase-id/versions',
      ),
    )
    assert.ok(
      lines(calls, 'scw').some((line) =>
        line.startsWith('account project create name=dev-opos-land-files '),
      ),
    )
    // With the administrator's own profile, never the operators'
    assert.ok(calls.every(({ env }) => env.SCW_PROFILE === undefined))

    assert.equal(setting(files[SETTINGS], 'files', 'project_id'), FILES_ID)
    assert.equal(world.versions, 1)
    assert.match(out, /_scaleway-challenge\.dev TXT the-token/)
    assert.match(out, /next: pnpm deploy:login dev, pnpm deploy:apply dev shared, then/)
    assert.match(out, /pnpm deploy:access:grant dev <email>\.\.\. for each operator/)
    assert.match(out, /files project: dev-opos-land-files, 2{8}-/)
    // Every change shows before it runs: each of scw, and the passphrase's request
    assert.equal(traced.length, scwChanges(calls).length + tools.requests.length)
    for (const line of traced) assert.match(line, /^\+ (scw |POST )/)
  })

  it('stops when Secret Manager refuses the passphrase, or the key to send it with is missing', async () => {
    await assert.rejects(
      call(['bootstrap', 'dev'], {
        tools: fakeTools({ http: { 'https://api.scaleway.com': 403 } }),
      }),
      /Secret Manager refused the state's passphrase \(403\)/,
    )
    const keyless = fakeTools({ status: { 'scw config get secret-key': 1 } })
    await assert.rejects(
      call(['bootstrap', 'dev'], { tools: keyless }),
      /scw config get secret-key failed/,
    )
    assert.deepEqual(keyless.requests, [])
  })

  it('changes nothing but the bucket versioning when everything is there', async () => {
    const tools = fakeTools({
      buckets: ['opos-land-dev-tofu-state'],
      secrets: [{ id: 'passphrase-id', name: 'tofu-state-passphrase' }],
      versions: 1,
      projects: [
        { id: 'other', name: 'dev-opos-land-files-old' },
        { id: FILES_ID, name: 'dev-opos-land-files' },
      ],
      domains: ['dev.opos.land'],
      validated: true,
    })
    const filled = withSetting(ENV_YAML, 'files', 'project_id', FILES_ID)
    const files = { [SETTINGS]: filled }
    const { out } = await call(['bootstrap', 'dev'], { tools, files })

    assert.deepEqual(scwChanges(tools.calls), ['object bucket update'])
    assert.equal(files[SETTINGS], filled)
    assert.match(out, /domain: dev\.opos\.land, active/)
    assert.match(out, /_scaleway-challenge\.dev TXT \n/)
  })

  it('writes the id of a files project made before into an env.yaml without it', async () => {
    const tools = fakeTools({ projects: [{ id: FILES_ID, name: 'dev-opos-land-files' }] })
    const { files } = await call(['bootstrap', 'dev'], { tools })
    assert.ok(!scwChanges(tools.calls).includes('account project create'))
    assert.equal(setting(files[SETTINGS], 'files', 'project_id'), FILES_ID)
  })

  it('stops when env.yaml names another files project than the one Scaleway holds', async () => {
    const tools = fakeTools({ projects: [{ id: FILES_ID, name: 'dev-opos-land-files' }] })
    const files = { [SETTINGS]: withSetting(ENV_YAML, 'files', 'project_id', 'another-id') }
    await assert.rejects(
      call(['bootstrap', 'dev'], { tools, files }),
      /files\.project_id is another-id, but dev-opos-land-files is 2{8}-/,
    )
  })

  it('stops on a failed listing instead of reading it as nothing', async () => {
    const tools = fakeTools({ status: { 'scw secret secret list': 1 } })
    await assert.rejects(call(['bootstrap', 'dev'], { tools }), /scw secret secret list .* failed/)
    assert.ok(!scwChanges(tools.calls).includes('secret secret create'))
  })

  it('stops for settings that name no zone or files project', async () => {
    for (const line of ['  zone: dev.opos.land', '  project: dev-opos-land-files']) {
      const tools = fakeTools()
      const files = { [SETTINGS]: ENV_YAML.replace(`${line}\n`, '') }
      await assert.rejects(
        call(['bootstrap', 'dev'], { tools, files }),
        /names no dns zone or no files project/,
      )
      assert.equal(tools.calls.length, 0)
    }
  })

  // docs/specs/0020-production-deployment.md, P1: production's backups lie in a project of their own
  it('makes the backups project where env.yaml names one, and writes its id there', async () => {
    const files = {
      [SETTINGS]: `${ENV_YAML}backups:\n  project: dev-opos-land-backups\n  project_id:\n`,
    }
    const { tools, out } = await call(['bootstrap', 'dev'], { files })

    assert.ok(
      lines(tools.calls, 'scw').some((line) =>
        line.startsWith('account project create name=dev-opos-land-backups '),
      ),
    )
    assert.equal(setting(files[SETTINGS], 'files', 'project_id'), FILES_ID)
    assert.equal(setting(files[SETTINGS], 'backups', 'project_id'), BACKUPS_ID)
    assert.match(out, /backups project: dev-opos-land-backups, 3{8}-/)
  })

  it('stops when env.yaml names another backups project than the one Scaleway holds', async () => {
    const tools = fakeTools({ projects: [{ id: BACKUPS_ID, name: 'dev-opos-land-backups' }] })
    const files = {
      [SETTINGS]: `${ENV_YAML}backups:\n  project: dev-opos-land-backups\n  project_id: another-id\n`,
    }
    await assert.rejects(
      call(['bootstrap', 'dev'], { tools, files }),
      /backups\.project_id is another-id, but dev-opos-land-backups is 3{8}-/,
    )
  })

  // docs/adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md: production's records are written at Cloudflare by its dns unit, and Scaleway
  // holds no domain of it
  it('registers no domain for a zone whose records are at Cloudflare', async () => {
    const files = {
      [SETTINGS]: ENV_YAML.replace(
        '  zone: dev.opos.land\n',
        '  zone: opos.land\n  provider: cloudflare\n',
      ),
    }
    const { tools, out } = await call(['bootstrap', 'dev'], { files })

    assert.ok(!lines(tools.calls, 'scw').some((line) => line.startsWith('domain ')))
    assert.match(out, /records of opos\.land: written at Cloudflare by the dns unit/)
    assert.doesNotMatch(out, /_scaleway-challenge/)
  })

  it('asks for one environment', async () => {
    await assert.rejects(call(['bootstrap']), /usage: pnpm deploy:bootstrap <environment>/)
    await assert.rejects(call(['bootstrap', 'dev', 'prod']), /usage: pnpm deploy:bootstrap/)
  })
})

describe('access', () => {
  it('puts people into the operators group', async () => {
    const { tools, out } = await call(['access:grant', 'dev', 'a@example.com', 'b@example.com'])
    assert.deepEqual(
      lines(tools.calls, 'scw').filter((line) => line.includes('add-members')),
      [
        'iam group add-members group-id=group-id user-ids.0=user-a -o json',
        'iam group add-members group-id=group-id user-ids.0=user-b -o json',
      ],
    )
    assert.match(out, /b@example\.com can run the deploy commands in opos-land-dev/)
  })

  it('takes out only the people who are in it', async () => {
    const { tools, out } = await call(['access:revoke', 'dev', 'a@example.com', 'b@example.com'])
    assert.deepEqual(scwChanges(tools.calls), ['iam group remove-member'])
    assert.ok(
      lines(tools.calls, 'scw').includes(
        'iam group remove-member group-id=group-id user-id=user-a -o json',
      ),
    )
    assert.match(out, /b@example\.com can no longer run the deploy commands in opos-land-dev/)
  })

  it('takes nobody out of a group with no members', async () => {
    const tools = fakeTools({ groups: [{ id: 'group-id', name: 'opos-land-dev-operators' }] })
    await call(['access:revoke', 'dev', 'a@example.com'], { tools })
    assert.deepEqual(scwChanges(tools.calls), [])
  })

  it('changes nobody when one of the people is not a member of the organisation', async () => {
    const tools = fakeTools()
    await assert.rejects(
      call(['access:grant', 'dev', 'a@example.com', 'c@example.com'], { tools }),
      /c@example\.com is not a member of the organisation/,
    )
    assert.deepEqual(scwChanges(tools.calls), [])
  })

  it('stops before the shared unit made the group', async () => {
    const tools = fakeTools({ groups: [] })
    await assert.rejects(
      call(['access:grant', 'dev', 'a@example.com'], { tools }),
      /no group opos-land-dev-operators: first pnpm deploy:apply dev shared/,
    )
  })

  it('asks for an environment and at least one person', async () => {
    await assert.rejects(
      call(['access:grant', 'dev']),
      /usage: pnpm deploy:access:grant <environment> <email>\.\.\./,
    )
    await assert.rejects(
      call(['access:revoke', 'dev']),
      /usage: pnpm deploy:access:revoke <environment> <email>\.\.\./,
    )
  })
})

describe('plan', () => {
  const SHOWN = `${LIVE}/.terragrunt-cache/plan`
  const QUIET = '--log-level warn --summary-disable'
  const show = (unit, json = '') =>
    `stack run --working-dir ${LIVE} --filter ${unit} ${QUIET} --tf-forward-stdout --out-dir ${SHOWN} -- show${json}`

  it('plans every unit but shared, or one, exactly and without the dependencies fetched from the state', async () => {
    const { tools, removed } = await call(['plan', 'dev'])
    assert.deepEqual(lines(tools.calls, 'terragrunt'), [
      `stack run --working-dir ${LIVE} --filter !shared ${QUIET} --queue-ignore-errors --out-dir ${SHOWN} -- plan`,
      ...UNITS.filter((unit) => unit !== 'shared').map((unit) => show(unit, ' -json')),
    ])
    for (const terragrunt of tools.calls.filter(({ file }) => file === 'terragrunt')) {
      assert.equal(terragrunt.env.TG_NO_DEPENDENCY_FETCH_OUTPUT_FROM_STATE, 'true')
      // No mocked output: a plan of a unit whose dependencies are not applied shows nothing true
      assert.equal(terragrunt.env.DEPLOY_EXACT_PLAN, 'true')
    }
    // The plans shown go, and those --save kept stay
    assert.deepEqual(removed, [SHOWN, SHOWN])

    const one = await call(['plan', 'dev', 'files'])
    assert.deepEqual(lines(one.tools.calls, 'terragrunt'), [
      `stack run --working-dir ${LIVE} --filter files ${QUIET} --queue-ignore-errors --out-dir ${SHOWN} -- plan`,
      show('files', ' -json'),
    ])
  })

  it('shows the plan of each unit that would change, in order, and nothing of the rest', async () => {
    const tools = fakeTools({
      plans: {
        github: { output_changes: { url: { actions: ['create'] } } },
        mail: { resource_changes: [{ change: { actions: ['delete', 'create'] } }] },
        files: {
          resource_changes: [{ change: { actions: ['no-op'] } }],
          output_changes: { bucket: { actions: ['no-op'] } },
        },
      },
    })
    const { out } = await call(['plan', 'dev'], { tools })
    const shown = tools.calls.filter(
      ({ file, args }) => file === 'terragrunt' && args.at(-1) === 'show',
    )
    assert.deepEqual(
      shown.map(({ args }) => args.join(' ')),
      [show('mail'), show('github')],
    )
    for (const one of shown) assert.equal(one.capture, false)
    assert.match(out, /══════ mail ══════[\s\S]*══════ github ══════/)
    assert.doesNotMatch(out, /files|No changes/)
  })

  it('says so when no unit would change, and prints nothing else', async () => {
    const { out, traced } = await call(['plan', 'dev'])
    assert.deepEqual(traced, [])
    assert.match(out, /No changes: applying dev would change nothing/)
    const one = await call(['plan', 'dev', 'files'])
    assert.match(one.out, /No changes: applying dev \(files\) would change nothing/)
  })

  it('keeps exact plans with --save', async () => {
    const { tools, out, removed } = await call(['plan', 'dev', '--save'])
    const [terragrunt] = tools.calls.filter(({ file }) => file === 'terragrunt')
    assert.equal(
      terragrunt.args.join(' '),
      `stack run --working-dir ${LIVE} --filter !shared --out-dir ${PLANS} -- plan`,
    )
    assert.equal(terragrunt.env.DEPLOY_EXACT_PLAN, 'true')
    assert.deepEqual(removed, [PLANS])
    assert.match(out, /pnpm deploy:apply dev --saved/)
  })

  it('says which units to apply first when an exact plan fails', async () => {
    const tools = fakeTools({ status: { 'terragrunt stack run': 1 } })
    await assert.rejects(
      call(['plan', 'dev', 'files', '--save'], { tools }),
      /apply them first by name/,
    )
  })

  it('shows the units that planned and names those waiting for units not applied yet', async () => {
    const tools = fakeTools({
      rounds: [['secrets', 'cache']],
      plans: { cache: { resource_changes: [{ change: { actions: ['create'] } }] } },
    })
    const { out } = await call(['plan', 'dev'], { tools })
    assert.deepEqual(lines(tools.calls, 'terragrunt').slice(1), [
      show('secrets', ' -json'),
      show('cache', ' -json'),
      show('cache'),
    ])
    assert.match(
      out,
      /Not planned until the units they read are applied: mail \(secrets\), files \(secrets\), supabase \(secrets\), deployment \(secrets\), github \(secrets\)/,
    )
  })

  it("keeps the plans as they ran and the waiting units' errors to itself, and passes on the rest", async () => {
    const tools = fakeTools({ rounds: [['secrets', 'cache']] })
    const { traced, out } = await call(['plan', 'dev'], { tools })
    const [plan] = tools.calls.filter(({ file }) => file === 'terragrunt')
    assert.equal(plan.capture, true)
    assert.equal(plan.errors, true)
    assert.doesNotMatch(out, /the plans as they ran/)
    const printed = traced.join('\n')
    assert.match(printed, /a warning of the run[\s\S]*another warning/)
    assert.doesNotMatch(printed, /errors occurred|resolving dependency|mock_outputs/)
  })

  it('names as waiting a unit reading an output its dependency gained since it was applied', async () => {
    const tools = fakeTools({ rounds: [['secrets', 'cache']], gained: ['files'] })
    const files = {
      [SETTINGS]: ENV_YAML,
      [STACK]: STACK_HCL,
      [`${LIVE}/.terragrunt-stack/files/terragrunt.autoinclude.hcl`]:
        'dependency "secrets" {\n  config_path = "../secrets"\n}\n  new = dependency.secrets.outputs.new_output\n',
    }
    const { traced, out } = await call(['plan', 'dev'], { tools, files })
    assert.match(out, /Not planned until the units they read are applied: .*files \(secrets\)/)
    assert.doesNotMatch(out, /Not planned, for the errors above/)
    assert.doesNotMatch(traced.join('\n'), /Unsupported attribute/)
  })

  it('passes on every error when a unit failed for another reason than a dependency not applied', async () => {
    const tools = fakeTools({ rounds: [['secrets', 'cache']], broken: ['files'] })
    const { traced, out } = await call(['plan', 'dev'], { tools })
    const printed = traced.join('\n')
    assert.match(printed, /errors occurred[\s\S]*resolving dependency[\s\S]*files is broken/)
    assert.match(out, /Not planned, for the errors above: files/)
    assert.match(
      out,
      /Not planned until the units they read are applied: mail \(secrets\), supabase/,
    )
  })

  it('fails when no unit planned', async () => {
    const tools = fakeTools({ rounds: [[]] })
    await assert.rejects(
      call(['plan', 'dev', 'deployment'], { tools }),
      /No unit planned: see the errors above. A unit plans once the units it reads are applied: pnpm deploy:apply dev/,
    )
    assert.equal(lines(tools.calls, 'terragrunt').length, 1)
  })

  it('passes on the status of a plan it cannot show', async () => {
    const tools = fakeTools({ status: { [`terragrunt ${show('cache', ' -json')}`]: 4 } })
    await assert.rejects(
      call(['plan', 'dev'], { tools }),
      (error) => error.exitCode === 4 && /the plan of cache could not be shown/.test(error.message),
    )
  })

  it('refuses a flag it does not know and a second unit', async () => {
    await assert.rejects(call(['plan', 'dev', '--force']), /Unknown option '--force'/)
    await assert.rejects(call(['plan', 'dev', 'files', 'mail']), /usage: pnpm deploy:plan/)
  })
})

describe("Supabase's access token", () => {
  const files = () => ({
    [SETTINGS]: `${ENV_YAML}\nsupabase:\n  ref: the-ref\n  token_secret: supabase-access-token\n`,
    [STACK]: STACK_HCL,
  })
  const tools = (state = {}) =>
    fakeTools({
      secrets: [{ id: 'supabase-token-id', name: 'supabase-access-token' }],
      stored: { 'supabase-token-id': 'the-supabase-token' },
      ...state,
    })
  const HEALTH = 'https://api.supabase.com/v1/projects/the-ref/health?services=auth'

  it('is tried before a plan or an apply that reaches the supabase unit', async () => {
    for (const args of [
      ['plan', 'dev'],
      ['plan', 'dev', 'supabase'],
      ['apply', 'dev', '--no-plan'],
    ]) {
      const fake = tools()
      await call(args, { tools: fake, files: files(), answers: ['y'] })
      assert.deepEqual(
        fake.requests.map(({ url, headers }) => [url, headers.Authorization]),
        [[HEALTH, 'Bearer the-supabase-token']],
        args.join(' '),
      )
      assert.ok(lines(fake.calls, 'terragrunt').length > 0, args.join(' '))
    }
    const other = tools()
    await call(['plan', 'dev', 'files'], { tools: other, files: files() })
    assert.deepEqual(other.requests, [])
  })

  it('stops before any plan when Supabase refuses the token or it holds no value', async () => {
    const refused = tools({ http: { 'https://api.supabase.com': 401 } })
    await assert.rejects(
      call(['apply', 'dev'], { tools: refused, files: files(), answers: ['y'] }),
      /the Supabase access token in supabase-access-token has lapsed or was revoked: make a new one \(infra\/SUPABASE\.md, The access token\) and store it with pnpm deploy:secret:set dev supabase-access-token/,
    )
    assert.deepEqual(lines(refused.calls, 'terragrunt'), [])

    const empty = tools({ status: { 'scw secret version access': 1 } })
    await assert.rejects(
      call(['plan', 'dev'], { tools: empty, files: files() }),
      /supabase-access-token holds no value: pnpm deploy:secret:set dev supabase-access-token/,
    )
    const unreachable = tools({ http: { 'https://api.supabase.com': 'unreachable' } })
    await assert.rejects(
      call(['plan', 'dev'], { tools: unreachable, files: files() }),
      /Supabase could not be reached to try the access token/,
    )
  })

  it('lets a token through that Supabase knows, whatever else it answers', async () => {
    const forbidden = tools({ http: { 'https://api.supabase.com': 403 } })
    await call(['plan', 'dev'], { tools: forbidden, files: files() })
    assert.ok(lines(forbidden.calls, 'terragrunt').length > 0)
  })
})

// infra/modules/cockpit: Grafana's provider signs in to Cockpit's Grafana with the operator's key
describe("the operator's key for Grafana", () => {
  const files = () => ({
    [SETTINGS]: ENV_YAML,
    [STACK]: `${STACK_HCL}\nunit "cockpit" {\n  path = "cockpit"\n}\n`,
  })
  const keys = (calls) =>
    calls
      .filter(({ file }) => file === 'terragrunt')
      .map(({ env }) => env.TF_VAR_operator_secret_key)

  it('reaches every run of a plan or an apply that reaches the cockpit unit', async () => {
    for (const args of [
      ['plan', 'dev'],
      ['plan', 'dev', 'cockpit'],
      ['apply', 'dev', '--no-plan'],
    ]) {
      const { tools } = await call(args, { files: files(), answers: ['y'] })
      const handed = keys(tools.calls)
      assert.ok(handed.length > 0, args.join(' '))
      assert.ok(
        handed.every((key) => key === 'operator-secret'),
        args.join(' '),
      )
    }
  })

  it('reaches no run of another unit, nor of a stack without Cockpit', async () => {
    const other = await call(['plan', 'dev', 'files'], { files: files() })
    assert.ok(keys(other.tools.calls).every((key) => key === undefined))
    const without = await call(['plan', 'dev'])
    assert.ok(keys(without.tools.calls).every((key) => key === undefined))
  })
})

describe('apply', () => {
  it('plans one unit, asks once, then applies exactly that plan', async () => {
    const { tools, asked, removed } = await call(['apply', 'dev', 'files'], { answers: ['y'] })
    assert.deepEqual(lines(tools.calls, 'terragrunt'), [
      `stack run --working-dir ${LIVE} --filter files --out-dir ${PLANS} -- plan`,
      `stack run --working-dir ${LIVE} --filter files --out-dir ${PLANS} -- apply`,
    ])
    const [, apply] = tools.calls.filter(({ file }) => file === 'terragrunt')
    assert.equal(apply.env.TG_NO_AUTO_APPROVE, 'true')
    assert.equal(apply.env.DEPLOY_EXACT_PLAN, undefined)
    assert.deepEqual(asked, [
      { question: 'Apply the plans above to dev (files)? [y/N] ', hidden: false },
    ])
    assert.deepEqual(removed, [PLANS, PLANS])
  })

  it('plans every unit, asks once and applies those plans when every unit plans', async () => {
    const { tools, asked } = await call(['apply', 'dev'], { answers: ['y'] })
    assert.deepEqual(lines(tools.calls, 'terragrunt'), [
      `stack run --working-dir ${LIVE} --filter !shared --queue-ignore-errors --out-dir ${PLANS} -- plan`,
      `stack run --working-dir ${LIVE} --filter !shared --out-dir ${PLANS} -- apply`,
    ])
    assert.deepEqual(asked, [{ question: 'Apply the plans above to dev? [y/N] ', hidden: false }])
  })

  it('applies the units that planned, then plans and applies those that waited for them', async () => {
    const tools = fakeTools({
      rounds: [['secrets', 'cache', 'mail', 'files', 'supabase'], ['deployment'], ['github']],
    })
    const { asked, out } = await call(['apply', 'dev'], { tools, answers: ['y', 'y', 'y'] })
    const exact = `--queue-ignore-errors --out-dir ${PLANS} -- plan`
    assert.deepEqual(lines(tools.calls, 'terragrunt'), [
      `stack run --working-dir ${LIVE} --filter !shared ${exact}`,
      `stack run --working-dir ${LIVE} --filter secrets --filter cache --filter mail --filter files --filter supabase --out-dir ${PLANS} -- apply`,
      `stack run --working-dir ${LIVE} --filter deployment --filter github ${exact}`,
      `stack run --working-dir ${LIVE} --filter deployment --out-dir ${PLANS} -- apply`,
      `stack run --working-dir ${LIVE} --filter github ${exact}`,
      `stack run --working-dir ${LIVE} --filter github --out-dir ${PLANS} -- apply`,
    ])
    assert.deepEqual(
      asked.map(({ question }) => question),
      [
        'Apply the plans above to dev (secrets, cache, mail, files, supabase)? [y/N] ',
        'Apply the plans above to dev (deployment)? [y/N] ',
        'Apply the plans above to dev (github)? [y/N] ',
      ],
    )
    assert.match(out, /Planned once those are applied: deployment, github/)
    assert.match(out, /Planned once those are applied: github/)
  })

  it('stops when a round plans no unit, and applies nothing more without a yes', async () => {
    const stuck = fakeTools({ rounds: [['secrets'], []] })
    await assert.rejects(
      call(['apply', 'dev'], { tools: stuck, answers: ['y'] }),
      /No unit planned: see the errors above\. A unit that reads shared plans once an administrator applied it: pnpm deploy:apply dev shared/,
    )
    assert.equal(
      lines(stuck.calls, 'terragrunt').filter((line) => line.endsWith('apply')).length,
      1,
    )

    const declined = fakeTools({ rounds: [['secrets'], ['deployment']] })
    await assert.rejects(
      call(['apply', 'dev'], { tools: declined, answers: ['y', 'n'] }),
      /Nothing applied/,
    )
    assert.equal(
      lines(declined.calls, 'terragrunt').filter((line) => line.endsWith('apply')).length,
      1,
    )
  })

  it('applies nothing without a yes', async () => {
    for (const answer of ['', 'n', 'no', 'Y es']) {
      const tools = fakeTools()
      await assert.rejects(call(['apply', 'dev'], { tools, answers: [answer] }), /Nothing applied/)
      assert.deepEqual(
        lines(tools.calls, 'terragrunt').filter((line) => line.endsWith('apply')),
        [],
        answer,
      )
    }
  })

  it('applies the kept plans with --saved, and only when there are some', async () => {
    const files = { [SETTINGS]: ENV_YAML, [PLANS]: '' }
    const { tools, asked } = await call(['apply', 'dev', '--saved'], { files, answers: ['yes'] })
    assert.deepEqual(lines(tools.calls, 'terragrunt'), [
      `stack run --working-dir ${LIVE} --filter !shared --out-dir ${PLANS} -- apply`,
    ])
    assert.equal(asked[0].question, 'Apply the plans above to dev? [y/N] ')

    await assert.rejects(
      call(['apply', 'dev', 'files', '--saved']),
      /No plans are kept: pnpm deploy:plan dev files --save first/,
    )
    await assert.rejects(call(['apply', 'dev', '--saved']), /pnpm deploy:plan dev --save first/)
  })

  it('applies unit by unit with --no-plan, after one answer', async () => {
    const { tools, asked } = await call(['apply', 'dev', '--no-plan'], {
      answers: ['Y'],
    })
    const [apply] = tools.calls.filter(({ file }) => file === 'terragrunt')
    assert.equal(apply.args.join(' '), `stack run --working-dir ${LIVE} --filter !shared -- apply`)
    assert.equal(apply.env.TG_NON_INTERACTIVE, 'true')
    assert.equal(asked[0].question, 'Apply dev with no plan shown first? [y/N] ')
  })

  // Nothing reads another ref since Dev's release is CI's alone
  // (docs/adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md)
  it('takes no --ref', async () => {
    await assert.rejects(call(['apply', 'dev', '--ref', 'v1']), /Unknown option '--ref'/)
    await assert.rejects(call(['plan', 'dev', '--ref', 'v1']), /Unknown option '--ref'/)
  })

  it('takes --saved or --no-plan, not both', async () => {
    await assert.rejects(call(['apply', 'dev', '--saved', '--no-plan']), /usage: pnpm deploy:apply/)
  })
})

describe('destroy and output', () => {
  it('destroys one unit, one at a time and asking for it', async () => {
    const { tools } = await call(['destroy', 'dev', 'cache'])
    const [destroy] = tools.calls.filter(({ file }) => file === 'terragrunt')
    assert.equal(
      destroy.args.join(' '),
      `stack run --working-dir ${LIVE} --filter cache -- destroy`,
    )
    assert.equal(destroy.env.TG_NO_AUTO_APPROVE, 'true')
    assert.equal(destroy.env.TG_PARALLELISM, '1')
    await assert.rejects(
      call(['destroy', 'dev']),
      /usage: pnpm deploy:destroy <environment> <unit>/,
    )
  })

  it('imports an object that exists into one unit, under its address', async () => {
    const address = 'coolify_environment_variable.this["OPOS_SEED"]'
    const { tools } = await call(['import', 'dev', 'deployment', address, 'application:app:env'])
    // Terragrunt refuses an import across a stack: the stack is generated, then the import runs in
    // the one unit's directory
    const [generated, imported] = tools.calls.filter(({ file }) => file === 'terragrunt')
    assert.deepEqual(generated.args, ['stack', 'generate', '--working-dir', LIVE])
    assert.deepEqual(imported.args, [
      'run',
      '--working-dir',
      `${LIVE}/.terragrunt-stack/deployment`,
      '--',
      'import',
      address,
      'application:app:env',
    ])
    assert.equal(imported.env.TG_NO_DEPENDENCY_FETCH_OUTPUT_FROM_STATE, 'true')
    await assert.rejects(
      call(['import', 'dev', 'deployment', address]),
      /usage: pnpm deploy:import <environment> <unit> <address> <id>/,
    )
    await assert.rejects(
      call(['import', 'dev', 'nowhere', address, 'application:app:env']),
      /dev has no unit nowhere/,
    )
  })

  it("prints every unit's outputs, or one's", async () => {
    assert.deepEqual(lines((await call(['output', 'dev'])).tools.calls, 'terragrunt'), [
      `stack output --working-dir ${LIVE}`,
    ])
    assert.deepEqual(lines((await call(['output', 'dev', 'files'])).tools.calls, 'terragrunt'), [
      `stack output --working-dir ${LIVE} files`,
    ])
    await assert.rejects(call(['output']), /usage: pnpm deploy:output <environment> \[unit\]/)
  })
})

describe('a k3s cluster', () => {
  const K3S = [
    'cluster:',
    '  name: opos-dev',
    '  kind: k3s',
    '  ssh_host: proxmox.example.org',
    '  ssh_port: 2221',
    '  api_address: 10.10.10.2:6443',
    '  tunnel_port: 16443',
    '  kubeconfig_secret: cluster-kubeconfig',
    '',
  ].join('\n')
  const KUBECONFIG_PATH = `${LIVE}/.kubeconfig.yaml`
  const ENTERED = 'apiVersion: v1\nclusters:\n- cluster:\n    server: https://127.0.0.1:6443\n'
  // Each unit from the catalog unit of its name; cache's reaches the cluster, mail's has no file
  const SOURCED = UNITS.map(
    (unit) => `unit "${unit}" {\n  source = "../../units/${unit}"\n  path   = "${unit}"\n}\n`,
  ).join('\n')
  const catalog = (unit, text) => ({ [`${ROOT}/infra/units/${unit}/terragrunt.hcl`]: text })
  const environment = (stack = SOURCED) => ({
    [SETTINGS]: `${ENV_YAML}\n${K3S}`,
    [STACK]: stack,
    ...Object.assign(
      {},
      ...UNITS.filter((unit) => unit !== 'mail').map((unit) =>
        catalog(unit, 'include "root" {\n  path = find_in_parent_folders("root.hcl")\n}\n'),
      ),
    ),
    ...catalog(
      'cache',
      'include "root" {\n  path = find_in_parent_folders("root.hcl")\n}\n\ninclude "cluster" {\n  path = find_in_parent_folders("cluster.hcl")\n}\n',
    ),
  })
  /** The tools in the order they ran, the tunnel's opening and closing among them. */
  const order = (calls) =>
    calls.map(({ file, args }) => (file === 'tunnel' ? `tunnel ${args[0]}` : file))
  const runs = (args, state = {}, files = environment()) => {
    const tools = fakeTools({ k3sKubeconfig: ENTERED, ...state })
    return { tools, result: call(args, { tools, files }) }
  }

  it("plans through the SSH tunnel with the kubeconfig at the tunnel's end, then closes both", async () => {
    const tools = fakeTools({ k3sKubeconfig: ENTERED })
    // The kubeconfig each run of terragrunt finds beside env.yaml
    const found = []
    const { run } = tools
    tools.run = (file, args, options) => {
      if (file === 'terragrunt') found.push(tools.world.files[KUBECONFIG_PATH])
      return run(file, args, options)
    }
    const { files, modes, removed } = await call(['plan', 'dev'], { tools, files: environment() })
    // The entered kubeconfig, its server the tunnel's end on this machine
    assert.ok(found.length > 0)
    for (const kubeconfig of found) {
      assert.deepEqual(
        parse(kubeconfig),
        parse(ENTERED.replace('127.0.0.1:6443', '127.0.0.1:16443')),
      )
    }
    const ran = order(tools.calls).filter((tool) => tool !== 'scw')
    assert.equal(ran[0], 'tunnel open')
    assert.equal(ran.at(-1), 'tunnel close')
    assert.deepEqual(new Set(ran.slice(1, -1)), new Set(['terragrunt']))
    const opened = tools.calls.find(({ file }) => file === 'tunnel')
    assert.deepEqual(opened.args, ['open', 'proxmox.example.org', '10.10.10.2:6443'])
    assert.equal(opened.env.SCW_PROFILE, 'opos-land-dev')
    assert.equal(modes[KUBECONFIG_PATH], 0o600)
    assert.ok(removed.includes(KUBECONFIG_PATH))
    assert.equal(files[KUBECONFIG_PATH], undefined)
  })

  it('applies and destroys a unit that reaches the cluster through the tunnel', async () => {
    for (const [args, answers] of [
      [['apply', 'dev', 'cache'], ['y']],
      [['destroy', 'dev', 'cache'], []],
    ]) {
      const tools = fakeTools({ k3sKubeconfig: ENTERED })
      const found = []
      const { run } = tools
      tools.run = (file, cli, options) => {
        if (file === 'terragrunt') found.push(tools.world.files[KUBECONFIG_PATH])
        return run(file, cli, options)
      }
      const { removed } = await call(args, { tools, files: environment(), answers })
      assert.ok(
        found.length > 0 && found.every((kubeconfig) => kubeconfig?.includes('127.0.0.1:16443')),
        args.join(' '),
      )
      const ran = order(tools.calls).filter((tool) => tool !== 'scw')
      assert.equal(ran[0], 'tunnel open', args.join(' '))
      assert.equal(ran.at(-1), 'tunnel close', args.join(' '))
      assert.ok(removed.includes(KUBECONFIG_PATH), args.join(' '))
    }
  })

  it('opens no tunnel for a unit that does not reach the cluster', async () => {
    for (const unit of ['files', 'mail', 'nowhere']) {
      const { tools, result } = runs(['plan', 'dev', unit])
      await result
      assert.ok(!order(tools.calls).includes('tunnel open'), unit)
      assert.ok(!lines(tools.calls, 'scw').some((line) => line.includes('cluster-kubeconfig')))
    }
    // Nor for a stack whose units name no catalog unit
    const { tools, result } = runs(['plan', 'dev'], {}, environment(STACK_HCL))
    await result
    assert.ok(!order(tools.calls).includes('tunnel open'))
    // Nor for every unit but shared, which a plan of the whole stack leaves out
    const onlyShared = {
      ...environment(),
      ...catalog('cache', 'include "root" {\n  path = find_in_parent_folders("root.hcl")\n}\n'),
      ...catalog(
        'shared',
        'include "cluster" {\n  path = find_in_parent_folders("cluster.hcl")\n}\n',
      ),
    }
    const whole = runs(['plan', 'dev'], {}, onlyShared)
    await whole.result
    assert.ok(!order(whole.tools.calls).includes('tunnel open'))
  })

  it('runs no unit when the tunnel does not open, and removes the kubeconfig', async () => {
    const { tools, result } = runs(['plan', 'dev'], { tunnelFails: true })
    await assert.rejects(result, /ssh exited with 255/)
    assert.deepEqual(lines(tools.calls, 'terragrunt'), [])
    assert.equal(tools.calls.at(-1).file, 'tunnel')
    assert.equal(tools.world.files[KUBECONFIG_PATH], undefined)
  })

  it('closes the tunnel and removes the kubeconfig when a unit fails', async () => {
    const { tools, result } = runs(['plan', 'dev', 'cache'], {
      status: { 'terragrunt stack run': 1 },
    })
    await assert.rejects(result)
    assert.equal(order(tools.calls).at(-1), 'tunnel close')
    assert.equal(tools.world.files[KUBECONFIG_PATH], undefined)
  })

  it('stops before the tunnel when the secret holds no kubeconfig', async () => {
    const { tools, result } = runs(['plan', 'dev'], { k3sKubeconfig: undefined })
    await assert.rejects(result, /cluster-kubeconfig holds no value/)
    assert.ok(!order(tools.calls).includes('tunnel open'))
  })

  it('opens no tunnel to a Kapsule cluster', async () => {
    const files = environment()
    files[SETTINGS] = `${ENV_YAML}\ncluster:\n  name: opos-dev\n  kind: kapsule\n  region: nl-ams\n`
    const tools = fakeTools()
    await call(['plan', 'dev'], { tools, files })
    assert.ok(!order(tools.calls).includes('tunnel open'))
    assert.ok(!lines(tools.calls, 'scw').some((line) => line.startsWith('k8s')))
  })
})

describe('admin:grant and admin:revoke', () => {
  const WITH_CLUSTER = `${ENV_YAML}\ncluster:\n  name: opos-dev\n  kind: kapsule\n  region: nl-ams\n`
  const KUBECONFIG_PATH = `${LIVE}/.kubeconfig.yaml`
  const admin = (args, state, files = { [SETTINGS]: WITH_CLUSTER }) => {
    const tools = fakeTools(state)
    return { tools, result: call(args, { tools, files }) }
  }
  const kubectlLines = (calls) =>
    calls
      .filter((entry) => entry.file === 'kubectl')
      .map(({ args }) => {
        assert.deepEqual(args.slice(0, 4), ['--kubeconfig', KUBECONFIG_PATH, '--namespace', 'opos'])
        return args.slice(4).join(' ')
      })

  it("runs the grant in a Job of the released database steps' pod, prints its log and deletes it", async () => {
    const { tools, result } = admin(['admin:grant', 'dev', 'Ada@Example.com'])
    const { out, files, modes, slept } = await result
    assert.deepEqual(lines(tools.calls, 'scw'), [
      'config get access-key',
      `k8s cluster list region=nl-ams name=opos-dev project-id=${PROJECT_ID} -o json`,
      `k8s kubeconfig get ${CLUSTER_ID} region=nl-ams`,
    ])
    assert.equal(files[KUBECONFIG_PATH], KUBECONFIG)
    assert.equal(modes[KUBECONFIG_PATH], 0o600)
    const condition =
      'get job.batch/admin-grant-x7k2p --output jsonpath={.status.conditions[?(@.status=="True")].type}'
    assert.deepEqual(kubectlLines(tools.calls), [
      'get job database-steps --output json',
      'create --filename - --output name',
      condition,
      condition,
      'logs job.batch/admin-grant-x7k2p',
      'delete job.batch/admin-grant-x7k2p --wait=false',
    ])
    assert.deepEqual(slept, [2000])
    for (const entry of tools.calls.filter(({ file }) => file === 'kubectl'))
      assert.equal(entry.env.SCW_PROFILE, 'opos-land-dev')

    // The pod of the release's steps, with their image, secrets and security, running the grant
    const job = tools.world.created
    const steps = DATABASE_STEPS.spec.template.spec
    assert.deepEqual(job.metadata, {
      generateName: 'admin-grant-',
      labels: { 'app.kubernetes.io/name': 'admin-role' },
    })
    assert.equal(job.spec.backoffLimit, 0)
    assert.equal(job.spec.activeDeadlineSeconds, 300)
    assert.equal(job.spec.ttlSecondsAfterFinished, 600)
    assert.equal(job.spec.selector, undefined)
    assert.deepEqual(job.spec.template.metadata, {
      labels: { 'app.kubernetes.io/name': 'admin-role' },
    })
    assert.deepEqual(job.spec.template.spec, {
      ...steps,
      containers: [
        {
          ...steps.containers[0],
          name: 'admin-role',
          args: ['pnpm', 'run', 'db:admin:grant', '--email', 'Ada@Example.com'],
        },
      ],
    })
    assert.match(out, /Granted the admin role to account a1b2\./)
  })

  it('runs the revocation the same way', async () => {
    const { tools, result } = admin(['admin:revoke', 'dev', 'ada@example.com'])
    await result
    assert.equal(tools.world.created.metadata.generateName, 'admin-revoke-')
    assert.deepEqual(tools.world.created.spec.template.spec.containers[0].args, [
      'pnpm',
      'run',
      'db:admin:revoke',
      '--email',
      'ada@example.com',
    ])
  })

  it('stops with the log of a Job that failed, and deletes it', async () => {
    const logs = 'mfa.not-enabled: The account ada@example.com has two-factor authentication off\n'
    const { tools, result } = admin(['admin:grant', 'dev', 'ada@example.com'], {
      conditions: ['FailureTarget Failed'],
      logs,
    })
    await assert.rejects(result, /admin-grant-x7k2p failed: its log is above/)
    assert.deepEqual(kubectlLines(tools.calls).slice(-2), [
      'logs job.batch/admin-grant-x7k2p',
      'delete job.batch/admin-grant-x7k2p --wait=false',
    ])
  })

  it('stops when the Job does not end in time, and deletes it', async () => {
    const { tools, result } = admin(['admin:grant', 'dev', 'ada@example.com'], {
      conditions: [],
    })
    await assert.rejects(result, /admin-grant-x7k2p did not end within 330 s/)
    assert.equal(
      kubectlLines(tools.calls).at(-1),
      'delete job.batch/admin-grant-x7k2p --wait=false',
    )
  })

  it('stops before making a Job when no release has run the database steps', async () => {
    const { tools, result } = admin(['admin:grant', 'dev', 'ada@example.com'], {
      databaseSteps: null,
    })
    await assert.rejects(result, /no Job database-steps in the namespace opos/)
    assert.equal(tools.world.created, undefined)
  })

  it('stops when the environment has no cluster of that name yet', async () => {
    const { result } = admin(['admin:grant', 'dev', 'ada@example.com'], { clusters: [] })
    await assert.rejects(
      result,
      /no cluster opos-dev in nl-ams: apply the cluster unit of dev first/,
    )
  })

  it('stops for an environment without a cluster, and runs nothing', async () => {
    const { tools, result } = admin(
      ['admin:grant', 'dev', 'ada@example.com'],
      {},
      {
        [SETTINGS]: ENV_YAML,
      },
    )
    await assert.rejects(result, /^Error: infra\/live\/dev\/env\.yaml names no cluster$/)
    assert.deepEqual(tools.calls, [])
  })

  it('runs in a k3s cluster through its SSH tunnel, and removes the kubeconfig, which holds its key', async () => {
    const k3s = [
      'cluster:',
      '  name: opos-dev',
      '  kind: k3s',
      '  ssh_host: proxmox.example.org',
      '  ssh_port: 2221',
      '  api_address: 10.10.10.2:6443',
      '  tunnel_port: 16443',
      '  kubeconfig_secret: cluster-kubeconfig',
      '',
    ].join('\n')
    const kubeconfig = 'apiVersion: v1\nclusters:\n- cluster:\n    server: https://127.0.0.1:6443\n'
    const { tools, result } = admin(
      ['admin:grant', 'dev', 'ada@example.com'],
      { k3sKubeconfig: kubeconfig },
      { [SETTINGS]: `${ENV_YAML}\n${k3s}` },
    )
    const { files, modes, removed } = await result
    const order = tools.calls.map(({ file, args }) => `${file} ${args.slice(0, 2).join(' ')}`)
    const opened = order.indexOf('tunnel open proxmox.example.org')
    assert.ok(opened > order.indexOf('scw secret version'))
    assert.ok(opened < order.findIndex((line) => line.startsWith('kubectl')))
    assert.equal(order.at(-1), 'tunnel close')
    assert.equal(tools.calls[opened].env.SCW_PROFILE, 'opos-land-dev')
    assert.equal(modes[KUBECONFIG_PATH], 0o600)
    assert.deepEqual(removed, [KUBECONFIG_PATH])
    assert.equal(files[KUBECONFIG_PATH], undefined)
    assert.ok(!lines(tools.calls, 'scw').some((line) => line.startsWith('k8s')))
  })

  it('closes the tunnel and removes the kubeconfig when the grant fails', async () => {
    const k3s = `cluster:\n  name: opos-dev\n  kind: k3s\n  ssh_host: h\n  ssh_port: 22\n  api_address: a:6443\n  tunnel_port: 16443\n  kubeconfig_secret: cluster-kubeconfig\n`
    const { tools, result } = admin(
      ['admin:grant', 'dev', 'ada@example.com'],
      {
        k3sKubeconfig: 'clusters:\n- cluster:\n    server: https://127.0.0.1:6443\n',
        databaseSteps: null,
      },
      { [SETTINGS]: `${ENV_YAML}\n${k3s}` },
    )
    await assert.rejects(result, /no Job database-steps/)
    assert.equal(tools.calls.at(-1).args[0], 'close')
    assert.equal(tools.world.files[KUBECONFIG_PATH], undefined)
  })

  it('stops when scw or kubectl fails, with its status', async () => {
    for (const [prefix, message] of [
      ['scw k8s kubeconfig get', /scw k8s kubeconfig get \S+ region=nl-ams failed/],
      [`kubectl --kubeconfig ${KUBECONFIG_PATH} --namespace opos create`, /kubectl create failed/],
    ]) {
      const { tools, result } = admin(['admin:grant', 'dev', 'ada@example.com'], {
        status: { [prefix]: 4 },
      })
      await assert.rejects(result, (error) => message.test(error.message) && error.exitCode === 4)
      assert.ok(!kubectlLines(tools.calls).some((line) => line.startsWith('delete')))
      // A cluster out of reach stops before its kubeconfig is written or kubectl runs
      if (prefix.startsWith('scw')) {
        assert.equal(tools.world.files[KUBECONFIG_PATH], undefined)
        assert.deepEqual(kubectlLines(tools.calls), [])
      }
    }
  })

  it('names a setting of the cluster that is still empty, and runs nothing', async () => {
    const files = { [SETTINGS]: `${ENV_YAML}\ncluster:\n  name: opos-dev\n  kind: kapsule\n` }
    const { tools, result } = admin(['admin:grant', 'dev', 'ada@example.com'], {}, files)
    await assert.rejects(result, /infra\/live\/dev\/env\.yaml leaves cluster\.region empty/)
    assert.deepEqual(tools.calls, [])
  })

  it('asks for an environment and one email address', async () => {
    for (const args of [
      ['admin:grant', 'dev'],
      ['admin:grant', 'dev', 'a@example.com', 'b@example.com'],
      ['admin:revoke', 'dev', 'not-an-address'],
    ]) {
      const { tools, result } = admin(args)
      await assert.rejects(result, /usage: pnpm deploy:admin:(grant|revoke) <environment> <email>/)
      assert.deepEqual(tools.calls, [])
    }
  })
})

describe('secret:check', () => {
  const WITH_CLUSTER = `${ENV_YAML}\ncluster:\n  name: opos-dev\n  kind: kapsule\n  region: nl-ams\n`
  const KUBECONFIG_PATH = `${LIVE}/.kubeconfig.yaml`
  const check = (state, files = { [SETTINGS]: WITH_CLUSTER, [STACK]: STACK_HCL }, args) => {
    const tools = fakeTools(state)
    return { tools, result: call(args ?? ['secret:check', 'dev'], { tools, files }) }
  }
  const kubectlLines = (calls) =>
    calls
      .filter((entry) => entry.file === 'kubectl')
      .map(({ args }) => {
        assert.deepEqual(args.slice(0, 2), ['--kubeconfig', KUBECONFIG_PATH])
        return `${args[3]}: ${args.slice(4).join(' ')}`
      })
  /** The calls that read or change OPOS's ExternalSecrets, the probe and its secret, in order. */
  const steps = (calls) =>
    calls
      .filter(
        ({ file, args }) =>
          file === 'kubectl' || (file === 'scw' && args.slice(0, 2).join(' ') === 'secret secret'),
      )
      .map(({ file, args }) =>
        file === 'kubectl' ? `${args[3]}: ${args.slice(4).join(' ')}` : `scw ${args.join(' ')}`,
      )
  const PROBE_DELETED =
    'opos: delete externalsecret eso-scope-probe --ignore-not-found --wait=false'
  const SECRET_DELETED = 'scw secret secret delete secret-id=probe-id region=fr-par'

  it('waits for every ExternalSecret to sync after the request, then has Scaleway refuse a probe off the list, and deletes it', async () => {
    const { tools, result } = check()
    const { out, slept } = await result
    assert.deepEqual(steps(tools.calls), [
      'opos: get externalsecret --output json',
      `opos: annotate externalsecret --all force-sync=${NOW / 1000} --overwrite`,
      'opos: get externalsecret --output json',
      `scw secret secret list name=eso-scope-probe project-id=${PROJECT_ID} region=fr-par -o json`,
      'opos: delete externalsecret eso-scope-probe --ignore-not-found',
      `scw secret secret create name=eso-scope-probe path=/ project-id=${PROJECT_ID} region=fr-par -o json`,
      'opos: apply --filename -',
      'opos: get externalsecret eso-scope-probe --output json',
      'external-secrets: logs --selector app.kubernetes.io/name=external-secrets --tail=-1 --since-time=2026-11-20T12:00:00.000Z',
      // The ExternalSecret before its secret, so that External Secrets stops asking for it
      PROBE_DELETED,
      SECRET_DELETED,
    ])
    // The refresh time counts whole seconds: a second passes before the request
    assert.deepEqual(slept, [1000])
    assert.deepEqual(tools.world.secrets, [])
    // A throwaway value, in a version of the probe alone
    assert.deepEqual(
      tools.requests.map(({ method, url, body }) => [method, url, body.data]),
      [
        [
          'POST',
          'https://api.scaleway.com/secret-manager/v1beta1/regions/fr-par/secrets/probe-id/versions',
          Buffer.from('probe').toString('base64'),
        ],
      ],
    )
    assert.deepEqual(tools.world.applied, {
      apiVersion: 'external-secrets.io/v1',
      kind: 'ExternalSecret',
      metadata: { name: 'eso-scope-probe' },
      spec: {
        refreshInterval: '0s',
        secretStoreRef: { kind: 'ClusterSecretStore', name: 'scaleway' },
        target: { name: 'eso-scope-probe' },
        data: [
          {
            secretKey: 'value',
            remoteRef: { key: 'name:eso-scope-probe', version: 'latest_enabled' },
          },
        ],
      },
    })
    for (const entry of tools.calls.filter(({ file }) => file === 'kubectl'))
      assert.equal(entry.env.SCW_PROFILE, 'opos-land-dev')
    assert.match(out, /External Secrets synced the 2 ExternalSecrets of opos after the request/)
    assert.match(out, /Scaleway refused External Secrets eso-scope-probe, a value no workload uses/)
  })

  it('reads the ExternalSecrets again every 5 s until each synced', async () => {
    const { result } = check({ syncAfter: 2 })
    const { slept } = await result
    assert.deepEqual(slept, [1000, 5000, 5000])
  })

  it('names the ExternalSecrets that did not sync within 120 s, and makes no probe', async () => {
    const { tools, result } = check({
      externalSecrets: [
        { name: 'api', refreshTime: '2026-11-20T11:00:00Z' },
        // Never synced: no status yet
        { name: 'database-steps' },
      ],
      stale: ['database-steps'],
    })
    await assert.rejects(
      result,
      /External Secrets did not sync database-steps within 120 s of the request: kubectl -n opos describe externalsecret database-steps/,
    )
    assert.deepEqual(tools.calls.filter(({ file }) => file === 'kubectl').length, 2 + 25)
    assert.ok(!lines(tools.calls, 'scw').some((line) => line.startsWith('secret secret create')))
  })

  it('takes a refresh in the second of the request for one before it', async () => {
    const tools = fakeTools({
      externalSecrets: [{ name: 'api', refreshTime: '2026-11-20T12:00:00Z' }],
      stale: ['api'],
    })
    const result = call(['secret:check', 'dev'], {
      tools,
      files: { [SETTINGS]: WITH_CLUSTER, [STACK]: STACK_HCL },
    })
    await assert.rejects(result, /External Secrets did not sync api within 120 s/)
  })

  it('counts neither a probe ExternalSecret a stopped run left behind, which never syncs, nor waits for it', async () => {
    const { result } = check({
      externalSecrets: [
        { name: 'api', refreshTime: '2026-11-20T11:00:00Z' },
        { name: 'database-steps', refreshTime: '2026-11-20T11:00:00Z' },
        { name: 'eso-scope-probe' },
      ],
    })
    const { out } = await result
    assert.match(out, /synced the 2 ExternalSecrets of opos/)
  })

  it("reads External Secrets' log again every 2 s until it names the refusal", async () => {
    const { result } = check({ refusedAfter: 2 })
    const { slept } = await result
    assert.deepEqual(slept, [1000, 2000, 2000])
  })

  it('stops when External Secrets read the probe, and deletes it', async () => {
    const { tools, result } = check({ probe: 'read' })
    await assert.rejects(
      result,
      /External Secrets read eso-scope-probe, which no workload uses: the rule of the shared unit lets the cluster read more than the workloads' values/,
    )
    assert.deepEqual(steps(tools.calls).slice(-2), [PROBE_DELETED, SECRET_DELETED])
  })

  it('stops when the store found no probe, which proves nothing, and deletes it', async () => {
    const { tools, result } = check({ probe: 'missing' })
    await assert.rejects(
      result,
      new RegExp(
        `External Secrets found no eso-scope-probe: its store reads another project or region than ${PROJECT_ID} in fr-par`,
      ),
    )
    assert.deepEqual(steps(tools.calls).slice(-2), [PROBE_DELETED, SECRET_DELETED])
  })

  it('stops when Scaleway does not refuse the probe within 60 s, and deletes it', async () => {
    const { tools, result } = check({ probe: 'silent' })
    await assert.rejects(
      result,
      /Scaleway did not refuse eso-scope-probe within 60 s: kubectl -n opos describe externalsecret eso-scope-probe, and the log of External Secrets in external-secrets/,
    )
    assert.deepEqual(steps(tools.calls).slice(-2), [PROBE_DELETED, SECRET_DELETED])
    // A read every 2 s for 60 s, and one at the start
    const reads = steps(tools.calls).filter((line) =>
      line.includes('get externalsecret eso-scope-probe'),
    )
    assert.equal(reads.length, 31)
  })

  it('takes no refusal of another ExternalSecret for the refusal of the probe', async () => {
    const { result } = check({ probe: 'silent', otherRefused: true })
    await assert.rejects(result, /Scaleway did not refuse eso-scope-probe within 60 s/)
  })

  it('stops when kubectl or Secret Manager fails, with its status, and deletes the probe it made', async () => {
    const at = (namespace, words) =>
      `kubectl --kubeconfig ${KUBECONFIG_PATH} --namespace ${namespace} ${words}`
    for (const [state, message, exitCode, probed] of [
      [
        { status: { [at('opos', 'get externalsecret --output')]: 4 } },
        /kubectl get externalsecret failed/,
        4,
        false,
      ],
      [{ status: { [at('opos', 'annotate')]: 4 } }, /kubectl annotate failed/, 4, false],
      [
        { status: { [at('opos', 'delete externalsecret eso-scope-probe --ignore-not-found')]: 4 } },
        /kubectl delete failed/,
        4,
        false,
      ],
      [{ status: { [at('opos', 'apply')]: 4 } }, /kubectl apply failed/, 4, true],
      [
        { status: { [at('opos', 'get externalsecret eso-scope-probe')]: 4 } },
        /kubectl get externalsecret eso-scope-probe failed/,
        4,
        true,
      ],
      [
        { status: { [at('external-secrets', 'logs')]: 4 } },
        /kubectl logs of External Secrets in external-secrets failed/,
        4,
        true,
      ],
      [
        { http: { 'https://api.scaleway.com/secret-manager': 500 } },
        /Secret Manager refused the probe's value: 500/,
        1,
        true,
      ],
    ]) {
      const { tools, result } = check(state)
      await assert.rejects(
        result,
        (error) => message.test(error.message) && error.exitCode === exitCode,
      )
      const made = lines(tools.calls, 'scw').some((line) => line.startsWith('secret secret create'))
      assert.equal(made, probed, message.source)
      if (probed) {
        assert.deepEqual(steps(tools.calls).slice(-2), [PROBE_DELETED, SECRET_DELETED])
      }
      assert.deepEqual(tools.world.secrets, [], message.source)
    }
  })

  it('fails a check that passed when the probe cannot be deleted, naming it', async () => {
    const { result } = check({ status: { 'scw secret secret delete': 1 } })
    await assert.rejects(
      result,
      /the probe stays in Secret Manager: scw secret secret delete secret-id=probe-id region=fr-par/,
    )
  })

  it('tells the failure of the check before a probe it cannot delete', async () => {
    const { result } = check({ probe: 'read', status: { 'scw secret secret delete': 1 } })
    const error = await result.catch((caught) => caught)
    assert.match(error.message, /External Secrets read eso-scope-probe/)
  })

  it('deletes a probe a stopped run left behind before making its own, and no other secret', async () => {
    const { tools, result } = check({
      partialNames: true,
      secrets: [
        { id: 'left-id', name: 'eso-scope-probe' },
        { id: 'other-id', name: 'eso-scope-probe-of-another' },
      ],
    })
    await result
    const changes = steps(tools.calls).filter((line) => /create|delete/.test(line))
    assert.deepEqual(changes, [
      'scw secret secret delete secret-id=left-id region=fr-par',
      'opos: delete externalsecret eso-scope-probe --ignore-not-found',
      `scw secret secret create name=eso-scope-probe path=/ project-id=${PROJECT_ID} region=fr-par -o json`,
      PROBE_DELETED,
      SECRET_DELETED,
    ])
    assert.deepEqual(tools.world.secrets, [{ id: 'other-id', name: 'eso-scope-probe-of-another' }])
  })

  it('stops when it cannot delete a probe a stopped run left behind', async () => {
    const { tools, result } = check({
      secrets: [{ id: 'left-id', name: 'eso-scope-probe' }],
      status: { 'scw secret secret delete': 1 },
    })
    await assert.rejects(result, /scw could not delete the probe left-id a run left behind/)
    assert.ok(!lines(tools.calls, 'scw').some((line) => line.startsWith('secret secret create')))
  })

  it('stops when no release made an ExternalSecret yet', async () => {
    const { result } = check({ externalSecrets: [] })
    await assert.rejects(result, /no ExternalSecret in the namespace opos: a release makes them/)
  })

  it('stops when the environment has no cluster of that name yet', async () => {
    const { result } = check({ clusters: [] })
    await assert.rejects(
      result,
      /no cluster opos-dev in nl-ams: apply the cluster unit of dev first/,
    )
  })

  it('stops for an environment without a cluster, and runs nothing', async () => {
    const { tools, result } = check({}, { [SETTINGS]: ENV_YAML })
    await assert.rejects(result, /^Error: infra\/live\/dev\/env\.yaml names no cluster$/)
    assert.deepEqual(tools.calls, [])
  })

  it('asks for an environment alone', async () => {
    for (const args of [['secret:check'], ['secret:check', 'dev', 'extra']]) {
      const { tools, result } = check({}, undefined, args)
      await assert.rejects(result, /usage: pnpm deploy:secret:check <environment>/)
      assert.deepEqual(tools.calls, [])
    }
  })

  it("reads a k3s cluster through its tunnel, and External Secrets' log in the namespace env.yaml names", async () => {
    const k3s = [
      'cluster:',
      '  name: opos-dev',
      '  kind: k3s',
      '  ssh_host: proxmox.example.org',
      '  ssh_port: 2221',
      '  api_address: 10.10.10.2:6443',
      '  tunnel_port: 16443',
      '  kubeconfig_secret: cluster-kubeconfig',
      '  external_secrets_namespace: shared-eso',
      '',
    ].join('\n')
    const { tools, result } = check(
      {
        k3sKubeconfig:
          'apiVersion: v1\nclusters:\n- cluster:\n    server: https://127.0.0.1:6443\n',
      },
      { [SETTINGS]: `${ENV_YAML}\n${k3s}`, [STACK]: STACK_HCL },
    )
    const { removed } = await result
    assert.equal(tools.world.logsRead.namespace, 'shared-eso')
    const order = tools.calls.map(({ file, args }) => `${file} ${args[0]}`)
    assert.ok(order.indexOf('tunnel open') < order.indexOf('kubectl --kubeconfig'))
    assert.equal(order.at(-1), 'tunnel close')
    assert.deepEqual(removed, [KUBECONFIG_PATH])
  })
})

describe('secret:check after an apply of shared', () => {
  const WITH_CLUSTER = `${ENV_YAML}\ncluster:\n  name: opos-dev\n  kind: kapsule\n  region: nl-ams\n`
  const run = (args, state, settings = WITH_CLUSTER) => {
    const tools = fakeTools(state)
    return {
      tools,
      result: call(args, {
        tools,
        files: { [SETTINGS]: settings, [STACK]: STACK_HCL },
        answers: ['y', 'y'],
      }),
    }
  }
  const apply = (state, settings, unit = 'shared') => run(['apply', 'dev', unit], state, settings)
  const checked = (tools) => tools.calls.some(({ file }) => file === 'kubectl')

  it('checks what External Secrets may read once shared is applied', async () => {
    const { tools, result } = apply()
    const { out } = await result
    const order = tools.calls.map(({ file }) => file)
    assert.ok(order.lastIndexOf('terragrunt') < order.indexOf('kubectl'))
    assert.match(out, /Scaleway refused External Secrets eso-scope-probe/)
  })

  it('says what it did not check when the cluster or a release does not exist yet', async () => {
    for (const [state, reason] of [
      [{ clusters: [] }, /no cluster opos-dev in nl-ams: apply the cluster unit of dev first/],
      [{ externalSecrets: [] }, /no ExternalSecret in the namespace opos: a release makes them/],
    ]) {
      const { tools, result } = apply(state)
      const { out } = await result
      assert.match(out, /Not checked what External Secrets may read: /)
      assert.match(out, reason)
      assert.match(out, /Check it once a release runs: pnpm deploy:secret:check dev/)
      assert.ok(!lines(tools.calls, 'scw').some((line) => line.startsWith('secret secret create')))
    }
  })

  it('fails the apply when the check fails', async () => {
    const { result } = apply({ probe: 'read' })
    await assert.rejects(result, /External Secrets read eso-scope-probe/)
  })

  it('checks nothing after another unit, every unit, a plan or an apply that failed, or without a cluster', async () => {
    for (const { tools, result, fails } of [
      apply({}, WITH_CLUSTER, 'files'),
      run(['apply', 'dev'], {}),
      run(['plan', 'dev', 'shared'], {}),
      { ...apply({ status: { 'terragrunt stack run': 3 } }), fails: true },
      apply({}, ENV_YAML),
    ]) {
      if (fails) await assert.rejects(result)
      else await result
      assert.ok(!checked(tools))
    }
  })
})

describe('secret:set', () => {
  const secrets = [{ id: 'token-id', name: 'coolify-api-token' }]

  it("stores the value it reads without echo in the body of a request to Secret Manager's API alone", async () => {
    const tools = fakeTools({ secrets })
    const { asked, out, traced } = await call(['secret:set', 'dev', 'coolify-api-token'], {
      tools,
      answers: ['the-token-value'],
    })
    assert.deepEqual(asked, [{ question: 'The value of coolify-api-token: ', hidden: true }])
    // scw takes a value from a file alone, and Linux opens no socket, Node's input of a child, as one
    assert.deepEqual(tools.requests, [
      {
        url: 'https://api.scaleway.com/secret-manager/v1beta1/regions/fr-par/secrets/token-id/versions',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': 'operator-secret' },
        body: { data: Buffer.from('the-token-value').toString('base64'), disable_previous: true },
      },
    ])
    assert.deepEqual(scwChanges(tools.calls), [])
    const key = tools.calls.find(({ args }) => args.join(' ') === 'config get secret-key')
    assert.equal(key.env.SCW_PROFILE, 'opos-land-dev')
    assert.ok(
      tools.calls.every(
        ({ args, input }) =>
          !args.some((arg) => arg.includes('the-token-value')) && input === undefined,
      ),
    )
    assert.deepEqual(traced, [
      '+ POST secret-manager/v1beta1/regions/fr-par/secrets/token-id/versions disable_previous',
    ])
    assert.match(out, /coolify-api-token has a new value; apply the units that read it/)
  })

  // An address or a URL is checked by eye as it is pasted; a key or a password is never shown
  it('shows the value as it is typed with --echo, and only then', async () => {
    const tools = fakeTools({ secrets })
    const { asked } = await call(['secret:set', 'dev', 'coolify-api-token', '--echo'], {
      tools,
      answers: ['ops@example.com'],
    })
    assert.deepEqual(asked, [{ question: 'The value of coolify-api-token: ', hidden: false }])
    assert.equal(tools.requests[0].body.data, Buffer.from('ops@example.com').toString('base64'))
    assert.match((await call(['secret:set', '--help'])).out, /--echo +shows the value/)
    await assert.rejects(
      call(['secret:set', 'dev', 'coolify-api-token', '--shown'], { tools }),
      /Unknown option '--shown'/,
    )
  })

  it('stops when Secret Manager refuses the version', async () => {
    const tools = fakeTools({ secrets, http: { 'https://api.scaleway.com': 403 } })
    await assert.rejects(
      call(['secret:set', 'dev', 'coolify-api-token'], { tools, answers: ['the-token-value'] }),
      /Secret Manager refused a new version of coolify-api-token \(403\)/,
    )
  })

  it('changes nothing for an empty value or a secret the project lacks', async () => {
    const tools = fakeTools({ secrets })
    await assert.rejects(
      call(['secret:set', 'dev', 'coolify-api-token'], { tools }),
      /nothing entered/,
    )
    await assert.rejects(
      call(['secret:set', 'dev', 'missing'], { tools }),
      /the project has no secret missing: apply the environment's secrets unit first/,
    )
    assert.deepEqual(scwChanges(tools.calls), [])
    await assert.rejects(
      call(['secret:set', 'dev']),
      /usage: pnpm deploy:secret:set <environment> <name>/,
    )
  })
})

describe('secret:get', () => {
  const tools = () =>
    fakeTools({
      secrets: [{ id: 'auth-id', name: 'basic-auth-password' }],
      stored: { 'auth-id': 'the-password' },
    })

  it('prints exactly the value, with a line break on a terminal alone', async () => {
    const { written } = await call(['secret:get', 'dev', 'basic-auth-password'], { tools: tools() })
    assert.equal(written, 'the-password')

    const terminal = []
    const fake = tools()
    await deploy({
      args: ['secret:get', 'dev', 'basic-auth-password'],
      root: ROOT,
      env: { HOME: '/home/op' },
      fs: { exists: () => true, read: () => ENV_YAML },
      run: fake.run,
      write: (text) => terminal.push(text),
      isTTY: true,
    })
    assert.equal(terminal.join(''), 'the-password\n')
    assert.ok(
      lines(fake.calls, 'scw').includes(
        'secret version access secret-id=auth-id revision=latest_enabled region=fr-par -o json',
      ),
    )
  })

  it('stops for a secret the project lacks', async () => {
    await assert.rejects(
      call(['secret:get', 'dev', 'missing'], { tools: tools() }),
      /the project has no secret missing/,
    )
    await assert.rejects(
      call(['secret:get', 'dev']),
      /usage: pnpm deploy:secret:get <environment> <name>/,
    )
  })
})

describe('cache:run', () => {
  const CACHE_YAML = [
    ENV_YAML,
    'cache:',
    '  host_rw: cache.dev.opos.land',
    '  host_ro: cache-ro.dev.opos.land',
    '  token_rw_secret: turbo-token-rw',
    '  token_ro_secret: turbo-token-ro',
    '  signature_key_secret: turbo-signature-key',
    '',
  ].join('\n')
  const files = () => ({ [SETTINGS]: CACHE_YAML, [STACK]: STACK_HCL })
  const tools = (state = {}) =>
    fakeTools({
      secrets: [
        { id: 'rw-id', name: 'turbo-token-rw' },
        { id: 'ro-id', name: 'turbo-token-ro' },
        { id: 'key-id', name: 'turbo-signature-key' },
      ],
      stored: { 'rw-id': 'the-rw-token', 'ro-id': 'the-ro-token', 'key-id': 'the-key' },
      expiresAt: '2026-11-20T20:00:00Z',
      ...state,
    })
  const turbo = (calls) => calls.filter(({ file }) => file === 'pnpm')

  it('runs the tasks through turbo with the writing token and the signature key, on the terminal', async () => {
    const fake = tools()
    const { written, out, traced } = await call(['cache:run', 'dev', 'test', '--filter=@opos/db'], {
      tools: fake,
      files: files(),
    })
    const [run] = turbo(fake.calls)
    assert.deepEqual(run.args, ['turbo', 'run', 'test', '--filter=@opos/db'])
    assert.equal(run.capture, false)
    assert.equal(run.env.TURBO_API, 'https://cache.dev.opos.land')
    assert.equal(run.env.TURBO_TEAM, 'opos')
    assert.equal(run.env.TURBO_TOKEN, 'the-rw-token')
    assert.equal(run.env.TURBO_REMOTE_CACHE_SIGNATURE_KEY, 'the-key')
    assert.equal(run.env.TURBO_CACHE, 'local:rw,remote:rw')
    // The person's own variables reach turbo, the profile and its key do not
    assert.equal(run.env.PATH, '/bin')
    for (const name of Object.keys(run.env)) assert.doesNotMatch(name, /^(SCW|AWS)_/, name)
    // No secret is an argument of any tool, nor printed
    for (const { args } of fake.calls) {
      assert.doesNotMatch(args.join(' '), /the-rw-token|the-ro-token|the-key/)
    }
    assert.doesNotMatch([written, out, ...traced].join('\n'), /the-rw-token|the-ro-token|the-key/)
  })

  it("stops with turbo's status when a task fails", async () => {
    await assert.rejects(
      call(['cache:run', 'dev', 'test'], {
        tools: tools({ status: { 'pnpm turbo run test': 3 } }),
        files: files(),
      }),
      (error) => error.exitCode === 3,
    )
  })

  it('stops for settings without the cache, before reading a secret', async () => {
    for (const line of [
      '  host_rw: cache.dev.opos.land',
      '  token_rw_secret: turbo-token-rw',
      '  signature_key_secret: turbo-signature-key',
    ]) {
      const fake = tools()
      await assert.rejects(
        call(['cache:run', 'dev', 'test'], {
          tools: fake,
          files: { [SETTINGS]: CACHE_YAML.replace(`${line}\n`, '') },
        }),
        /names no cache host_rw, token_rw_secret and signature_key_secret/,
        line,
      )
      assert.deepEqual(lines(fake.calls, 'scw'), [], line)
    }
  })

  it('stops for a secret the project lacks, and runs no task', async () => {
    const fake = tools({ secrets: [{ id: 'rw-id', name: 'turbo-token-rw' }] })
    await assert.rejects(
      call(['cache:run', 'dev', 'test'], { tools: fake, files: files() }),
      /the project has no secret turbo-signature-key/,
    )
    assert.deepEqual(turbo(fake.calls), [])
  })

  // Signed out, a key that has expired, and one Scaleway no longer knows
  const SIGNED_OUT = [{ accessKey: '' }, { expiresAt: '2026-11-20T11:59:00Z' }, { expiresAt: null }]

  it('needs the sign-in of the deploy commands, and a key that has not expired', async () => {
    for (const state of SIGNED_OUT) {
      const fake = tools(state)
      await assert.rejects(
        call(['cache:run', 'dev', 'test'], { tools: fake, files: files() }),
        /You are not signed in to Scaleway: pnpm deploy:login dev first/,
        JSON.stringify(state),
      )
      assert.deepEqual(turbo(fake.calls), [], JSON.stringify(state))
    }
  })

  describe('--or-local', () => {
    const remote = /^TURBO_(API|TEAM|TOKEN|REMOTE_CACHE_SIGNATURE_KEY|CACHE)$/

    it('signed out, says so, waits three seconds and runs the tasks on the local cache alone', async () => {
      for (const state of SIGNED_OUT) {
        const fake = tools(state)
        const { out, slept } = await call(['cache:run', 'dev', 'test', '--or-local'], {
          tools: fake,
          files: files(),
        })
        assert.match(
          out,
          /^You are not signed in to Scaleway: pnpm deploy:login dev first\. Running with the local cache alone in 3 seconds\.$/,
        )
        assert.deepEqual(slept, [3000])
        const [run] = turbo(fake.calls)
        assert.deepEqual(run.args, ['turbo', 'run', 'test'])
        assert.equal(run.env.PATH, '/bin')
        for (const name of Object.keys(run.env)) assert.doesNotMatch(name, remote, name)
        assert.ok(!lines(fake.calls, 'scw').some((line) => line.startsWith('secret ')))
      }
    })

    it('falls back as well when a secret cannot be read or scw cannot run', async () => {
      const missing = tools({ secrets: [{ id: 'rw-id', name: 'turbo-token-rw' }] })
      const lacking = await call(['cache:run', 'dev', 'test', '--or-local'], {
        tools: missing,
        files: files(),
      })
      assert.match(lacking.out, /^the project has no secret turbo-signature-key\. Running with/)
      assert.deepEqual(lacking.slept, [3000])
      assert.equal(turbo(missing.calls).length, 1)

      const fake = tools()
      const absent = (file, args, options) => {
        if (file === 'scw') {
          throw Object.assign(new Error('scw could not run (ENOENT)'), { exitCode: 1 })
        }
        return fake.run(file, args, options)
      }
      const { out, slept } = await call(['cache:run', 'dev', 'test', '--or-local'], {
        tools: { ...fake, run: absent },
        files: files(),
      })
      assert.match(out, /^scw could not run \(ENOENT\)\. Running with the local cache alone/)
      assert.deepEqual(slept, [3000])
      assert.equal(turbo(fake.calls).length, 1)
    })

    it('signed in, runs with the remote cache, waits for nothing and hands turbo no --or-local', async () => {
      const fake = tools()
      const { out, slept } = await call(
        ['cache:run', 'dev', 'typecheck', 'test', '--or-local', '--filter=...[origin/develop]'],
        { tools: fake, files: files() },
      )
      assert.equal(out, '')
      assert.deepEqual(slept, [])
      const [run] = turbo(fake.calls)
      assert.deepEqual(run.args, [
        'turbo',
        'run',
        'typecheck',
        'test',
        '--filter=...[origin/develop]',
      ])
      assert.equal(run.env.TURBO_TOKEN, 'the-rw-token')
    })

    it("keeps turbo's status, and stops for settings without the cache", async () => {
      await assert.rejects(
        call(['cache:run', 'dev', 'test', '--or-local'], {
          tools: tools({ accessKey: '', status: { 'pnpm turbo run test': 3 } }),
          files: files(),
        }),
        (error) => error.exitCode === 3,
      )
      await assert.rejects(
        call(['cache:run', 'dev', 'test', '--or-local'], {
          tools: tools(),
          files: { [SETTINGS]: ENV_YAML },
        }),
        /names no cache host_rw/,
      )
      await assert.rejects(
        call(['cache:run', 'dev', '--or-local'], { files: files() }),
        /usage: pnpm deploy:cache:run/,
      )
    })
  })

  it('needs an environment and a task', async () => {
    await assert.rejects(
      call(['cache:run', 'dev'], { files: files() }),
      /usage: pnpm deploy:cache:run <environment> <task>\.\.\. \[turbo flags\]/,
    )
  })
})

describe('secretNames', () => {
  it('reads the names of the entered and the generated secrets, past comments and other blocks', () => {
    const text = [
      'mail:',
      '  smtp_secret: smtp-password',
      'secrets:',
      '  # A person enters the value',
      '  entered:',
      '    - coolify-api-token',
      '    # a note',
      '    - google-client-secret',
      '  # OpenTofu generates the value',
      '  generated:',
      '    turbo-token-rw: 1',
      '    # Seals something',
      '    payment-credentials-key: 2',
      'after:',
      '  entered:',
      '    - not-a-secret',
      '',
    ].join('\n')
    assert.deepEqual(secretNames(text), {
      entered: ['coolify-api-token', 'google-client-secret'],
      generated: ['turbo-token-rw', 'payment-credentials-key'],
    })
    assert.deepEqual(secretNames(ENV_YAML), { entered: [], generated: [] })
  })
})

describe('recovery:copy', () => {
  const RECOVERY_YAML = [
    ENV_YAML,
    'secrets:',
    '  entered:',
    '    - coolify-api-token',
    '    - google-client-secret',
    '  generated:',
    '    invite-secret: 1',
    '',
  ].join('\n')
  const files = () => ({ [SETTINGS]: RECOVERY_YAML, [STACK]: STACK_HCL })
  const secrets = [
    { id: 'passphrase-id', name: 'tofu-state-passphrase' },
    { id: 'token-id', name: 'coolify-api-token' },
    { id: 'google-id', name: 'google-client-secret' },
    { id: 'invite-id', name: 'invite-secret' },
  ]
  const stored = {
    'passphrase-id': 'the-passphrase',
    'token-id': 'the-token',
    'google-id': 'the-google-secret',
    'invite-id': 'the-invite-secret',
  }
  const objects = {
    'live/dev/files/tofu.tfstate': '{"encrypted_data":"files","encryption_version":"v0"}',
    'live/dev/files/tofu.tfstate.tflock': '{"ID":"lock"}',
    'live/dev/secrets/tofu.tfstate': '{"encrypted_data":"secrets","encryption_version":"v0"}',
    'notes/readme.txt': 'not a state',
  }
  const NAME = 'opos-land-dev recovery copy'
  const FILE = 'opos-land-dev-tofu-state-2026-11-20T12-00-00Z.json'
  const tools = (state = {}) => fakeTools({ secrets, stored, objects, ...state })

  it('makes one item of the passphrase and the secrets env.yaml names, and attaches every state as stored', async () => {
    const fake = tools()
    const {
      out,
      traced,
      files: after,
      modes,
    } = await call(['recovery:copy', 'dev'], {
      tools: fake,
      files: files(),
    })
    assert.equal(fake.world.vault.length, 1)
    const [item] = fake.world.vault
    assert.equal(item.name, NAME)
    // A secure note, its secrets hidden fields
    assert.equal(item.type, 2)
    assert.deepEqual(item.secureNote, { type: 0 })
    assert.equal(item.organizationId, null)
    // In no folder, none given
    assert.equal(item.folderId, null)
    assert.deepEqual(item.fields, [
      { name: 'tofu-state-passphrase', value: 'the-passphrase', type: 1, linkedId: null },
      { name: 'coolify-api-token', value: 'the-token', type: 1, linkedId: null },
      { name: 'google-client-secret', value: 'the-google-secret', type: 1, linkedId: null },
      { name: 'invite-secret', value: 'the-invite-secret', type: 1, linkedId: null },
    ])
    assert.match(item.notes, /pnpm deploy:recovery:copy dev/)
    assert.match(item.notes, /infra\/README\.md, State/)

    // The states, byte for byte as the bucket holds them, and nothing else of it
    assert.equal(item.attachments.length, 1)
    assert.equal(item.attachments[0].fileName, FILE)
    assert.deepEqual(JSON.parse(item.attachments[0].content), {
      environment: 'dev',
      bucket: 'opos-land-dev-tofu-state',
      copied_at: '2026-11-20T12:00:00.000Z',
      states: {
        'live/dev/files/tofu.tfstate': objects['live/dev/files/tofu.tfstate'],
        'live/dev/secrets/tofu.tfstate': objects['live/dev/secrets/tofu.tfstate'],
      },
    })
    // Written for the owner alone, and gone once attached
    const path = `${LIVE}/.recovery/${FILE}`
    assert.equal(modes[path], 0o600)
    assert.equal(path in after, false)

    // Bitwarden never prompts, and runs after a sync
    const bwLines = lines(fake.calls, 'bw')
    assert.deepEqual(bwLines.slice(0, 2), ['status --nointeraction', 'sync --nointeraction'])
    // The bucket is read with the operator's key, signed by curl, the key on its input alone
    const curls = fake.calls.filter(({ file }) => file === 'curl')
    assert.ok(curls.length >= 3)
    for (const { args, input } of curls) {
      assert.deepEqual(args.slice(0, 6), [
        '--fail',
        '--silent',
        '--show-error',
        '--aws-sigv4',
        'aws:amz:fr-par:s3',
        '-K',
      ])
      assert.match(args.at(-1), /^https:\/\/s3\.fr-par\.scw\.cloud\/opos-land-dev-tofu-state[/?]/)
      assert.equal(input, 'user = "SCWOPERATOR:operator-secret"\n')
    }
    // No secret is ever an argument; one reaches bw on its input alone
    const values = Object.values(stored)
    assert.ok(
      fake.calls.every(({ args }) => !args.some((arg) => values.some((v) => arg.includes(v)))),
    )
    assert.deepEqual(traced, [`+ bw create item ${NAME}`, `+ bw create attachment ${FILE}`])
    assert.match(out, new RegExp(`${NAME}: 4 secrets and 2 states, ${FILE}`))
  })

  it('makes a new item in the collection given, in its organisation', async () => {
    const fake = tools({
      collections: [
        { id: 'other-collection', organizationId: 'other-org' },
        { id: 'collection-id', organizationId: 'org-id' },
      ],
    })
    await call(['recovery:copy', 'dev', '--collection', 'collection-id'], {
      tools: fake,
      files: files(),
    })
    const [item] = fake.world.vault
    assert.equal(item.organizationId, 'org-id')
    assert.deepEqual(item.collectionIds, ['collection-id'])
    // A collection no one can reach stops the run before it reads a secret
    const missing = tools()
    await assert.rejects(
      call(['recovery:copy', 'dev', '--collection', 'missing'], { tools: missing, files: files() }),
      /Bitwarden has no collection missing that you can reach/,
    )
    assert.ok(!lines(missing.calls, 'scw').some((line) => line.startsWith('secret version access')))
    assert.deepEqual(missing.world.vault, [])
  })

  it('refuses an unverified recovery destination before accessing Scaleway', async () => {
    const collections = [{ id: 'collection-id', organizationId: 'org-id' }]
    const collection = ['--collection', 'collection-id']
    const selected = [...collection, '--item', 'item-id']
    const shared = { organizationId: 'org-id', collectionIds: ['collection-id'] }
    for (const [place, flags, refusal] of [
      [shared, [], /is not in your personal vault/],
      [shared, ['--item', 'item-id'], /--item requires --collection/],
      [shared, collection, /requires --item/],
      [shared, [...collection, '--item', 'another-id'], /does not match --item/],
      [
        { ...shared, collectionIds: ['collection-id', 'other-collection'] },
        selected,
        /must belong only to collection/,
      ],
      [{ ...shared, organizationId: 'other-org' }, selected, /must belong only to collection/],
      [{ organizationId: 'org-id' }, selected, /must belong only to collection/],
      [{ organizationId: null, collectionIds: [] }, selected, /must belong only to collection/],
      [{ collectionIds: ['collection-id'] }, [], /is not in your personal vault/],
      [{ id: undefined }, [], /has no Bitwarden item ID/],
    ]) {
      const item = { id: 'item-id', type: 2, name: NAME, attachments: [], ...place }
      const fake = tools({ collections, vault: [item] })
      await assert.rejects(
        call(['recovery:copy', 'dev', ...flags], { tools: fake, files: files() }),
        refusal,
      )
      assert.deepEqual(lines(fake.calls, 'scw'), [])
      assert.deepEqual(lines(fake.calls, 'curl'), [])
      assert.deepEqual(fake.world.vault, [item])
    }
  })

  it('refuses to create a replacement when an item ID is supplied', async () => {
    const fake = tools({ collections: [{ id: 'collection-id', organizationId: 'org-id' }] })
    await assert.rejects(
      call(['recovery:copy', 'dev', '--collection', 'collection-id', '--item', 'missing'], {
        tools: fake,
        files: files(),
      }),
      /does not match --item/,
    )
    assert.deepEqual(lines(fake.calls, 'scw'), [])
    assert.deepEqual(fake.world.vault, [])
  })

  it('puts the item in the folder given by its name or its id, the item that exists too', async () => {
    const folders = [
      { id: 'folder-id', name: 'OPOS' },
      { id: 'near-id', name: 'OPOS old' },
    ]
    for (const folder of ['OPOS', 'folder-id']) {
      const fake = tools({ folders })
      await call(['recovery:copy', 'dev', '--folder', folder], { tools: fake, files: files() })
      assert.equal(fake.world.vault[0].folderId, 'folder-id')
    }
    const existing = { id: 'item-id', type: 2, name: NAME, folderId: 'near-id', attachments: [] }
    const moved = tools({ folders, vault: [existing] })
    await call(['recovery:copy', 'dev', '--folder', 'OPOS'], { tools: moved, files: files() })
    assert.equal(moved.world.vault[0].folderId, 'folder-id')
  })

  it('stops before reading a secret for a folder it cannot tell', async () => {
    for (const [folders, refusal] of [
      [[{ id: 'folder-id', name: 'OPOS' }], /Bitwarden has no folder nowhere/],
      [
        [
          { id: 'a', name: 'nowhere' },
          { id: 'b', name: 'nowhere' },
        ],
        /Bitwarden holds 2 folders named nowhere: keep one/,
      ],
    ]) {
      const fake = tools({ folders })
      await assert.rejects(
        call(['recovery:copy', 'dev', '--folder', 'nowhere'], { tools: fake, files: files() }),
        refusal,
      )
      assert.ok(!lines(fake.calls, 'scw').some((line) => line.startsWith('secret version access')))
      assert.deepEqual(fake.world.vault, [])
    }
  })

  it('writes the item of that name again where it is, and keeps the five newest copies of the states', async () => {
    const copy = (day) => ({
      id: `old-${day}`,
      fileName: `opos-land-dev-tofu-state-2026-11-0${day}T12-00-00Z.json`,
    })
    const existing = {
      id: 'item-id',
      type: 2,
      name: NAME,
      notes: 'old',
      organizationId: 'org-id',
      collectionIds: ['collection-id'],
      secureNote: { type: 0 },
      folderId: 'elsewhere',
      fields: [{ name: 'gone-secret', value: 'old', type: 1, linkedId: null }],
      // Newest last, as Bitwarden does not promise
      attachments: [
        copy(3),
        copy(1),
        copy(5),
        copy(2),
        copy(6),
        copy(4),
        { id: 'own', fileName: 'notes.txt' },
      ],
    }
    const fake = tools({
      collections: [{ id: 'collection-id', organizationId: 'org-id' }],
      vault: [existing, { id: 'other', name: `${NAME} old`, attachments: [] }],
    })
    const { traced } = await call(
      ['recovery:copy', 'dev', '--collection', 'collection-id', '--item', 'item-id'],
      { tools: fake, files: files() },
    )
    const item = fake.world.vault.find(({ id }) => id === 'item-id')
    assert.equal(fake.world.vault.length, 2)
    assert.equal(item.organizationId, 'org-id')
    assert.deepEqual(item.collectionIds, ['collection-id'])
    // No folder given, it stays in its own
    assert.equal(item.folderId, 'elsewhere')
    assert.deepEqual(
      item.fields.map(({ name }) => name),
      ['tofu-state-passphrase', 'coolify-api-token', 'google-client-secret', 'invite-secret'],
    )
    assert.deepEqual(
      item.attachments.map(({ id }) => id),
      ['old-3', 'old-5', 'old-6', 'old-4', 'own', 'attachment-8'],
    )
    assert.deepEqual(traced, [
      `+ bw edit item item-id`,
      `+ bw create attachment ${FILE}`,
      '+ bw delete attachment opos-land-dev-tofu-state-2026-11-01T12-00-00Z.json',
      '+ bw delete attachment opos-land-dev-tofu-state-2026-11-02T12-00-00Z.json',
    ])
  })

  it('reads every page of the listing of the bucket', async () => {
    const fake = tools({ pageSize: 1 })
    await call(['recovery:copy', 'dev'], { tools: fake, files: files() })
    const states = JSON.parse(fake.world.vault[0].attachments[0].content).states
    assert.deepEqual(Object.keys(states), [
      'live/dev/files/tofu.tfstate',
      'live/dev/secrets/tofu.tfstate',
    ])
  })

  it('leaves out and names a secret that holds no value, or that the project lacks', async () => {
    const fake = tools({
      secrets: secrets.filter(({ name }) => name !== 'invite-secret'),
      stored: { ...stored, 'google-id': undefined },
    })
    const { out } = await call(['recovery:copy', 'dev'], { tools: fake, files: files() })
    assert.deepEqual(
      fake.world.vault[0].fields.map(({ name }) => name),
      ['tofu-state-passphrase', 'coolify-api-token'],
    )
    assert.match(out, /Left out, holding no value: google-client-secret, invite-secret/)
  })

  it('stops without the passphrase, which every state needs, and writes nothing', async () => {
    const fake = tools({ stored: { ...stored, 'passphrase-id': undefined } })
    await assert.rejects(
      call(['recovery:copy', 'dev'], { tools: fake, files: files() }),
      /tofu-state-passphrase holds no value: no state can be opened without it/,
    )
    assert.deepEqual(fake.world.vault, [])
  })

  it('stops before reading a secret while Bitwarden is locked or signed out', async () => {
    for (const [bwStatus, hint] of [
      ['locked', /Bitwarden is locked: export BW_SESSION="\$\(bw unlock --raw\)", then run again/],
      ['unauthenticated', /Bitwarden is signed out: bw login, then export BW_SESSION/],
    ]) {
      const fake = tools({ bwStatus })
      await assert.rejects(call(['recovery:copy', 'dev'], { tools: fake, files: files() }), hint)
      assert.deepEqual(lines(fake.calls, 'curl'), [])
      assert.ok(!lines(fake.calls, 'scw').some((line) => line.startsWith('secret version access')))
    }
  })

  it('stops when the bucket holds no state or cannot be read, and writes nothing', async () => {
    const empty = tools({ objects: { 'notes/readme.txt': 'not a state' } })
    await assert.rejects(
      call(['recovery:copy', 'dev'], { tools: empty, files: files() }),
      /the bucket opos-land-dev-tofu-state holds no state/,
    )
    assert.deepEqual(empty.world.vault, [])
    const refused = tools({ status: { curl: 22 } })
    await assert.rejects(
      call(['recovery:copy', 'dev'], { tools: refused, files: files() }),
      /reading the bucket opos-land-dev-tofu-state failed/,
    )
  })

  it('stops when the listing goes on but names no next page, rather than copy part of it', async () => {
    const fake = tools({ pageSize: 1, lostToken: true })
    await assert.rejects(
      call(['recovery:copy', 'dev'], { tools: fake, files: files() }),
      /the listing of the bucket goes on, but names no next page/,
    )
    assert.deepEqual(fake.world.vault, [])
  })

  it('stops with the command that failed when Bitwarden refuses one', async () => {
    const fake = tools({ status: { 'bw create attachment': 1 } })
    await assert.rejects(
      call(['recovery:copy', 'dev'], { tools: fake, files: files() }),
      /bw create attachment .*failed/,
    )
  })

  it('stops for two items of that name rather than pick one', async () => {
    const twice = { type: 2, name: NAME, attachments: [] }
    await assert.rejects(
      call(['recovery:copy', 'dev'], {
        tools: tools({
          vault: [
            { ...twice, id: 'a' },
            { ...twice, id: 'b' },
          ],
        }),
        files: files(),
      }),
      /Bitwarden holds 2 items named opos-land-dev recovery copy: keep one/,
    )
  })

  it('asks for one environment', async () => {
    await assert.rejects(
      call(['recovery:copy']),
      /usage: pnpm deploy:recovery:copy <environment> \[--collection <id>\] \[--item <id>\] \[--folder <name or id>\]/,
    )
    await assert.rejects(
      call(['recovery:copy', 'dev', 'production']),
      /usage: pnpm deploy:recovery:copy/,
    )
  })
})

describe('state-passphrase', () => {
  const header = '{"magic":"OpenTofu-External-Key-Provider","version":1}\n'
  const passphrase = Buffer.from('the passphrase').toString('base64')

  it('hands over the passphrase as both keys when OpenTofu decrypts', async () => {
    const tools = fakeTools({ passphrase })
    const written = []
    await deploy({
      args: ['state-passphrase', PROJECT_ID, 'fr-par', '1'],
      env: { SCW_PROFILE: 'opos-land-dev' },
      run: tools.run,
      stdin: () => '{"external_data":{}}',
      write: (text) => written.push(text),
    })
    assert.equal(written[0], header)
    assert.deepEqual(JSON.parse(written[1]), {
      keys: { encryption_key: passphrase, decryption_key: passphrase },
      meta: { external_data: {} },
    })
    assert.equal(
      lines(tools.calls, 'scw')[0],
      `secret version access-by-path secret-path=/ secret-name=tofu-state-passphrase revision=1 project-id=${PROJECT_ID} region=fr-par -o json`,
    )
    assert.equal(tools.calls[0].env.SCW_PROFILE, 'opos-land-dev')
  })

  it('hands over no decryption key when OpenTofu only encrypts', async () => {
    const { written } = await call(['state-passphrase', PROJECT_ID, 'fr-par', '1'], {
      tools: fakeTools({ passphrase }),
    })
    assert.deepEqual(JSON.parse(written.slice(header.length)).keys, { encryption_key: passphrase })
  })

  it('stops when the secret holds no value, or is asked without its three arguments', async () => {
    await assert.rejects(call(['state-passphrase', PROJECT_ID, 'fr-par', '1']), /no passphrase/)
    await assert.rejects(
      call(['state-passphrase', PROJECT_ID]),
      /usage: .*state-passphrase <project-id> <region> <revision>/,
    )
  })
})

describe('nodeRun', () => {
  it('returns the status and the output of the command, fed its input', () => {
    const result = nodeRun(process.execPath, ['-e', 'process.stdin.pipe(process.stdout)'], {
      input: 'fed',
    })
    assert.deepEqual(result, { status: 0, stdout: 'fed' })
    assert.equal(nodeRun(process.execPath, ['-e', 'process.exit(3)']).status, 3)
  })

  it('leaves the terminal to a command that does not capture, and passes on its environment', () => {
    const result = nodeRun(
      process.execPath,
      ['-e', 'process.exit(process.env.OPOS_TEST === "1" ? 0 : 1)'],
      {
        capture: false,
        env: { ...process.env, OPOS_TEST: '1' },
      },
    )
    assert.deepEqual(result, { status: 0, stdout: '' })
  })

  it('returns what the command printed as errors when asked to', () => {
    const result = nodeRun(
      process.execPath,
      ['-e', 'console.error("wrong"); console.log("right")'],
      {
        errors: true,
      },
    )
    assert.deepEqual(result, { status: 0, stdout: 'right\n', stderr: 'wrong\n' })
  })

  it('says to run through mise when a tool is missing', () => {
    assert.throws(
      () => nodeRun('opos-no-such-tool', ['info']),
      /opos-no-such-tool could not run .*through mise/,
    )
  })
})

// A unit applied before one of its outputs was added holds no such output in its state until it is
// applied again: those reading it wait for it, as they wait for a unit never applied
describe('waitingUnits', () => {
  const stack = '/repo/infra/live/production/.terragrunt-stack'
  const files = {
    [`${stack}/cluster-addons/terragrunt.autoinclude.hcl`]: [
      'dependency "cluster" {',
      '  config_path = "../cluster"',
      '}',
      'dependency "cockpit" {',
      '  config_path = "../cockpit"',
      '}',
      'inputs = {',
      '  logs_push_url    = dependency.cockpit.outputs.logs_push_url',
      '  metrics_push_url = dependency.cockpit.outputs.metrics_push_url',
      '  broken           = local.missing',
      '}',
    ].join('\n'),
    [`${stack}/cluster-config/terragrunt.autoinclude.hcl`]:
      'dependency "cluster_addons" {\n  config_path = "../cluster-addons"\n}\n',
    [`${stack}/argo/terragrunt.autoinclude.hcl`]:
      'dependency "cluster_config" {\n  config_path = "../cluster-config"\n}\n',
    [`${stack}/dns/terragrunt.autoinclude.hcl`]:
      'dependency "cluster" {\n  config_path = "../cluster"\n}\n',
  }
  const read = (path) => files[path]
  const units = ['cluster', 'cockpit', 'cluster-addons', 'cluster-config', 'argo', 'dns']
  // As Terragrunt prints it, in colour: the unit reading the output, then the one reading that unit
  const missing = (line, attribute) =>
    [
      '\x1b[31m17:39:12.871 ERROR\x1b[0m  Run failed: 2 errors occurred:',
      `* failed to parse ${stack}/cluster-addons/terragrunt.autoinclude.hcl: error occurred:`,
      `  * ${stack}/cluster-addons/terragrunt.autoinclude.hcl:${line},54-71: Unsupported attribute; This object does not have an attribute named "${attribute}"., and 1 other diagnostic(s)`,
      '* resolving dependency "cluster_addons" outputs: error occurred:',
      `  * failed to parse ${stack}/cluster-addons/terragrunt.autoinclude.hcl: error occurred:`,
    ].join('\n')

  it('waits the unit reading an output its dependency gained, and every unit reading that one', () => {
    assert.deepEqual(
      waitingUnits(missing(9, 'metrics_push_url'), { units, read }),
      new Map([
        ['cluster-addons', ['cockpit']],
        ['cluster-config', ['cluster-addons']],
        ['argo', ['cluster-config']],
      ]),
    )
  })

  it("fails a unit whose missing attribute is no dependency's output, or whose file is gone", () => {
    assert.deepEqual(waitingUnits(missing(10, 'missing'), { units, read }), new Map())
    assert.deepEqual(waitingUnits(missing(9, 'metrics_push_url')), new Map())
    assert.deepEqual(
      waitingUnits(missing(9, 'metrics_push_url'), { units, read: () => undefined }),
      new Map(),
    )
  })

  // A key added to a map output, such as a service key of the shared unit, is missing from the
  // state of the unit applied before it
  it('waits the unit reading a key a map output of its dependency gained', () => {
    const tenant = '/repo/infra/live/dev/.terragrunt-stack'
    const source = [
      'dependency "shared" {',
      '  config_path = "../shared"',
      '}',
      'inputs = {',
      '  eso_access_key = dependency.shared.outputs.service_access_keys["external-secrets"]',
      '  other          = local.map["missing"]',
      '}',
    ].join('\n')
    const read = (path) =>
      path === `${tenant}/cluster-tenant/terragrunt.autoinclude.hcl` ? source : undefined
    const invalid = (line) =>
      `  * ${tenant}/cluster-tenant/terragrunt.autoinclude.hcl:${line},20-84: Invalid index; The given key does not identify an element in this collection value.`
    assert.deepEqual(
      waitingUnits(invalid(5), { units: ['shared', 'cluster-tenant'], read }),
      new Map([['cluster-tenant', ['shared']]]),
    )
    assert.deepEqual(
      waitingUnits(invalid(6), { units: ['shared', 'cluster-tenant'], read }),
      new Map(),
    )
  })

  it('waits the units reading a unit never applied, as Terragrunt names them', () => {
    const errors = `* resolving dependency "secrets" outputs: ${stack}/secrets/terragrunt.hcl is a dependency of ${stack}/mail/terragrunt.hcl but detected no outputs.`
    assert.deepEqual(waitingUnits(errors), new Map([['mail', ['secrets']]]))
    assert.deepEqual(waitingUnits(`${errors}\n${errors}`), new Map([['mail', ['secrets']]]))
  })
})

describe('nodeAsk', () => {
  it('reads an answer', async () => {
    const input = new PassThrough()
    const output = new PassThrough()
    const answer = nodeAsk('Apply? ', { input, output })
    input.write('yes\n')
    assert.equal(await answer, 'yes')
  })

  it('shows the question but not what is typed when hidden', async () => {
    const input = new PassThrough()
    const output = new PassThrough()
    let shown = ''
    output.on('data', (chunk) => (shown += chunk))
    const answer = nodeAsk('The value: ', { hidden: true, input, output })
    input.write('secret-value\n')
    assert.equal(await answer, 'secret-value')
    assert.match(shown, /The value: /)
    assert.doesNotMatch(shown, /secret-value/)
  })

  // A value piped in, as base64 -w0 writes it, ends without a line break
  it('reads an answer that ends with the input, without a line break', async () => {
    for (const [piped, expected] of [
      ['Q0FGRQ==', 'Q0FGRQ=='],
      ['', ''],
    ]) {
      const input = new PassThrough()
      const answer = nodeAsk('The value: ', { hidden: true, input, output: new PassThrough() })
      input.end(piped)
      assert.equal(await answer, expected)
    }
  })
})

describe('nodeFs', () => {
  it('reads, writes and removes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'opos-deploy-'))
    try {
      const path = join(dir, 'env.yaml')
      assert.equal(nodeFs.exists(path), false)
      nodeFs.write(path, ENV_YAML)
      assert.equal(nodeFs.read(path), ENV_YAML)
      nodeFs.remove(path)
      assert.equal(nodeFs.exists(path), false)
      nodeFs.remove(path)
      // A directory that does not exist yet is made
      const nested = join(dir, 'scw', 'cli.yaml')
      nodeFs.write(nested, 'install_autocomplete: false\n')
      assert.equal(nodeFs.read(nested), 'install_autocomplete: false\n')
      // A mode given holds for a file made and one already there
      const secret = join(dir, 'scw', 'profile.yaml')
      nodeFs.write(secret, 'a', { mode: 0o600 })
      assert.equal(statSync(secret).mode & 0o777, 0o600)
      chmodSync(secret, 0o644)
      nodeFs.write(secret, 'b', { mode: 0o600 })
      assert.equal(statSync(secret).mode & 0o777, 0o600)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('newPassphrase', () => {
  it('makes 64 characters, a new value each time', () => {
    assert.match(newPassphrase(), /^[A-Za-z0-9+/]{64}$/)
    assert.notEqual(newPassphrase(), newPassphrase())
  })
})
