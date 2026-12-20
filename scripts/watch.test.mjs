// The outside watcher (docs/adr/0192-watch-production-from-outside-with-gatus-on-devs-k3s.md): Gatus
// in Dev's cluster probes production's hosts from another provider and takes the heartbeat that
// production's Cockpit pushes through its alert manager. Everything it does is in one YAML file the
// module mounts, so these tests read that file against production's settings, the script that
// pushes the heartbeat and the module's Ingress and Deployment.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(ROOT, path), 'utf8')

const MODULE = 'infra/modules/watch'
const gatus = parse(read(`${MODULE}/gatus.yaml`))
const main = read(`${MODULE}/main.tf`)
const production = parse(read('infra/live/production/env.yaml'))
const dev = parse(read('infra/live/dev/env.yaml'))
const devStack = read('infra/live/dev/terragrunt.stack.hcl')
const unitFile = read('infra/units/watch/terragrunt.hcl')
const variables = read(`${MODULE}/variables.tf`)
const block = (text, header) => text.match(new RegExp(`${header} \\{[\\s\\S]*?\\n\\}`))?.[0] ?? ''

const zone = production.dns.zone
// The apex and the hosts under it, as production's records name them
const names = [zone, ...production.dns.hosts.map((host) => `${host}.${zone}`)]
// The API is probed at its readiness check, as Alloy's probes do
const targets = names.map((name) =>
  name.startsWith('api.') ? `https://${name}/health` : `https://${name}`,
)

const minutes = (duration) => {
  const [, count, unit] = String(duration).match(/^(\d+)([smh])$/) ?? []
  assert.ok(count, `a duration in whole seconds, minutes or hours: ${duration}`)
  return Number(count) * { s: 1 / 60, m: 1, h: 60 }[unit]
}

const http = gatus.endpoints.filter((endpoint) => endpoint.url.startsWith('https://'))
const dns = gatus.endpoints.filter((endpoint) => endpoint.dns)
const external = gatus['external-endpoints']

describe('the watcher probes production from outside', () => {
  it('asks every host of production over https, as Alloy does', () => {
    assert.deepEqual(http.map((endpoint) => endpoint.url).sort(), [...targets].sort())
  })

  it('checks status, response time and the certificate of each host every minute', () => {
    for (const endpoint of http) {
      assert.equal(endpoint.interval, '1m', endpoint.url)
      assert.deepEqual(
        endpoint.conditions,
        ['[STATUS] == 200', '[RESPONSE_TIME] < 3000', '[CERTIFICATE_EXPIRATION] > 336h'],
        endpoint.url,
      )
    }
  })

  it("asks Cloudflare's authoritative servers for each name's A record every minute", () => {
    assert.deepEqual(dns.map((endpoint) => endpoint.dns['query-name']).sort(), [...names].sort())
    for (const endpoint of dns) {
      const where = endpoint.dns['query-name']
      assert.equal(endpoint.dns['query-type'], 'A', where)
      assert.match(endpoint.url, /^[a-z]+\.ns\.cloudflare\.com$/, where)
      assert.equal(endpoint.interval, '1m', where)
      assert.deepEqual(
        endpoint.conditions,
        ['[DNS_RCODE] == NOERROR', '[BODY] == pat(*.*.*.*)'],
        where,
      )
    }
  })

  it('names each endpoint once, so that no two share a key', () => {
    const keys = [...gatus.endpoints, ...external].map(
      (endpoint) => `${endpoint.group ?? ''}_${endpoint.name}`,
    )
    assert.equal(new Set(keys).size, keys.length)
  })
})

describe('the watcher tells the operators on Discord', () => {
  it('sends to the webhook the environment gives it, never one written in the file', () => {
    assert.equal(gatus.alerting.discord['webhook-url'], '${DISCORD_WEBHOOK_URL}')
    assert.doesNotMatch(read(`${MODULE}/gatus.yaml`), /discord(?:app)?\.com\/api\/webhooks/)
  })

  it('alerts on Discord from every endpoint, and tells when it recovers', () => {
    const all = [...gatus.endpoints, ...external]
    for (const endpoint of all) {
      assert.ok(
        endpoint.alerts?.some((alert) => alert.type === 'discord'),
        endpoint.name,
      )
    }
    const fallback = gatus.alerting.discord['default-alert']
    assert.equal(fallback['send-on-resolved'], true)
    assert.ok(fallback['failure-threshold'] > 1)
    assert.ok(fallback['success-threshold'] >= 1)
    assert.ok(fallback.description)
  })

  it('alerts on the first missed heartbeat, and the others after a few misses', () => {
    const [heartbeat] = external
    assert.equal(heartbeat.alerts[0]['failure-threshold'], 1)
    for (const endpoint of gatus.endpoints) {
      assert.equal(endpoint.alerts[0]['failure-threshold'] ?? null, null, endpoint.name)
    }
  })

  it('keeps its results in memory, with no volume to keep', () => {
    assert.equal(gatus.storage?.type ?? 'memory', 'memory')
    assert.doesNotMatch(main, /persistent_volume_claim/)
  })
})

describe("the watcher takes production's heartbeat", () => {
  it("holds one external endpoint whose push path is the one the alert manager's script posts to", async () => {
    assert.equal(external.length, 1)
    const [heartbeat] = external
    assert.equal(heartbeat.group, 'production')
    assert.equal(heartbeat.name, 'cockpit-heartbeat')
    const { HEARTBEAT_PATH } = await import('./cockpit-alert-manager.mjs')
    const key = `${heartbeat.group}_${heartbeat.name}`
    assert.equal(HEARTBEAT_PATH, `/api/v1/endpoints/${key}/external`)
  })

  it('opens only that path and the health check to the Internet', async () => {
    const { HEARTBEAT_PATH } = await import('./cockpit-alert-manager.mjs')
    const ingress = main.match(/resource "kubernetes_ingress_v1" "this" \{[\s\S]*?\n\}/)?.[0] ?? ''
    const paths = [...ingress.matchAll(/^\s*path\s+=\s+(.+)$/gm)].map((match) => match[1])
    assert.deepEqual(
      paths.sort(),
      ['"/health"', HEARTBEAT_PATH.replace(/^/, '"').concat('"')].sort(),
    )
    assert.equal(
      [...ingress.matchAll(/path_type\s+=\s+"(\w+)"/g)].every((match) => match[1] === 'Exact'),
      true,
    )
  })

  it('waits longer for a heartbeat than the alert manager takes to send one', async () => {
    const { HEARTBEAT_REPEAT_INTERVAL, withReceivers } = await import('./cockpit-alert-manager.mjs')
    const rule = parse(read('infra/modules/cockpit/rules/metrics/heartbeat.yaml')).rules[0]
    const [route] = withReceivers(
      { route: { receiver: 'default' }, receivers: [] },
      { discord: 'https://discord.example/webhook', heartbeat: { url: 'https://w', token: 't' } },
    ).route.routes
    // The alert manager stamps a notification when its post ends, so with a repeat as long as the
    // group interval it skips every other flush and posts every two intervals. Gatus checks on a
    // fixed grid of its interval, not from the last push, so a missed heartbeat fails the check
    // between one and two intervals after it: the interval is half the wait
    assert.ok(minutes(HEARTBEAT_REPEAT_INTERVAL) >= minutes(route.group_interval))
    assert.ok(
      minutes(external[0].heartbeat.interval) >
        2 * Math.max(minutes(route.group_interval), minutes(HEARTBEAT_REPEAT_INTERVAL)) +
          minutes(rule.for),
    )
    assert.ok(minutes(external[0].heartbeat.interval) <= 5)
  })

  it("is probed back by production's Cockpit at the host Dev's environment names", () => {
    const host = new URL(production.cockpit.watcher_url).host
    assert.equal(host, dev.watch.host)
    assert.match(host, new RegExp(`\\.${dev.dns.zone.replaceAll('.', '\\.')}$`))
  })
})

describe("the watcher's secrets", () => {
  it('every ${VAR} the file reads is an env of the Deployment, set from a Secret', () => {
    const used = new Set(
      read(`${MODULE}/gatus.yaml`)
        .match(/\$\{(\w+)\}/g)
        ?.map((v) => v.slice(2, -1)),
    )
    assert.deepEqual([...used].sort(), ['DISCORD_WEBHOOK_URL', 'HEARTBEAT_TOKEN'])
    for (const variable of used) {
      assert.match(
        main,
        new RegExp(`name = "${variable}"\\s+value_from \\{\\s+secret_key_ref \\{`),
        variable,
      )
    }
  })

  it('holds no secret inline: the token and the webhook are variables alone', () => {
    assert.equal(external[0].token, '${HEARTBEAT_TOKEN}')
    const text = read(`${MODULE}/gatus.yaml`)
    assert.doesNotMatch(text, /Bearer|token:\s+(?!\$\{)\S/i)
  })

  it('reads both from the names Dev enters, which the secrets unit holds', () => {
    assert.equal(dev.watch.heartbeat_token_secret, 'heartbeat-token')
    assert.equal(dev.watch.discord_webhook_secret, 'watch-discord-webhook')
    assert.ok(dev.secrets.entered.includes(dev.watch.heartbeat_token_secret))
    assert.ok(dev.secrets.entered.includes(dev.watch.discord_webhook_secret))
    assert.ok(production.secrets.generated['heartbeat-token'])
  })
})

describe("the watcher's image and unit", () => {
  it('pins the image by its digest, as the cache does', () => {
    assert.match(dev.watch.image, /^ghcr\.io\/twin\/gatus:v\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/)
  })

  it("is a unit of Dev's stack that waits for the secrets and the cluster's issuer", () => {
    const unit = devStack.match(/^unit "watch" \{\n[\s\S]*?\n\}$/m)?.[0] ?? ''
    assert.match(unit, /source += "\.\.\/\.\.\/units\/watch"/)
    assert.match(unit, /paths = \[unit\.secrets\.path, unit\.cluster-config\.path\]/)
    assert.match(devStack, /trimsuffix\(local\.watch\.host, "\.\$\{local\.site\}"\)/)
  })

  it('reads the namespace the managers make, and mounts the file at the path Gatus is told', () => {
    // The namespace is the module's own default, as the cache's is: the environment does not name it
    assert.equal(dev.watch.namespace, undefined)
    assert.match(
      read('infra/modules/watch/variables.tf'),
      /variable "namespace" \{[^}]*default\s+=\s+"watch"/,
    )
    const path = main.match(/name\s+=\s+"GATUS_CONFIG_PATH"\s+value\s+=\s+"([^"]+)"/)?.[1]
    assert.ok(path)
    assert.match(main, /file\("\$\{path\.module\}\/gatus\.yaml"\)/)
    assert.ok(path.endsWith('/gatus.yaml'))
    assert.match(main, new RegExp(`mount_path\\s+=\\s+"${path.replace(/\/gatus\.yaml$/, '')}"`))
  })
})

describe("the watcher's wiring", () => {
  it('reads each secret from the name its variable holds, not the other', () => {
    assert.match(
      block(main, 'data "scaleway_secret_version" "heartbeat_token"'),
      /secret_name\s+= var\.heartbeat_token_secret/,
    )
    assert.match(
      block(main, 'data "scaleway_secret_version" "discord_webhook"'),
      /secret_name\s+= var\.discord_webhook_secret/,
    )
    assert.match(
      main,
      /HEARTBEAT_TOKEN\s+= base64decode\(data\.scaleway_secret_version\.heartbeat_token\.data\)/,
    )
    assert.match(
      main,
      /DISCORD_WEBHOOK_URL\s+= base64decode\(data\.scaleway_secret_version\.discord_webhook\.data\)/,
    )
  })

  it('routes its host over https with the issuer, to the Service on the container port', () => {
    const ingress = block(main, 'resource "kubernetes_ingress_v1" "this"')
    assert.match(ingress, /rule \{\s+host = var\.host/)
    assert.match(ingress, /tls \{[\s\S]*?hosts\s+= \[var\.host\]/)
    assert.match(ingress, /"cert-manager\.io\/cluster-issuer"\s+= var\.issuer/)
    assert.match(ingress, /router\.entrypoints"\s+= "websecure"/)
    assert.match(ingress, /ingress_class_name = var\.ingress_class/)
    const port = main.match(/container_port\s+=\s+(\d+)/)?.[1]
    assert.equal(
      block(main, 'resource "kubernetes_service_v1" "this"').match(/\bport\s+= (\d+)/)?.[1],
      port,
    )
    assert.equal(port, '8080')
    // Both backends name the Service's port, which the Service names as the container's
    assert.equal([...ingress.matchAll(/port \{\s+name = "http"/g)].length, 2)
    assert.match(main, /target_port = "http"/)
    assert.match(main, /port\s+\{\s+name\s+= "http"\s+port\s+= 8080/)
  })

  it("probes Gatus at its health check, which the Ingress's path also routes", () => {
    const probes = [
      ...main.matchAll(/(?:readiness|liveness)_probe \{\s+http_get \{\s+path = "([^"]+)"/g),
    ]
    assert.equal(probes.length, 2)
    for (const [, path] of probes) assert.equal(path, '/health')
  })

  it('restarts when the config or a secret changes, and mounts the config it is built from', () => {
    const annotation =
      main.match(/"opos\.land\/config" = sha256\(join\(",", \[([\s\S]*?)\]\)\)/)?.[1] ?? ''
    assert.match(annotation, /file\("\$\{path\.module\}\/gatus\.yaml"\)/)
    assert.match(annotation, /heartbeat_token\.created_at/)
    assert.match(annotation, /discord_webhook\.created_at/)
    assert.match(
      main,
      /config_map \{\s+name = kubernetes_config_map_v1\.config\.metadata\[0\]\.name/,
    )
  })

  it('bounds what it takes from the shared cluster', () => {
    const container = block(main, 'container')
    assert.match(
      container,
      /resources \{[\s\S]*?requests[\s\S]*?cpu[\s\S]*?memory[\s\S]*?limits[\s\S]*?memory/,
    )
  })

  it('has its unit pass the module every variable it has, each from a value the stack gives', () => {
    const inputs = [
      ...unitFile.match(/inputs = \{([\s\S]*?)\n\}/)[1].matchAll(/^\s+(\w+)\s+= values\.(\w+)$/gm),
    ]
    assert.ok(inputs.length > 0)
    for (const [, name, value] of inputs) assert.equal(name, value)
    const passed = inputs.map(([, name]) => name).sort()
    // namespace and project_id and region come from the unit's includes or the module's default
    const required = [...variables.matchAll(/variable "(\w+)" \{(?:(?!\n\}\n)[\s\S])*?\n\}/g)]
      .filter(([text]) => !/default\s+=/.test(text))
      .map(([, name]) => name)
      .filter((name) => !['project_id', 'region'].includes(name))
      .sort()
    assert.deepEqual(passed, required)
    const unit = devStack.match(/^unit "watch" \{\n[\s\S]*?\n\}$/m)?.[0] ?? ''
    for (const name of passed) assert.match(unit, new RegExp(`\\b${name}\\s+= local\\.`))
  })
})

// Gatus rejects at start-up what it cannot read and ignores what it does not know, so a typo in a
// key leaves the watcher silent: every key of the file is one Gatus documents
describe("the watcher's file holds the keys Gatus documents", () => {
  const only = (value, allowed, where) => {
    assert.deepEqual(
      Object.keys(value).filter((key) => !allowed.includes(key)),
      [],
      where,
    )
  }
  const alertKeys = [
    'type',
    'description',
    'failure-threshold',
    'success-threshold',
    'send-on-resolved',
  ]

  it('at the top, in each endpoint, each alert and each external endpoint', () => {
    only(gatus, ['storage', 'alerting', 'endpoints', 'external-endpoints'], 'top')
    only(gatus.alerting, ['discord'], 'alerting')
    only(gatus.alerting.discord, ['webhook-url', 'default-alert'], 'discord')
    only(gatus.alerting.discord['default-alert'], alertKeys, 'default-alert')
    for (const endpoint of gatus.endpoints) {
      const where = `${endpoint.group}/${endpoint.name}`
      only(endpoint, ['name', 'group', 'url', 'interval', 'conditions', 'dns', 'alerts'], where)
      if (endpoint.dns) only(endpoint.dns, ['query-type', 'query-name'], where)
      for (const alert of endpoint.alerts) only(alert, alertKeys, where)
    }
    for (const endpoint of external) {
      only(endpoint, ['name', 'group', 'token', 'heartbeat', 'alerts'], endpoint.name)
      only(endpoint.heartbeat, ['interval'], endpoint.name)
      for (const alert of endpoint.alerts) only(alert, alertKeys, endpoint.name)
    }
  })

  it('with a condition of the form Gatus parses, and a host name for each DNS server', () => {
    for (const endpoint of gatus.endpoints) {
      for (const condition of endpoint.conditions) {
        assert.match(condition, /^\[[A-Z_]+\] (==|<|>|<=|>=|!=) \S/, condition)
      }
      if (endpoint.dns)
        assert.match(endpoint.url, /^[a-z.]+$/, 'a host name, with no port or scheme')
      else assert.match(endpoint.url, /^https:\/\/[a-z.]+(\/health)?$/)
    }
  })
})
