// Production's critical alerts reach Discord beside the mail: the cockpit unit adds a receiver of
// its own to the configuration of Cockpit's alert manager and leaves the rest as Scaleway wrote it
// (docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parse, stringify } from 'yaml'
import { RECEIVER, syncDiscord, withDiscord } from './cockpit-discord.mjs'

const WEBHOOK = 'https://discord.com/api/webhooks/1/secret-token'

// The shape Scaleway writes for its contact points: a default receiver mailing each of them
const scaleway = () => ({
  global: { smtp_from: 'alerts@cockpit.example' },
  route: { receiver: 'default', group_by: ['alertname'] },
  receivers: [{ name: 'default', email_configs: [{ to: 'ops@example.com' }] }],
})

describe('withDiscord', () => {
  it('adds a Discord receiver for the critical alerts and keeps mailing every alert', () => {
    const config = withDiscord(scaleway(), WEBHOOK)
    assert.deepEqual(config.global, { smtp_from: 'alerts@cockpit.example' })
    assert.deepEqual(config.receivers[0], scaleway().receivers[0])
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
      { receiver: RECEIVER, matchers: ['severity="critical"'], continue: true },
      { receiver: 'default' },
    ])
  })

  it("keeps the routes Scaleway wrote, between Discord's and the mail's", () => {
    const own = { receiver: 'default', matchers: ['team="infra"'] }
    const config = withDiscord(
      { ...scaleway(), route: { receiver: 'default', routes: [own] } },
      WEBHOOK,
    )
    assert.deepEqual(config.route.routes, [
      { receiver: RECEIVER, matchers: ['severity="critical"'], continue: true },
      own,
      { receiver: 'default' },
    ])
  })

  it('gives the same configuration when run again, and takes a new webhook', () => {
    const once = withDiscord(scaleway(), WEBHOOK)
    assert.deepEqual(withDiscord(once, WEBHOOK), once)
    const other = withDiscord(once, 'https://discord.com/api/webhooks/2/other')
    assert.equal(other.receivers.filter((receiver) => receiver.name === RECEIVER).length, 1)
    assert.equal(other.route.routes.length, 2)
    assert.equal(
      other.receivers.find((receiver) => receiver.name === RECEIVER).discord_configs[0].webhook_url,
      'https://discord.com/api/webhooks/2/other',
    )
  })

  it('refuses a configuration with no default receiver, which no mail would leave', () => {
    assert.throws(() => withDiscord({}, WEBHOOK), /no default receiver/)
    const bare = withDiscord({ route: { receiver: 'default' } }, WEBHOOK)
    assert.deepEqual(
      bare.receivers.map((receiver) => receiver.name),
      [RECEIVER],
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

const URL_ = 'https://am-id.alertmanager.cockpit.nl-ams.scw.cloud'
const current = stringify({
  template_files: { 'mail.tmpl': '{{ define "x" }}{{ end }}' },
  alertmanager_config: stringify(scaleway()),
})

describe('syncDiscord', () => {
  it("reads the configuration and writes it back with Discord, under the operator's key", async () => {
    const { fetch, requests } = fakeFetch({
      GET: { status: 200, text: current },
      POST: { status: 201, text: '' },
    })
    const logs = []
    await syncDiscord({
      url: URL_,
      key: 'operator-key',
      webhook: WEBHOOK,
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
    assert.deepEqual(parse(sent.alertmanager_config), withDiscord(scaleway(), WEBHOOK))
    assert.deepEqual(logs, [`The critical alerts reach Discord as well, through ${URL_}`])
  })

  it('stops when the alert manager has no configuration, which its contact points write', async () => {
    const { fetch, requests } = fakeFetch({ GET: { status: 404, text: 'not found' } })
    await assert.rejects(
      syncDiscord({ url: URL_, key: 'k', webhook: WEBHOOK, fetch, log: () => {} }),
      /Reading .*\/api\/v1\/alerts answered 404: not found/,
    )
    assert.equal(requests.length, 1)
  })

  it('stops on an empty configuration, which would mail no one', async () => {
    for (const text of ['', stringify({ template_files: {} })]) {
      const { fetch, requests } = fakeFetch({ GET: { status: 200, text } })
      await assert.rejects(
        syncDiscord({ url: URL_, key: 'k', webhook: WEBHOOK, fetch, log: () => {} }),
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
    const error = await syncDiscord({
      url: URL_,
      key: 'k',
      webhook: WEBHOOK,
      fetch,
      log: () => {},
    }).catch((caught) => caught)
    assert.match(error.message, /Writing .*\/api\/v1\/alerts answered 400: invalid discord_configs/)
    assert.doesNotMatch(error.message, /secret-token/)
  })

  it('needs the URL, the key and the webhook', async () => {
    await assert.rejects(
      syncDiscord({ url: URL_, key: '', webhook: WEBHOOK }),
      /usage: cockpit-discord\.mjs/,
    )
    await assert.rejects(syncDiscord({ url: '', key: 'k', webhook: WEBHOOK }), /usage/)
    await assert.rejects(syncDiscord({ url: URL_, key: 'k', webhook: '' }), /usage/)
  })
})
