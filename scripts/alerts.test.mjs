// Production's alerts (docs/specs/0020-production-deployment.md, Observing): the rules the cockpit
// module sends to Cockpit's rulers watch what the log agent collects, under the labels it sets,
// and each reaches the operators by mail through Cockpit's alert manager
// (docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md).
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse, parseAllDocuments } from 'yaml'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(ROOT, path), 'utf8')

const COCKPIT = 'infra/modules/cockpit'
const ADDONS = 'infra/modules/cluster-addons'
const env = parse(read('infra/live/production/env.yaml'))
const devEnv = parse(read('infra/live/dev/env.yaml'))
const stack = read('infra/live/production/terragrunt.stack.hcl')
const cockpit = read(`${COCKPIT}/main.tf`)
const addons = read(`${ADDONS}/main.tf`)
const agent = read(`${ADDONS}/alloy.alloy`)

// The description of every alert: a line `name: value` for each of its labels but the problem
const DESCRIPTION =
  '{{ range $name, $label := $labels }}{{ if ne $name "problem" }}{{ $name }}: {{ $label }}\n{{ end }}{{ end }}'

/** The rule groups of one of the rulers, by the file each lies in. */
const groups = (kind) =>
  readdirSync(join(ROOT, COCKPIT, 'rules', kind))
    .filter((name) => name.endsWith('.yaml'))
    .map((name) => ({ file: name, ...parse(read(`${COCKPIT}/rules/${kind}/${name}`)) }))
const metricGroups = groups('metrics')
const logGroups = groups('logs')
const rules = (list) => list.flatMap((group) => group.rules.map((rule) => ({ group, ...rule })))
const metricRules = rules(metricGroups)
const logRules = rules(logGroups)

/** Each selector of a PromQL expression: the metric's name and its matchers. */
const selectors = (expr) =>
  [...expr.matchAll(/\b([a-zA-Z_:][\w:]*)\{([^}]*)\}/g)].map(([, name, matchers]) => ({
    name,
    matchers: Object.fromEntries(
      [...matchers.matchAll(/(\w+)\s*(=~|!~|!=|=)\s*"([^"]*)"/g)].map(([, label, op, value]) => [
        label,
        { op, value },
      ]),
    ),
  }))

/** The metrics the agent keeps of each job it scrapes, as the regex of its keep rule. */
const kept = new Map(
  [...agent.matchAll(/prometheus\.relabel "([\w-]+)" \{[\s\S]*?\n\}/g)].flatMap(([block]) => {
    const job = block.match(/target_label = "job"\s+replacement {2}= "([\w-]+)"/)?.[1]
    const keep = block.match(
      /action {8}= "keep"\s+source_labels = \["__name__"\]\s+regex {9}= "([^"]+)"/,
    )?.[1]
    return job && keep ? [[job, new RegExp(`^(?:${keep})$`)]] : []
  }),
)

/** Each branch of a rule: a problem, named by the label its label_replace sets. */
const branches = (rule) =>
  rule.expr.split(/ or (?=label_replace\()/).map((text) => ({
    rule,
    text,
    problem: text.match(/^label_replace\(.*, "problem", "([^"]+)", "", ""\)$/)?.[1],
  }))
const metricBranches = metricRules.flatMap(branches)
const logBranches = logRules.flatMap(branches)
/** The text of the branch of a problem. */
const branch = (problem) =>
  [...metricBranches, ...logBranches].find((each) => each.problem === problem)?.text ?? ''

describe("production's alert rules", () => {
  it('parse as rule groups, each within what a group of Cockpit holds', () => {
    assert.ok(metricGroups.length > 0)
    assert.ok(logGroups.length > 0)
    const names = [...metricGroups, ...logGroups].map((group) => group.name)
    assert.equal(new Set(names).size, names.length)
    for (const group of [...metricGroups, ...logGroups]) {
      assert.equal(group.file, `${group.name}.yaml`)
      assert.equal(group.interval, '1m', group.name)
      assert.ok(group.rules.length > 0 && group.rules.length <= 20, group.name)
    }
  })

  // Cockpit bills each rule by the day, whatever it watches
  // (docs/specs/0020-production-deployment.md, O5)
  it('hold every problem in a rule of each severity, and one of the logs', () => {
    assert.deepEqual(
      metricRules.map((rule) => [rule.alert, rule.labels.severity]),
      [
        ['ProductionDown', 'critical'],
        ['ProductionAtRisk', 'warning'],
      ],
    )
    assert.deepEqual(
      logRules.map((rule) => rule.alert),
      ['ProductionLogs'],
    )
  })

  it('name every problem in the label the mail shows', () => {
    const all = [...metricBranches, ...logBranches]
    for (const { rule, text, problem } of all) {
      assert.ok(problem, `${rule.alert}: ${text.slice(0, 80)}`)
    }
    const problems = all.map(({ problem }) => problem)
    assert.equal(new Set(problems).size, problems.length)
    assert.ok(problems.length >= 15)
  })

  it('wait, grade and explain every alert', () => {
    for (const rule of [...metricRules, ...logRules]) {
      assert.match(rule.alert, /^[A-Z][A-Za-z]+$/)
      assert.equal(rule.for, '1m', rule.alert)
      assert.ok(['critical', 'warning'].includes(rule.labels?.severity), rule.alert)
      assert.equal(rule.annotations?.summary, '{{ $labels.problem }}', rule.alert)
      // A line for each label of the alert but the problem, which the summary already says
      assert.equal(rule.annotations?.description, DESCRIPTION, rule.alert)
      assert.deepEqual(Object.keys(rule).sort(), [
        'alert',
        'annotations',
        'expr',
        'for',
        'group',
        'labels',
      ])
    }
  })

  // Scaleway's mail shows these four annotations under the alert, as its own alerts fill them: a
  // family and a product, the rule's name in words and what it watches, said once for every problem
  it("fill the mail's family, product, name and what the rule watches", () => {
    const names = []
    for (const rule of [...metricRules, ...logRules]) {
      const { family, product, display_name: name, display_description: what } = rule.annotations
      assert.equal(family, 'OPOS', rule.alert)
      assert.equal(product, 'Production', rule.alert)
      assert.match(name, /^Production \w/, rule.alert)
      assert.match(what, /^[A-Z].{40,}\.$/, rule.alert)
      assert.doesNotMatch(`${name} ${what}`, /\{\{/, rule.alert)
      names.push(name)
    }
    assert.equal(new Set(names).size, names.length)
  })

  // Scaleway's mail links "View on Cockpit" to https://<the alert's project_id
  // label>.dashboard.cockpit.scaleway.com followed by the dashboard_path annotation, a path; the
  // label is the rule's own, which an annotation's $labels never hold
  it("link each mail to the alerts firing in the project's Grafana", () => {
    for (const rule of [...metricRules, ...logRules]) {
      assert.equal(rule.labels.project_id, env.scaleway.project_id, rule.alert)
      assert.equal(
        rule.annotations.dashboard_path,
        '/alerting/list?search=state:firing',
        rule.alert,
      )
      assert.doesNotMatch(JSON.stringify(rule.annotations), /\$labels\.(severity|project_id)/)
    }
  })

  // The rule's for is shared by its branches: a branch that must hold a while counts its minutes
  it('hold a condition for each minute of the window it counts', () => {
    const windows = [
      ...metricBranches
        .map(({ text }) => text)
        .join(' ')
        .matchAll(/count_over_time\(\(.+?\)\[(\d+)m:1m\]\) >= (\d+)/g),
    ]
    assert.ok(windows.length >= 8)
    for (const [, minutes, count] of windows) assert.equal(count, minutes)
  })

  // The cluster's nodes and Supabase's both report node_* metrics: a selector without its job
  // would mix them
  it('name the job of every metric they read, one the agent scrapes and keeps the metric of', () => {
    assert.ok(kept.size >= 5)
    for (const rule of metricRules) {
      const found = selectors(rule.expr)
      assert.ok(found.length > 0, rule.alert)
      for (const { name, matchers } of found) {
        const job = matchers.job
        assert.ok(job, `${rule.alert}: ${name} names no job`)
        const jobs = job.op === '=' ? [job.value] : job.op === '=~' ? job.value.split('|') : []
        assert.ok(jobs.length > 0, `${rule.alert}: ${name}`)
        for (const each of jobs) {
          assert.ok(kept.has(each), `${rule.alert}: the agent scrapes no job ${each}`)
          assert.match(name, kept.get(each), `${rule.alert}: the agent drops ${name} of ${each}`)
        }
      }
    }
  })

  it('tell when a job the agent scrapes stops answering or stops arriving', () => {
    const stopped = branch('The metrics of a job stopped')
    for (const job of kept.keys()) {
      assert.ok(stopped.includes(`absent_over_time(up{job="${job}"}[10m])`), job)
    }
  })

  // docs/specs/0020-production-deployment.md, O2
  it('tell when the API is not ready, a container restarts over and over or Argo CD fails', () => {
    assert.match(branch('No replica of the API is ready'), /deployment="api"/)
    const restarts = branch('A container restarts over and over, or ran out of memory')
    assert.match(restarts, /kube_pod_container_status_restarts_total/)
    assert.match(restarts, /reason="OOMKilled"/)
    const argo = branch('Argo CD has not synced an application, or it is not healthy')
    assert.match(argo, /sync_status!="Synced"/)
    assert.match(argo, /health_status!~"Healthy\|Progressing"/)
    assert.match(
      branch('A node runs short of memory, disk or processes'),
      /condition=~"MemoryPressure\|DiskPressure\|PIDPressure"/,
    )
    assert.match(branch('A node is not ready'), /condition="Ready", status="true"\} == 0/)
  })

  // docs/specs/0020-production-deployment.md, B4: seven hours for the dumps, 25 for the archives
  it("tell when a backup is late, by the CronJobs' names in the manifests", () => {
    const late = branch('A backup is late')
    // A CronJob that never succeeded has no time of its last success: it counts from its creation
    for (const [cronJob, hours] of [
      ['backup', 7],
      ['backup-files', 25],
    ]) {
      const selector = `{job="kube-state-metrics", namespace="opos", cronjob="${cronJob}"}`
      assert.ok(
        late.includes(
          `time() - (kube_cronjob_status_last_successful_time${selector} or kube_cronjob_created${selector}) > ${hours} * 3600`,
        ),
        cronJob,
      )
    }
    const cronJobs = parseAllDocuments(read('infra/k8s/base/backup.yaml'))
      .map((doc) => doc.toJSON())
      .filter((resource) => resource?.kind === 'CronJob')
      .map((resource) => resource.metadata.name)
    assert.deepEqual(cronJobs.sort(), ['backup', 'backup-files'])
  })

  // docs/specs/0020-production-deployment.md, O4
  it("tell Supabase's state: reached, its connections, its space and memory, its transactions", () => {
    const supabase = selectors(metricRules.map((rule) => rule.expr).join(' '))
      .filter(({ matchers }) => matchers.job?.value === 'supabase')
      .map(({ name }) => name)
    for (const name of [
      'up',
      'pg_up',
      'pg_stat_database_num_backends',
      'max_connections_connection_count',
      'pg_database_size_bytes',
      'node_filesystem_avail_bytes',
      'node_memory_MemAvailable_bytes',
      'pg_stat_activity_xact_runtime',
    ]) {
      assert.ok(supabase.includes(name), name)
    }
  })

  // Supavisor's session mode refuses a client past its pool, which only the API's logs tell
  it("tell from the API's logs when Supavisor or Postgres refuse a connection", () => {
    const refused = branch('Supavisor or Postgres refused a connection')
    const pattern = new RegExp(refused.match(/\|~ `\(\?i\)([^`]+)`/)[1], 'i')
    for (const line of [
      'error: (EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15',
      'Max client connections reached',
      'sorry, too many clients already',
      'remaining connection slots are reserved for roles with the SUPERUSER attribute',
    ]) {
      assert.match(line, pattern, line)
    }
    assert.match(refused, /\{namespace="opos"\}/)
  })

  it('read the logs by the labels the agent sets', () => {
    const labels = new Set([...agent.matchAll(/target_label {2}= "(\w+)"/g)].map((m) => m[1]))
    for (const { problem, text } of logBranches) {
      const used = [...text.matchAll(/\{(\w+)="[^"]*"\}/g)].map((m) => m[1])
      assert.ok(used.length > 0, problem)
      for (const label of used) assert.ok(labels.has(label), `${problem}: ${label}`)
    }
  })
})

describe("the rules' way to Cockpit", () => {
  const sync = cockpit.match(/resource "terraform_data" "rules" \{[\s\S]*?\n\}/)?.[0] ?? ''

  // The operator's key reaches neither a plan nor the state; every change of a file sends again
  it("send every group of each ruler with the operator's key whenever a file or a source changes", () => {
    assert.match(sync, /scaleway_cockpit_source\.metrics\.id/)
    assert.match(sync, /scaleway_cockpit_source\.logs\.id/)
    assert.match(sync, /fileset\("\$\{path\.module\}\/rules", "\*\*\/\*\.yaml"\)/)
    assert.match(sync, /SCW_SECRET_KEY = var\.operator_secret_key/)
    assert.match(sync, /scaleway_cockpit_source\.metrics\.url\} \/prometheus\/config\/v1\/rules /)
    assert.match(sync, /scaleway_cockpit_source\.logs\.url\} \/loki\/api\/v1\/rules /)
    assert.match(sync, /depends_on = \[scaleway_cockpit_alert_manager\.this\]/)
  })

  it('replace the namespace of the rules as a whole, so that a removed group goes too', () => {
    const script = read(`${COCKPIT}/rules.sh`)
    assert.match(script, /^set -eu$/m)
    assert.match(script, /-X DELETE/)
    assert.match(script, /200\|202\|204\|404\)/)
    assert.match(script, /-X POST/)
    assert.match(script, /X-Auth-Token: \$SCW_SECRET_KEY/)
    assert.doesNotMatch(script, /set -x/)
  })

  // Scaleway bills its own alerts as it bills a rule, and the rules above watch what they do
  it("turn none of Scaleway's own alerts on", () => {
    assert.deepEqual(env.cockpit.alert_products, [])
  })

  // A person's address stays out of the public repository: it is entered, as a secret is
  it("mail the operators' address and those entered into a secret, never one written here", () => {
    assert.equal(env.cockpit.alert_emails_secret, 'alert-emails')
    assert.ok(env.secrets.entered.includes('alert-emails'))
    assert.match(stack, /alert_emails_secret += local\.cockpit\.alert_emails_secret/)
    assert.match(
      read('infra/units/cockpit/terragrunt.hcl'),
      /alert_emails_secret += values\.alert_emails_secret/,
    )
    const entered = cockpit.match(
      /data "scaleway_secret_version" "alert_emails" \{[\s\S]*?\n\}/,
    )?.[0]
    assert.ok(entered)
    assert.match(entered, /secret_name = var\.alert_emails_secret/)
    // Cockpit's region is the cluster's; the secrets are in the project's, the provider's own
    assert.doesNotMatch(entered, /region/)
    assert.match(cockpit, /for_each = local\.alert_emails/)
    assert.match(cockpit, /alert_emails = distinct\(concat\(var\.alert_emails, /)
    for (const file of ['env.yaml', 'terragrunt.stack.hcl']) {
      const addresses =
        read(`infra/live/production/${file}`).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []
      for (const address of addresses) assert.match(address, /@opos\.land$/)
    }
  })

  // The webhook posts to the channel: it is entered, as a secret is, and reaches no plan
  it('send the critical alerts to the Discord webhook entered into a secret, after each change of the mail', () => {
    assert.equal(env.cockpit.discord_webhook_secret, 'alert-discord-webhook')
    assert.ok(env.secrets.entered.includes('alert-discord-webhook'))
    assert.match(stack, /discord_webhook_secret += local\.cockpit\.discord_webhook_secret/)
    const unit = read('infra/units/cockpit/terragrunt.hcl')
    assert.match(unit, /discord_webhook_secret += values\.discord_webhook_secret/)
    assert.match(unit, /scripts_dir += "\$\{get_repo_root\(\)\}\/scripts"/)
    const webhook = cockpit.match(/data "scaleway_secret_version" "discord" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(webhook)
    assert.match(webhook, /secret_name = var\.discord_webhook_secret/)
    assert.doesNotMatch(webhook, /region/)
    const sync = cockpit.match(/resource "terraform_data" "discord" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(sync)
    // Scaleway writes the configuration again when the contact points change, without Discord
    assert.match(sync, /scaleway_cockpit_alert_manager\.this\.id/)
    assert.match(sync, /sha256\(jsonencode\(local\.alert_emails\)\)/)
    assert.match(sync, /sha256\(data\.scaleway_secret_version\.discord\.data\)/)
    assert.match(sync, /filesha256\("\$\{var\.scripts_dir\}\/cockpit-discord\.mjs"\)/)
    assert.match(
      sync,
      /node \$\{var\.scripts_dir\}\/cockpit-discord\.mjs \$\{scaleway_cockpit_alert_manager\.this\.alert_manager_url\}/,
    )
    assert.match(sync, /SCW_SECRET_KEY += var\.operator_secret_key/)
    assert.match(
      sync,
      /DISCORD_WEBHOOK_URL += base64decode\(data\.scaleway_secret_version\.discord\.data\)/,
    )
    assert.match(sync, /depends_on = \[scaleway_cockpit_alert_manager\.this\]/)
  })
})

describe("the agent's metrics", () => {
  it('push to the metrics source with the token that writes logs and metrics alone', () => {
    const token = cockpit.match(/resource "scaleway_cockpit_token" "agent" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(token)
    const scopes = Object.fromEntries(
      [...token.matchAll(/(\w+) += (true|false)/g)].map(([, scope, on]) => [scope, on === 'true']),
    )
    assert.deepEqual(scopes, {
      write_logs: true,
      write_metrics: true,
      query_logs: false,
      query_metrics: false,
      setup_logs_rules: false,
      setup_metrics_rules: false,
      setup_alerts: false,
    })
    assert.match(agent, /url = sys\.env\("COCKPIT_METRICS_PUSH_URL"\)/)
    assert.match(stack, /metrics_push_url += dependency\.cockpit\.outputs\.metrics_push_url/)
  })

  it('probe every host of production at its public address, through the load balancer', () => {
    const hosts = stack.match(/probe_urls = \{[\s\S]*?\n {4}\}/)?.[0] ?? ''
    for (const [site, url] of [
      ['api', '"${local.url.api}/health"'],
      ['portal', 'local.url.portal'],
      ['panel', 'local.url.panel'],
      ['admin', 'local.url.admin'],
    ]) {
      assert.match(hosts, new RegExp(`${site} += ${url.replace(/[$.{}/]/g, '\\$&')}`), site)
    }
    assert.match(agent, /%\{ for site, url in probes ~\}/)
  })

  // Pods on the host's network would open the exporter's port on the node's public address
  it("read the nodes' memory and disk without the host's network or processes", () => {
    const exporter = addons.match(/resource "helm_release" "node_exporter" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(exporter)
    assert.match(exporter, /hostNetwork += false/)
    assert.match(exporter, /hostPID += false/)
  })

  it('read the objects of the cluster for the rules alone, never a secret or a config map', () => {
    const state = addons.match(/resource "helm_release" "kube_state_metrics" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(state)
    const collectors = JSON.parse(state.match(/collectors += (\[[^\]]*\])/)[1])
    assert.deepEqual(collectors, ['cronjobs', 'deployments', 'jobs', 'nodes', 'pods'])
  })

  // The agent reads its push URLs and token from the secret when it starts alone: a token Cockpit
  // replaced or a URL added must start it again, or it pushes nothing
  it('start the agent again when the secret it pushes with changes', () => {
    const alloy = addons.match(/resource "helm_release" "alloy" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(alloy)
    assert.match(alloy, /envFrom += \[\{ secretRef = \{ name = kubernetes_secret_v1\.alloy\./)
    assert.match(
      alloy,
      /controller = \{\s*type += "deployment"\s*replicas += 1\s*podAnnotations = \{\s*"checksum\/cockpit" = nonsensitive\(sha256\(jsonencode\(kubernetes_secret_v1\.alloy\.data\)\)\)\s*\}\s*\}/,
    )
  })

  it("scrape Argo CD's controller, whose metrics the chart then serves", () => {
    assert.match(addons, /controller = \{ metrics = \{ enabled = true \} \}/)
    assert.match(agent, /argo-cd-argocd-application-controller-metrics\.argocd\.svc:8082/)
  })

  // docs/adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md
  it("read Supabase's metrics with a key of their own, made for production alone", () => {
    assert.equal(env.supabase.metrics_key_secret, 'supabase-metrics-key')
    assert.equal(devEnv.supabase.metrics_key_secret, undefined)
    const supabase = read('infra/modules/supabase/main.tf')
    const key = supabase.match(/resource "supabase_apikey" "metrics" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(key)
    assert.match(key, /count += var\.metrics_key_secret == null \? 0 : 1/)
    assert.match(agent, /username = "service_role"/)
    assert.match(agent, /password = sys\.env\("SUPABASE_METRICS_KEY"\)/)
    assert.match(agent, /metrics_path {4}= "\/customer\/v1\/privileged\/metrics"/)
    assert.match(addons, /secret_name = var\.supabase_metrics_key_secret/)
  })

  it('scrape once a minute, the rate Supabase refreshes at', () => {
    const intervals = [...agent.matchAll(/scrape_interval = "(\w+)"/g)].map((m) => m[1])
    assert.ok(intervals.length >= 5)
    for (const interval of intervals) assert.equal(interval, '60s')
  })
})
