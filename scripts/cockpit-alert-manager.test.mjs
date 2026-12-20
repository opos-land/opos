// Production's critical alerts reach Discord beside the mail, and its heartbeat reaches the outside
// watcher alone: the cockpit unit adds two receivers of its own to the configuration of Cockpit's
// alert manager and leaves the rest as Scaleway wrote it
// (docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parse, stringify } from 'yaml'
import {
  HEARTBEAT_PATH,
  HEARTBEAT_RECEIVER,
  HEARTBEAT_REPEAT_INTERVAL,
  RECEIVER,
  syncAlertManager,
  withReceivers,
} from './cockpit-alert-manager.mjs'

const WEBHOOK = 'https://discord.com/api/webhooks/1/secret-token'
const WATCHER = 'https://watch.example.com'
const TOKEN = 'heartbeat-secret-token'
const HEARTBEAT = { url: WATCHER, token: TOKEN }
const HEARTBEAT_ROUTE = {
  receiver: HEARTBEAT_RECEIVER,
  matchers: ['alertname="Heartbeat"'],
  group_by: ['alertname'],
  group_wait: '0s',
  group_interval: '1m',
  repeat_interval: HEARTBEAT_REPEAT_INTERVAL,
}

// The shape Scaleway writes for its contact points: a default receiver mailing each of them
const scaleway = () => ({
  global: { smtp_from: 'alerts@cockpit.example' },
  route: { receiver: 'default', group_by: ['alertname'] },
  receivers: [{ name: 'default', email_configs: [{ to: 'ops@example.com' }] }],
})

describe('withReceivers', () => {
  it('adds a Discord receiver for the critical alerts and keeps mailing every alert', () => {
    const config = withReceivers(scaleway(), { discord: WEBHOOK, heartbeat: HEARTBEAT })
    assert.deepEqual(config.global, { smtp_from: 'alerts@cockpit.example' })
    assert.deepEqual(config.receivers[0], scaleway().receivers[0])
    assert.equal(config.receivers.length, 3)
    const discord = config.receivers.find((receiver) => receiver.name === RECEIVER)
    assert.equal(discord.discord_configs.length, 1)
    assert.equal(discord.discord_configs[0].webhook_url, WEBHOOK)
    assert.equal(discord.discord_configs[0].send_resolved, true)
    // One alert is titled by its problem, and its message holds its labels; several are counted in
    // the title and each listed with its problem. Either way the message links to Cockpit
    const { title, message } = discord.discord_configs[0]
    assert.match(
      title,
      /^\{\{ if eq \.Status "firing" \}\}Firing\{\{ else \}\}Resolved\{\{ end \}\}: /,
    )
    assert.match(
      title,
      /\{\{ if eq \(len \.Alerts\) 1 \}\}\{\{ \(index \.Alerts 0\)\.Annotations\.summary \}\}/,
    )
    assert.match(title, /\{\{ len \.Alerts \}\} problems/)
    assert.match(message, /\(index \.Alerts 0\)\.Annotations\.description/)
    assert.match(
      message,
      /\{\{ range \.Alerts \}\}\*\*\{\{ \.Annotations\.summary \}\}\*\*\n\{\{ \.Annotations\.description \}\}/,
    )
    assert.match(
      message,
      /\{\{ with \.CommonAnnotations\.dashboard_path \}\}\[View on Cockpit\]\(https:\/\/\{\{ \$\.CommonLabels\.project_id \}\}\.dashboard\.cockpit\.scaleway\.com\{\{ \. \}\}\)\{\{ end \}\}$/,
    )
    assert.equal(config.route.receiver, 'default')
    assert.deepEqual(config.route.group_by, ['alertname'])
    // A child route that matches ends the search unless it continues; the last one mails the rest,
    // the alerts Discord took among them
    assert.deepEqual(config.route.routes, [
      HEARTBEAT_ROUTE,
      { receiver: RECEIVER, matchers: ['severity="critical"'], continue: true },
      { receiver: 'default' },
    ])
  })

  it("keeps the routes Scaleway wrote, between Discord's and the mail's", () => {
    const own = { receiver: 'default', matchers: ['team="infra"'] }
    const config = withReceivers(
      { ...scaleway(), route: { receiver: 'default', routes: [own] } },
      { discord: WEBHOOK, heartbeat: HEARTBEAT },
    )
    assert.deepEqual(config.route.routes, [
      HEARTBEAT_ROUTE,
      { receiver: RECEIVER, matchers: ['severity="critical"'], continue: true },
      own,
      { receiver: 'default' },
    ])
  })

  it('gives the same configuration when run again, and takes a new webhook', () => {
    const once = withReceivers(scaleway(), { discord: WEBHOOK, heartbeat: HEARTBEAT })
    assert.deepEqual(withReceivers(once, { discord: WEBHOOK, heartbeat: HEARTBEAT }), once)
    const other = withReceivers(once, {
      discord: 'https://discord.com/api/webhooks/2/other',
      heartbeat: HEARTBEAT,
    })
    assert.equal(other.receivers.filter((receiver) => receiver.name === RECEIVER).length, 1)
    assert.equal(other.route.routes.length, 3)
    assert.equal(
      other.receivers.find((receiver) => receiver.name === RECEIVER).discord_configs[0].webhook_url,
      'https://discord.com/api/webhooks/2/other',
    )
  })

  // The watcher outside production hears the heartbeat alone: its route comes first and does not
  // continue, so neither Discord nor the mail ever sees it
  it('sends the heartbeat to the watcher alone, first, with the token in a header', () => {
    const config = withReceivers(scaleway(), { discord: WEBHOOK, heartbeat: HEARTBEAT })
    assert.deepEqual(config.route.routes[0], HEARTBEAT_ROUTE)
    assert.equal('continue' in config.route.routes[0], false)
    const heartbeat = config.receivers.find((receiver) => receiver.name === HEARTBEAT_RECEIVER)
    assert.deepEqual(heartbeat, {
      name: HEARTBEAT_RECEIVER,
      webhook_configs: [
        {
          url: `${WATCHER}${HEARTBEAT_PATH}?success=true`,
          send_resolved: false,
          http_config: { authorization: { type: 'Bearer', credentials: TOKEN } },
        },
      ],
    })
    assert.doesNotMatch(heartbeat.webhook_configs[0].url, new RegExp(TOKEN))
  })

  it('replaces the heartbeat it wrote before, with a new watcher or token', () => {
    const once = withReceivers(scaleway(), { discord: WEBHOOK, heartbeat: HEARTBEAT })
    const other = withReceivers(once, {
      discord: WEBHOOK,
      heartbeat: { url: 'https://other.example.com', token: 'other-token' },
    })
    assert.equal(other.receivers.filter(({ name }) => name === HEARTBEAT_RECEIVER).length, 1)
    assert.equal(
      other.route.routes.filter(({ receiver }) => receiver === HEARTBEAT_RECEIVER).length,
      1,
    )
    const [{ url, http_config }] = other.receivers.find(
      ({ name }) => name === HEARTBEAT_RECEIVER,
    ).webhook_configs
    assert.equal(url, `https://other.example.com${HEARTBEAT_PATH}?success=true`)
    assert.equal(http_config.authorization.credentials, 'other-token')
  })

  it('refuses a configuration with no default receiver, which no mail would leave', () => {
    assert.throws(
      () => withReceivers({}, { discord: WEBHOOK, heartbeat: HEARTBEAT }),
      /no default receiver/,
    )
    const bare = withReceivers(
      { route: { receiver: 'default' } },
      { discord: WEBHOOK, heartbeat: HEARTBEAT },
    )
    assert.deepEqual(
      bare.receivers.map((receiver) => receiver.name),
      [RECEIVER, HEARTBEAT_RECEIVER],
    )
  })
})

/** A fetch answering the alert manager's API from `answers`, keeping each request it is given. */
function fakeFetch(answers) {
  const requests = []
  const fetch = async (url, { method = 'GET', headers, body } = {}) => {
    requests.push({ url, method, headers, body })
    const { status, text } = answers[method]
    return { ok: status < 300, status, text: async () => text }
  }
  return { fetch, requests }
}

const WATCH = { watcherUrl: WATCHER, heartbeatToken: TOKEN }
const URL_ = 'https://am-id.alertmanager.cockpit.nl-ams.scw.cloud'
const current = stringify({
  template_files: { 'mail.tmpl': '{{ define "x" }}{{ end }}' },
  alertmanager_config: stringify(scaleway()),
})

describe('syncAlertManager', () => {
  it("reads the configuration and writes it back with Discord, under the operator's key", async () => {
    const { fetch, requests } = fakeFetch({
      GET: { status: 200, text: current },
      POST: { status: 201, text: '' },
    })
    const logs = []
    await syncAlertManager({
      url: URL_,
      key: 'operator-key',
      webhook: WEBHOOK,
      watcherUrl: WATCHER,
      heartbeatToken: TOKEN,
      fetch,
      log: (line) => logs.push(line),
    })
    assert.deepEqual(
      requests.map(({ url, method, headers }) => [method, url, headers]),
      [
        ['GET', `${URL_}/api/v1/alerts`, { 'X-Auth-Token': 'operator-key' }],
        [
          'POST',
          `${URL_}/api/v1/alerts`,
          { 'X-Auth-Token': 'operator-key', 'Content-Type': 'application/yaml' },
        ],
      ],
    )
    const sent = parse(requests[1].body)
    assert.deepEqual(sent.template_files, { 'mail.tmpl': '{{ define "x" }}{{ end }}' })
    assert.deepEqual(
      parse(sent.alertmanager_config),
      withReceivers(scaleway(), { discord: WEBHOOK, heartbeat: HEARTBEAT }),
    )
    assert.deepEqual(logs, [
      `The critical alerts reach Discord and the heartbeat the watcher, through ${URL_}`,
    ])
  })

  it('stops when the alert manager has no configuration, which its contact points write', async () => {
    const { fetch, requests } = fakeFetch({ GET: { status: 404, text: 'not found' } })
    await assert.rejects(
      syncAlertManager({ url: URL_, key: 'k', webhook: WEBHOOK, ...WATCH, fetch, log: () => {} }),
      /Reading .*\/api\/v1\/alerts answered 404: not found/,
    )
    assert.equal(requests.length, 1)
  })

  it('stops on an empty configuration, which would mail no one', async () => {
    for (const text of ['', stringify({ template_files: {} })]) {
      const { fetch, requests } = fakeFetch({ GET: { status: 200, text } })
      await assert.rejects(
        syncAlertManager({ url: URL_, key: 'k', webhook: WEBHOOK, ...WATCH, fetch, log: () => {} }),
        /no default receiver/,
      )
      assert.equal(requests.length, 1)
    }
  })

  it('names the refusal of a write without the webhook it holds', async () => {
    const { fetch } = fakeFetch({
      GET: { status: 200, text: current },
      POST: { status: 400, text: `invalid discord_configs: ${WEBHOOK}` },
    })
    const error = await syncAlertManager({
      url: URL_,
      key: 'k',
      webhook: WEBHOOK,
      ...WATCH,
      fetch,
      log: () => {},
    }).catch((caught) => caught)
    assert.match(error.message, /Writing .*\/api\/v1\/alerts answered 400: invalid discord_configs/)
    assert.doesNotMatch(error.message, /secret-token/)
  })

  it('names the refusal of a write without the heartbeat token it holds', async () => {
    const { fetch } = fakeFetch({
      GET: { status: 200, text: current },
      POST: { status: 400, text: `invalid credentials: ${TOKEN}` },
    })
    const error = await syncAlertManager({
      url: URL_,
      key: 'k',
      webhook: WEBHOOK,
      ...WATCH,
      fetch,
      log: () => {},
    }).catch((caught) => caught)
    assert.match(error.message, /answered 400: invalid credentials: <token>/)
    assert.doesNotMatch(error.message, new RegExp(TOKEN))
  })

  it('writes the token into the configuration alone, and logs neither secret', async () => {
    const { fetch, requests } = fakeFetch({
      GET: { status: 200, text: current },
      POST: { status: 201, text: '' },
    })
    const logs = []
    await syncAlertManager({
      url: URL_,
      key: 'k',
      webhook: WEBHOOK,
      ...WATCH,
      fetch,
      log: (line) => logs.push(line),
    })
    assert.equal(
      requests.some(({ url }) => url.includes(TOKEN)),
      false,
    )
    assert.doesNotMatch(logs.join('\n'), new RegExp(`${TOKEN}|secret-token`))
  })

  it('needs the URL, the key, the webhook, the watcher and its token', async () => {
    const all = { url: URL_, key: 'k', webhook: WEBHOOK, ...WATCH }
    await assert.rejects(syncAlertManager({ ...all, key: '' }), /usage: cockpit-alert-manager\.mjs/)
    for (const missing of ['url', 'webhook', 'watcherUrl', 'heartbeatToken']) {
      await assert.rejects(syncAlertManager({ ...all, [missing]: '' }), /usage/, missing)
    }
  })
})
