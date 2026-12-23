import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { describe, it } from 'node:test'
import { main } from './errors.mjs'

const CLUSTER_ID = '7c299572-981c-46b6-92d4-84ff185e8ebf'
const TOKEN = 'b'.repeat(40)
const PORT = 41234

const ENV_YAML = [
  'scaleway:',
  '  project: opos-land-production',
  '  project_id: 0568c142-f302-425e-ab8e-e6d327469430',
  '  region: fr-par',
  '',
  'cluster:',
  '  name: opos-production',
  '  kind: kapsule',
  '  region: nl-ams',
  '',
].join('\n')

const DEV_YAML = [
  'scaleway:',
  '  project: opos-land-dev',
  '  project_id: 2d3fabfb-26a8-4093-99bb-06d40947489d',
  '  region: fr-par',
  '',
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

function repository() {
  const root = mkdtempSync(join(tmpdir(), 'errors-'))
  for (const [name, text] of Object.entries({ production: ENV_YAML, dev: DEV_YAML })) {
    mkdirSync(join(root, 'infra/live', name), { recursive: true })
    writeFileSync(join(root, 'infra/live', name, 'env.yaml'), text)
  }
  return root
}

/** scw and kubectl: the cluster, its kubeconfig and the errors secret holding the read token. */
function fakeRun({ token = TOKEN, noToken = false } = {}) {
  const calls = []
  const run = (file, args, { env }) => {
    calls.push({ file, args, env })
    const line = [file, ...args].join(' ')
    if (line === 'scw config get access-key') return { status: 0, stdout: 'SCWOPERATOR\n' }
    if (line.startsWith('scw k8s cluster list'))
      return { status: 0, stdout: JSON.stringify([{ id: CLUSTER_ID, name: 'opos-production' }]) }
    if (line.startsWith('scw k8s kubeconfig get'))
      return { status: 0, stdout: 'apiVersion: v1\nkind: Config\n' }
    if (line.startsWith('scw secret version access-by-path')) {
      const entered = Buffer.from(
        'apiVersion: v1\nclusters:\n- cluster:\n    server: https://127.0.0.1:6443\n',
      ).toString('base64')
      return {
        status: 0,
        stdout: JSON.stringify({ data: Buffer.from(entered).toString('base64') }),
      }
    }
    if (line.includes('get secret errors')) {
      if (noToken) return { status: 1, stdout: '' }
      return { status: 0, stdout: Buffer.from(token).toString('base64') }
    }
    throw new Error(`unexpected call: ${line}`)
  }
  return { calls, run }
}

/** kubectl port-forward: says where it listens, and stays until killed. */
function fakeForward(line = `Forwarding from 127.0.0.1:${PORT} -> 8000`) {
  const started = []
  const forward = (file, args, { env }) => {
    const child = new EventEmitter()
    child.stdout = new PassThrough()
    child.killed = false
    child.kill = () => {
      child.killed = true
      setImmediate(() => child.emit('close', null))
    }
    started.push({ file, args, env, child })
    setImmediate(() => {
      child.stdout.write(`${line}\n`)
      // kubectl that cannot reach the Service ends without listening
      if (!line.startsWith('Forwarding')) setImmediate(() => child.emit('close', 1))
    })
    return child
  }
  return { started, forward }
}

const PROJECTS = [
  { id: 1, name: 'api' },
  { id: 3, name: 'panel' },
]
const ISSUE = {
  id: '4d0c2b55-0000-4000-8000-000000000001',
  friendly_id: 'PANEL-3',
  project: 3,
  first_seen: '2026-12-19T10:00:00Z',
  last_seen: '2026-12-20T09:30:00Z',
  digested_event_count: 7,
  calculated_type: 'TypeError',
  calculated_value: "Cannot read properties of undefined (reading 'name')",
  is_resolved: false,
  is_muted: false,
}
const EVENT = {
  id: '9a1f0000-0000-4000-8000-000000000002',
  issue: ISSUE.id,
  timestamp: '2026-12-20T09:30:00Z',
  data: { release: 'abc1234', environment: 'production' },
  stacktrace_md:
    'TypeError: Cannot read properties\n  at EditionPage (src/features/editions/pages/edition-page.tsx:42:17)',
}

/** The tracker's canonical API: what `answers` gives for a path, else the defaults. */
function fakeFetch(answers = {}) {
  const asked = []
  const fetch = async (url, { headers }) => {
    asked.push({ url, headers })
    const path = url.replace(`http://localhost:${PORT}/api/canonical/0/`, '')
    const routes = {
      'projects/': { results: PROJECTS },
      'issues/?state=open': { results: [ISSUE] },
      'issues/PANEL-3/': ISSUE,
      'events/?issue=PANEL-3&order=desc': { results: [{ id: EVENT.id }] },
      [`events/${EVENT.id}/`]: EVENT,
      ...answers,
    }
    const body = routes[path]
    if (typeof body === 'number') return { ok: false, status: body, json: async () => ({}) }
    if (!body) return { ok: false, status: 404, json: async () => ({}) }
    return { ok: true, status: 200, json: async () => body }
  }
  return { asked, fetch }
}

async function errors(args, options = {}) {
  const tools = fakeRun(options.state)
  const tunnel = fakeForward(options.line)
  const api = fakeFetch(options.answers)
  const opened = []
  const out = []
  const code = await main(args, {
    root: options.root ?? repository(),
    env: { HOME: '/home/op' },
    run: tools.run,
    forward: tunnel.forward,
    sshTunnel: async (cluster) => {
      opened.push(cluster.sshHost)
      return { close: () => opened.push('closed') }
    },
    fetch: options.fetch ?? api.fetch,
    log: (line) => out.push(line),
    error: (line) => out.push(line),
  })
  return { code, out, opened, calls: tools.calls, ...tunnel, ...api }
}

describe('main', () => {
  it("lists the open issues of every project through a port-forward to the tracker's Service", async () => {
    const { code, out, started, asked } = await errors(['production'])
    assert.equal(code, 0)
    assert.deepEqual(started[0].args.slice(-3), ['port-forward', 'svc/errors', ':8000'])
    assert.ok(started[0].args.includes('opos'))
    assert.deepEqual(
      asked.map(({ url }) => url),
      [
        `http://localhost:${PORT}/api/canonical/0/projects/`,
        `http://localhost:${PORT}/api/canonical/0/issues/?state=open`,
      ],
    )
    const text = out.join('\n')
    assert.match(text, /PANEL-3 +panel +7 +2026-12-20T09:30:00Z/)
    assert.match(text, /TypeError: Cannot read properties of undefined \(reading 'name'\)/)
    // The port-forward ends with the command
    assert.ok(started[0].child.killed)
  })

  it('reads with the token that may only read, which it takes from the cluster and never prints', async () => {
    const { out, asked, calls } = await errors(['production'])
    for (const { headers } of asked) assert.equal(headers.Authorization, `Bearer ${TOKEN}`)
    const secret = calls.find(({ args }) => args.includes('errors') && args.includes('secret'))
    assert.ok(secret.args.includes('jsonpath={.data.ERRORS_READ_TOKEN}'))
    assert.ok(!out.join('\n').includes(TOKEN))
  })

  it('shows one issue, and the latest event of an issue with its release and its stack', async () => {
    const issue = await errors(['production', 'issue', 'PANEL-3'])
    assert.equal(issue.code, 0)
    assert.match(issue.out.join('\n'), /PANEL-3 .*panel/)
    assert.match(issue.out.join('\n'), /first seen +2026-12-19T10:00:00Z/)

    const events = await errors(['production', 'events', 'PANEL-3'])
    assert.equal(events.code, 0)
    const text = events.out.join('\n')
    assert.match(text, /release +abc1234/)
    assert.match(text, /at EditionPage \(src\/features\/editions\/pages\/edition-page\.tsx:42:17\)/)
  })

  it('prints what it read as JSON for a machine', async () => {
    const { code, out } = await errors(['production', 'issues', '--json'])
    assert.equal(code, 0)
    assert.deepEqual(JSON.parse(out.join('\n')), [{ ...ISSUE, project_name: 'panel' }])
  })

  it("reaches Dev's cluster through its SSH tunnel, closed at the end", async () => {
    const { code, opened } = await errors(['dev'])
    assert.equal(code, 0)
    assert.deepEqual(opened, ['proxmox.example.org', 'closed'])
  })

  it('says which call of the tracker failed, and with what status', async () => {
    const { code, out, started } = await errors(['production', 'issue', 'PANEL-9'])
    assert.equal(code, 1)
    assert.match(out.join('\n'), /GET \/api\/canonical\/0\/issues\/PANEL-9\/ answered 404/)
    assert.ok(started[0].child.killed)
  })

  it('stops when the cluster holds no token that reads', async () => {
    const { code, out } = await errors(['production'], { state: { noToken: true } })
    assert.equal(code, 1)
    assert.match(out.join('\n'), /no read token in the secret errors/)
  })

  it('says so when no issue is open', async () => {
    const { code, out } = await errors(['production'], {
      answers: { 'issues/?state=open': { results: [] } },
    })
    assert.equal(code, 0)
    assert.deepEqual(out, ['No open issues.'])
  })

  it('names the state of an issue, and an issue without a title or a known project', async () => {
    const answers = (issue) => ({ answers: { 'issues/PANEL-3/': { ...ISSUE, ...issue } } })
    const resolved = await errors(
      ['production', 'issue', 'PANEL-3'],
      answers({ is_resolved: true }),
    )
    assert.match(resolved.out.join('\n'), /state +resolved/)
    const muted = await errors(['production', 'issue', 'PANEL-3'], answers({ is_muted: true }))
    assert.match(muted.out.join('\n'), /state +muted/)
    const bare = await errors(
      ['production', 'issue', 'PANEL-3'],
      answers({ project: 9, calculated_type: '', calculated_value: '' }),
    )
    assert.match(bare.out[0], /^PANEL-3 \(#9\): \(no title\)$/)
  })

  it('says when an event holds no release or environment', async () => {
    const { out } = await errors(['production', 'events', 'PANEL-3'], {
      answers: { [`events/${EVENT.id}/`]: { ...EVENT, data: {} } },
    })
    assert.match(out.join('\n'), /release +\(none\)\n {2}environment +\(none\)/)
  })

  it('stops when an issue holds no event, as when the tracker deleted them past 14 days', async () => {
    const { code, out } = await errors(['production', 'events', 'PANEL-3'], {
      answers: { 'events/?issue=PANEL-3&order=desc': { results: [] } },
    })
    assert.equal(code, 1)
    assert.match(out.join('\n'), /holds no event of PANEL-3/)
  })

  it('stops when the port-forward ends before it listens, or the tracker cannot be reached', async () => {
    const ended = await errors(['production'], {
      line: 'error: services "errors" not found',
    })
    assert.equal(ended.code, 1)
    assert.match(ended.out.join('\n'), /port-forward to the error tracker ended/)

    const refused = await errors(['production'], {
      fetch: async () => {
        throw new Error('fetch failed')
      },
    })
    assert.equal(refused.code, 1)
    assert.deepEqual(refused.out, ['fetch failed'])
  })

  it('explains itself on --help', async () => {
    const { code, out } = await errors(['--help'])
    assert.equal(code, 0)
    assert.match(out[0], /^usage: pnpm errors <environment>/)
    assert.match(out.join('\n'), /token that may only read/)
  })

  it('refuses an environment, a command or an issue it cannot name', async () => {
    for (const args of [[], ['staging'], ['production', 'delete'], ['production', 'issue']]) {
      const { code, out } = await errors(args)
      assert.equal(code, 2, args.join(' '))
      assert.match(out.join('\n'), /^usage: pnpm errors <environment>/)
    }
  })
})
