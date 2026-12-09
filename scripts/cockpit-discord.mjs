// Sends production's critical alerts to Discord beside the mail: reads the configuration of
// Cockpit's alert manager, which Scaleway writes from its contact points, adds a Discord receiver
// of its own with the routes it needs, and writes it back. The rest stays as Scaleway wrote it.
// Cockpit takes Mimir's configuration API at /api/v1/alerts of the alert manager's URL, signed in
// with a Scaleway key in X-Auth-Token, here the operator's own, as the rules are.
//
// Usage: node scripts/cockpit-discord.mjs <alert manager URL>, with the operator's key in
// SCW_SECRET_KEY and the channel's webhook in DISCORD_WEBHOOK_URL. The cockpit unit runs it.
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'

export const RECEIVER = 'opos-discord'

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
 * `config`, an alert manager's configuration, with the Discord receiver of `webhook` taking the
 * critical alerts and the default receiver still taking every alert. Run again, it gives the same.
 */
export function withDiscord(config, webhook) {
  const route = config.route ?? {}
  if (!route.receiver) {
    throw new Error(
      "the alert manager's configuration has no default receiver: no mail would leave",
    )
  }
  const ours = (child) =>
    child.receiver === RECEIVER ||
    (child.receiver === route.receiver && Object.keys(child).length === 1)
  return {
    ...config,
    receivers: [
      ...(config.receivers ?? []).filter((receiver) => receiver.name !== RECEIVER),
      {
        name: RECEIVER,
        discord_configs: [
          { webhook_url: webhook, send_resolved: true, title: TITLE, message: MESSAGE },
        ],
      },
    ],
    route: {
      ...route,
      // A child route that matches ends the search unless it continues: the last one mails every
      // alert, those Discord took among them
      routes: [
        { receiver: RECEIVER, matchers: ['severity="critical"'], continue: true },
        ...(route.routes ?? []).filter((child) => !ours(child)),
        { receiver: route.receiver },
      ],
    },
  }
}

/** Adds Discord to the configuration of the alert manager at `url`. */
export async function syncDiscord({
  url,
  key,
  webhook,
  fetch = globalThis.fetch,
  log = console.log,
}) {
  if (!url || !key || !webhook) {
    throw new Error(
      'usage: cockpit-discord.mjs <alert manager URL>, with SCW_SECRET_KEY and DISCORD_WEBHOOK_URL',
    )
  }
  const api = `${url}/api/v1/alerts`
  const headers = { 'X-Auth-Token': key }
  // An answer may quote the configuration back: the webhook never reaches the terminal
  const answer = async (response) => (await response.text()).replaceAll(webhook, '<webhook>')

  const read = await fetch(api, { headers })
  if (!read.ok) throw new Error(`Reading ${api} answered ${read.status}: ${await answer(read)}`)
  const current = parse(await read.text()) ?? {}
  const config = parse(current.alertmanager_config ?? '') ?? {}

  const written = await fetch(api, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/yaml' },
    body: stringify({ ...current, alertmanager_config: stringify(withDiscord(config, webhook)) }),
  })
  if (!written.ok) {
    throw new Error(`Writing ${api} answered ${written.status}: ${await answer(written)}`)
  }
  log(`The critical alerts reach Discord as well, through ${url}`)
}

/* node:coverage ignore next 10 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  syncDiscord({
    url: process.argv[2],
    key: process.env.SCW_SECRET_KEY,
    webhook: process.env.DISCORD_WEBHOOK_URL,
  }).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
