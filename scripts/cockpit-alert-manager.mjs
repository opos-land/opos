// Adds two receivers of our own to Cockpit's alert manager: Discord, beside the mail, for the
// critical alerts, and the outside watcher, for the heartbeat alone. Reads the configuration of
// the alert manager, which Scaleway writes from its contact points, adds the receivers with the
// routes they need, and writes it back. The rest stays as Scaleway wrote it.
// Cockpit takes Mimir's configuration API at /api/v1/alerts of the alert manager's URL, signed in
// with a Scaleway key in X-Auth-Token, here the operator's own, as the rules are.
//
// Usage: node scripts/cockpit-alert-manager.mjs <alert manager URL>, with the operator's key in
// SCW_SECRET_KEY, the channel's webhook in DISCORD_WEBHOOK_URL, the watcher's address in
// WATCHER_URL and the heartbeat's token in HEARTBEAT_TOKEN. The cockpit unit runs it
// (docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md).
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'

export const RECEIVER = 'opos-discord'
export const HEARTBEAT_RECEIVER = 'opos-heartbeat'

// The watcher's endpoint for the heartbeat, an external endpoint of its group "production" named
// "cockpit-heartbeat", which infra/modules/watch/gatus.yaml holds. The heartbeat rule always
// fires, and this route repeats it about every two minutes, far inside the interval the watcher
// waits for: the alert manager stamps a notification when its post ends, so a repeat as long as
// the group interval skips every other flush
export const HEARTBEAT_PATH = '/api/v1/endpoints/production_cockpit-heartbeat/external'
export const HEARTBEAT_REPEAT_INTERVAL = '1m'

// One message for each group of alerts the alert manager sends, firing or resolved. One alert is
// titled by its problem and its message holds its labels, a line each; several are counted in the
// title and each listed with its problem. Either way the message links to Cockpit
const TITLE =
  '{{ if eq .Status "firing" }}Firing{{ else }}Resolved{{ end }}: ' +
  '{{ if eq (len .Alerts) 1 }}{{ (index .Alerts 0).Annotations.summary }}' +
  '{{ else }}{{ len .Alerts }} problems{{ end }}'
const MESSAGE =
  '{{ if eq (len .Alerts) 1 }}{{ (index .Alerts 0).Annotations.description }}' +
  '{{ else }}{{ range .Alerts }}**{{ .Annotations.summary }}**\n{{ .Annotations.description }}\n{{ end }}{{ end }}' +
  // The rules' dashboard_path is a path of the Grafana of the project the alert's label names, as
  // Scaleway's mail reads it
  '{{ with .CommonAnnotations.dashboard_path }}' +
  '[View on Cockpit](https://{{ $.CommonLabels.project_id }}.dashboard.cockpit.scaleway.com{{ . }})' +
  '{{ end }}'

/**
 * `config`, an alert manager's configuration, with the Discord receiver of `discord`, a webhook,
 * taking the critical alerts, the receiver of `heartbeat`, the watcher's `url` and `token`, taking
 * the heartbeat alone, and the default receiver still taking every other alert. Run again, it
 * gives the same.
 */
export function withReceivers(config, { discord, heartbeat }) {
  const route = config.route ?? {}
  if (!route.receiver) {
    throw new Error(
      "the alert manager's configuration has no default receiver: no mail would leave",
    )
  }
  const ours = (child) =>
    child.receiver === RECEIVER ||
    child.receiver === HEARTBEAT_RECEIVER ||
    (child.receiver === route.receiver && Object.keys(child).length === 1)
  return {
    ...config,
    receivers: [
      ...(config.receivers ?? []).filter(
        (receiver) => receiver.name !== RECEIVER && receiver.name !== HEARTBEAT_RECEIVER,
      ),
      {
        name: RECEIVER,
        discord_configs: [
          { webhook_url: discord, send_resolved: true, title: TITLE, message: MESSAGE },
        ],
      },
      {
        name: HEARTBEAT_RECEIVER,
        webhook_configs: [
          {
            // The token travels in a header, never in the address, which a log may keep
            url: `${heartbeat.url}${HEARTBEAT_PATH}?success=true`,
            send_resolved: false,
            http_config: { authorization: { type: 'Bearer', credentials: heartbeat.token } },
          },
        ],
      },
    ],
    route: {
      ...route,
      // A child route that matches ends the search unless it continues: the heartbeat's comes
      // first and does not, so neither Discord nor the mail hears it, and the last one mails every
      // alert, those Discord took among them
      routes: [
        {
          receiver: HEARTBEAT_RECEIVER,
          matchers: ['alertname="Heartbeat"'],
          group_by: ['alertname'],
          group_wait: '0s',
          group_interval: '1m',
          repeat_interval: HEARTBEAT_REPEAT_INTERVAL,
        },
        { receiver: RECEIVER, matchers: ['severity="critical"'], continue: true },
        ...(route.routes ?? []).filter((child) => !ours(child)),
        { receiver: route.receiver },
      ],
    },
  }
}

/** Adds Discord and the watcher to the configuration of the alert manager at `url`. */
export async function syncAlertManager({
  url,
  key,
  webhook,
  watcherUrl,
  heartbeatToken,
  fetch = globalThis.fetch,
  log = console.log,
}) {
  if (!url || !key || !webhook || !watcherUrl || !heartbeatToken) {
    throw new Error(
      'usage: cockpit-alert-manager.mjs <alert manager URL>, with SCW_SECRET_KEY, DISCORD_WEBHOOK_URL, WATCHER_URL and HEARTBEAT_TOKEN',
    )
  }
  const api = `${url}/api/v1/alerts`
  const headers = { 'X-Auth-Token': key }
  // An answer may quote the configuration back: neither secret ever reaches the terminal
  const answer = async (response) =>
    (await response.text()).replaceAll(webhook, '<webhook>').replaceAll(heartbeatToken, '<token>')

  const read = await fetch(api, { headers })
  if (!read.ok) throw new Error(`Reading ${api} answered ${read.status}: ${await answer(read)}`)
  const current = parse(await read.text()) ?? {}
  const config = parse(current.alertmanager_config ?? '') ?? {}

  const written = await fetch(api, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/yaml' },
    body: stringify({
      ...current,
      alertmanager_config: stringify(
        withReceivers(config, {
          discord: webhook,
          heartbeat: { url: watcherUrl, token: heartbeatToken },
        }),
      ),
    }),
  })
  if (!written.ok) {
    throw new Error(`Writing ${api} answered ${written.status}: ${await answer(written)}`)
  }
  log(`The critical alerts reach Discord and the heartbeat the watcher, through ${url}`)
}

/* node:coverage ignore next 12 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  syncAlertManager({
    url: process.argv[2],
    key: process.env.SCW_SECRET_KEY,
    webhook: process.env.DISCORD_WEBHOOK_URL,
    watcherUrl: process.env.WATCHER_URL,
    heartbeatToken: process.env.HEARTBEAT_TOKEN,
  }).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
