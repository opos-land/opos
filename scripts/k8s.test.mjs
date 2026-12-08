// The manifests Argo CD deploys into OPOS's namespace of production's cluster
// (docs/specs/0020-production-deployment.md): each workload gets what its service of the compose
// file gets, less what only Dev uses; each secret comes from production's Secret Manager through
// External Secrets, and the postgres URL and the bucket's key reach only what needs them; each
// image is a release's; the database steps run after a dump and before the workloads roll out.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse, parseAllDocuments } from 'yaml'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(ROOT, path), 'utf8')

const BASE = 'infra/k8s/base'
const OVERLAY = 'infra/k8s/overlays/production'
const manifests = (dir) =>
  readdirSync(join(ROOT, dir))
    .filter((name) => name.endsWith('.yaml') && name !== 'kustomization.yaml')
    .flatMap((name) => parseAllDocuments(read(join(dir, name))).map((doc) => doc.toJSON()))
    .filter(Boolean)

const resources = manifests(BASE)
const of = (kind) => resources.filter((resource) => resource.kind === kind)
const named = (kind, name) => {
  const found = of(kind).find((resource) => resource.metadata.name === name)
  assert.ok(found, `${kind} ${name}`)
  return found
}

const env = parse(read('infra/live/production/env.yaml'))
const compose = parse(read('infra/docker/compose.yaml')).services
const stack = read('infra/live/production/terragrunt.stack.hcl')

/** The pod template of a Deployment, a Job or a CronJob. */
const podOf = (resource) =>
  resource.kind === 'CronJob' ? resource.spec.jobTemplate.spec.template : resource.spec.template
const containerOf = (resource) => {
  const containers = podOf(resource).spec.containers
  assert.equal(containers.length, 1, resource.metadata.name)
  return containers[0]
}
const variables = (resource) =>
  new Map(containerOf(resource).env.map((entry) => [entry.name, entry]))

/** The workload of each service of the compose file, by its kind and name. */
const WORKLOADS = {
  api: ['Deployment', 'api'],
  imgproxy: ['Deployment', 'imgproxy'],
  portal: ['Deployment', 'portal'],
  panel: ['Deployment', 'panel'],
  admin: ['Deployment', 'admin'],
  'portal-head': ['Deployment', 'portal-head'],
  tools: ['Job', 'database-steps'],
}
const workloads = () =>
  Object.entries(WORKLOADS).map(([service, [kind, name]]) => [service, named(kind, name)])

// What only Dev's compose file gives: basic auth in front of the frontends, and the seed with what
// it reaches, which the seed of production never runs (docs/specs/0020-production-deployment.md, P8)
const DEV_ONLY = {
  tools: [
    'OPOS_SEED',
    'SUPABASE_URL',
    'SUPABASE_SECRET_KEY',
    'PAYMENT_CREDENTIALS_KEY',
    'S3_ENDPOINT',
    'S3_REGION',
    'S3_BUCKET',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY',
  ],
  portal: ['BASIC_AUTH_USER', 'BASIC_AUTH_PASSWORD'],
  panel: ['BASIC_AUTH_USER', 'BASIC_AUTH_PASSWORD'],
  admin: ['BASIC_AUTH_USER', 'BASIC_AUTH_PASSWORD'],
}

/** Every value Secret Manager holds in production, by name: env.yaml's, and those the units make. */
const SECRET_NAMES = new Set([
  ...env.secrets.entered,
  ...Object.keys(env.secrets.generated),
  env.mail.smtp_secret,
  env.files.key_secret,
  env.supabase.secret_key_secret,
  env.registry.pull_secret,
  env.backups.write_secret,
  env.backups.files_read_secret,
])

/** The Secret Manager names an ExternalSecret reads, by the Kubernetes secret it makes. */
const remoteNames = new Map(
  of('ExternalSecret').map((external) => [
    external.spec.target.name,
    external.spec.data.map(({ remoteRef }) => remoteRef.key.replace(/^name:/, '')),
  ]),
)

/** The Kubernetes secrets a workload's container reads, whatever the variable. */
const secretsOf = (resource) =>
  new Set(
    containerOf(resource)
      .env.map((entry) => entry.valueFrom?.secretKeyRef?.name)
      .filter(Boolean),
  )

describe('the manifests of production', () => {
  it("give each workload every variable its service of the compose file gets, less Dev's alone", () => {
    for (const [service, resource] of workloads()) {
      const given = variables(resource)
      for (const name of Object.keys(compose[service].environment ?? {})) {
        if (DEV_ONLY[service]?.includes(name)) {
          assert.ok(!given.has(name), `${service} gets Dev's ${name}`)
        } else {
          assert.ok(given.has(name), `${service} lacks ${name}`)
        }
      }
    }
  })

  // Node sizes its heap from the memory it sees, and a process past the container's limit is
  // killed with every request it holds; past its heap it fails alone and the pod restarts it.
  it("size the API's heap below its memory limit, with room for what lives off the heap", () => {
    const api = containerOf(named('Deployment', 'api'))
    const heap = /--max-old-space-size=(\d+)/.exec(
      variables(named('Deployment', 'api')).get('NODE_OPTIONS')?.value ?? '',
    )
    const limit = /^(\d+)Mi$/.exec(api.resources.limits.memory)
    assert.ok(heap, 'the API names no heap size')
    assert.ok(limit, 'the API names no memory limit in Mi')
    assert.ok(Number(heap[1]) <= (Number(limit[1]) * 2) / 3, `${heap[1]} MiB of ${limit[1]} Mi`)
  })

  it('name the released commit in each answer of the API and the frontends', () => {
    for (const service of ['api', 'portal', 'panel', 'admin']) {
      const commit = variables(named(...WORKLOADS[service])).get('SOURCE_COMMIT')
      assert.deepEqual(
        commit?.valueFrom?.fieldRef,
        { fieldPath: "metadata.annotations['opos.land/commit']" },
        service,
      )
    }
  })

  // A decode of a large source takes a few hundred MB: imgproxy's workers must fit its memory, and
  // what waits beyond a short queue is refused rather than held.
  it("bound imgproxy's work at once to what its memory holds", () => {
    const given = variables(named('Deployment', 'imgproxy'))
    const workers = Number(given.get('IMGPROXY_WORKERS')?.value)
    const queue = Number(given.get('IMGPROXY_REQUESTS_QUEUE_SIZE')?.value)
    assert.ok(workers >= 1 && workers <= 2, `${workers} workers`)
    assert.ok(queue >= 1, `a queue of ${queue}`)
  })

  it('run imgproxy at the image and with the settings of the compose file', () => {
    const imgproxy = named('Deployment', 'imgproxy')
    assert.equal(containerOf(imgproxy).image, compose.imgproxy.image)
    const given = variables(imgproxy)
    for (const [name, value] of Object.entries(compose.imgproxy.environment)) {
      if (!String(value).includes('${')) assert.equal(given.get(name)?.value, String(value), name)
    }
  })

  it('run every other workload from an image of the release, named and tagged by the release', () => {
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      if (resource.metadata.name === 'imgproxy') continue
      assert.match(containerOf(resource).image, /^opos-[a-z-]+$/, resource.metadata.name)
    }
  })

  it('write no secret: every one comes from Secret Manager through External Secrets', () => {
    assert.deepEqual(of('Secret'), [])
    for (const external of of('ExternalSecret')) {
      assert.deepEqual(external.spec.secretStoreRef, {
        kind: 'ClusterSecretStore',
        name: 'scaleway',
      })
      for (const { remoteRef } of external.spec.data) {
        assert.match(remoteRef.key, /^name:/, external.metadata.name)
        assert.ok(SECRET_NAMES.has(remoteRef.key.slice(5)), `${remoteRef.key} is in no env.yaml`)
      }
    }
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      for (const name of secretsOf(resource)) {
        assert.ok(
          remoteNames.has(name),
          `${resource.metadata.name} reads ${name}, which nothing makes`,
        )
      }
    }
  })

  // docs/specs/0020-production-deployment.md, X2
  it('hand the postgres password to the database steps and the backup alone', () => {
    const holders = [...remoteNames]
      .filter(([, names]) => names.includes('supabase-db-password'))
      .map(([secret]) => secret)
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      const holds = [...secretsOf(resource)].some((secret) => holders.includes(secret))
      assert.equal(
        holds,
        ['database-steps', 'backup', 'backup-before-release'].includes(resource.metadata.name),
        resource.metadata.name,
      )
    }
  })

  it("hand the bucket's key to the API alone, and imgproxy's key to the API and imgproxy alone", () => {
    const holding = (remote) =>
      [...of('Deployment'), ...of('Job'), ...of('CronJob')]
        .filter((resource) =>
          [...secretsOf(resource)].some((secret) => remoteNames.get(secret).includes(remote)),
        )
        .map((resource) => resource.metadata.name)
        .sort()
    assert.deepEqual(holding(env.files.key_secret), ['api'])
    assert.deepEqual(holding('imgproxy-key'), ['api', 'imgproxy'])
    assert.deepEqual(holding(env.backups.write_secret), [
      'backup',
      'backup-before-release',
      'backup-files',
    ])
    assert.deepEqual(holding(env.backups.files_read_secret), ['backup-files'])
  })

  it('read every plain setting from the settings the cluster-config unit writes', () => {
    const settings = new Set(
      [...stack.match(/settings = \{([\s\S]*?)\n {6}\}/)[1].matchAll(/^ {8}([A-Z0-9_]+) +=/gm)].map(
        (match) => match[1],
      ),
    )
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      for (const entry of containerOf(resource).env) {
        const ref = entry.valueFrom?.configMapKeyRef
        if (!ref) continue
        assert.equal(ref.name, 'opos-environment', entry.name)
        assert.ok(
          settings.has(ref.key),
          `${resource.metadata.name} reads ${ref.key}, which no setting holds`,
        )
      }
    }
  })

  // docs/specs/0020-production-deployment.md, P4
  it('keep each Deployment in two replicas, one on each node, one of them through a disruption', () => {
    const overlay = parse(read(`${OVERLAY}/kustomization.yaml`))
    for (const deployment of of('Deployment')) {
      const { name } = deployment.metadata
      const replicas = overlay.replicas.find((entry) => entry.name === name)
      assert.equal(replicas?.count, 2, name)
      const [spread] = podOf(deployment).spec.topologySpreadConstraints
      assert.equal(spread.topologyKey, 'kubernetes.io/hostname', name)
      const budget = of('PodDisruptionBudget').find((pdb) => pdb.metadata.name === name)
      assert.equal(budget?.spec.minAvailable, 1, name)
      assert.deepEqual(budget.spec.selector, deployment.spec.selector, name)
    }
  })

  it('run every container without root and without privileges', () => {
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      const pod = podOf(resource).spec.securityContext
      assert.equal(pod.runAsNonRoot, true, resource.metadata.name)
      assert.ok(Number.isInteger(pod.runAsUser), resource.metadata.name)
      const container = containerOf(resource).securityContext
      assert.equal(container.allowPrivilegeEscalation, false, resource.metadata.name)
      assert.deepEqual(container.capabilities, { drop: ['ALL'] }, resource.metadata.name)
    }
  })

  // docs/specs/0020-production-deployment.md, W4
  it('dump the database, then run the database steps, before the workloads roll out', () => {
    const wave = (resource) =>
      Number(resource.metadata.annotations?.['argocd.argoproj.io/sync-wave'] ?? 0)
    const backup = named('Job', 'backup-before-release')
    const steps = named('Job', 'database-steps')
    for (const job of [backup, steps]) {
      assert.equal(job.metadata.annotations['argocd.argoproj.io/hook'], 'Sync')
      assert.equal(job.spec.backoffLimit, 0, job.metadata.name)
    }
    assert.deepEqual(containerOf(backup).args, ['backup', 'release'])
    assert.deepEqual(containerOf(steps).args, ['tools', 'once'])
    for (const external of of('ExternalSecret')) assert.ok(wave(external) < wave(backup))
    assert.ok(wave(backup) < wave(steps))
    for (const deployment of of('Deployment')) assert.ok(wave(steps) < wave(deployment))
  })

  it('back up on the schedule of env.yaml', () => {
    const overlay = read(`${OVERLAY}/kustomization.yaml`)
    assert.ok(overlay.includes(`value: '${env.backups.schedule}'`))
    assert.deepEqual(containerOf(named('CronJob', 'backup')).args, ['backup'])
    assert.ok(overlay.includes(`value: '${env.backups.files_schedule}'`))
    assert.deepEqual(containerOf(named('CronJob', 'backup-files')).args, ['backup', 'files'])
  })

  // docs/specs/0020-production-deployment.md, B5: the files are copied into scratch space of a
  // bounded size, never the node's disk without a limit
  it('archive the uploaded files in scratch space of its own, of a bounded size', () => {
    const cronJob = named('CronJob', 'backup-files')
    const pod = podOf(cronJob).spec
    const [mount] = containerOf(cronJob).volumeMounts
    assert.equal(mount.mountPath, '/tmp')
    const volume = pod.volumes.find((entry) => entry.name === mount.name)
    assert.match(volume.emptyDir.sizeLimit, /^\d+Gi$/)
    assert.equal(
      containerOf(cronJob).resources.limits['ephemeral-storage'],
      volume.emptyDir.sizeLimit,
    )
  })

  it('route the hosts of env.yaml, each with its certificate', () => {
    const [ingress] = of('Ingress')
    const overlay = parse(read(`${OVERLAY}/kustomization.yaml`))
    const hosts = [env.dns.zone, ...env.dns.hosts.map((label) => `${label}.${env.dns.zone}`)]
    const patched = overlay.patches
      .flatMap((patch) => parse(patch.patch))
      .filter((operation) => operation.path.startsWith('/spec/rules/'))
      .map((operation) => operation.value)
    assert.deepEqual(patched.sort(), [...hosts].sort())
    assert.equal(ingress.metadata.annotations['cert-manager.io/cluster-issuer'], 'letsencrypt')
    assert.equal(ingress.spec.rules.length, hosts.length)
  })

  // docs/adr/0131-add-the-security-headers-of-every-host-at-productions-ingress-controller.md
  it('answer every host with the security headers the frontends send on their own', () => {
    const [ingress] = of('Ingress')
    const middleware = named('Middleware', 'security-headers')
    assert.equal(middleware.apiVersion, 'traefik.io/v1alpha1')
    assert.equal(
      ingress.metadata.annotations['traefik.ingress.kubernetes.io/router.middlewares'],
      `${env.deployment.namespace}-security-headers@kubernetescrd`,
    )
    // The ingress names the middleware: Argo CD applies it first, so no router goes without it
    const wave = (resource) =>
      Number(resource.metadata.annotations?.['argocd.argoproj.io/sync-wave'] ?? 0)
    assert.ok(wave(middleware) < wave(ingress))

    // The headers as Traefik writes them, each replacing the one the workload sent
    const headers = middleware.spec.headers
    const sent = Object.fromEntries(
      Object.entries({
        'Strict-Transport-Security': `max-age=${headers.stsSeconds}${headers.stsIncludeSubdomains ? '; includeSubDomains' : ''}${headers.stsPreload ? '; preload' : ''}`,
        'X-Frame-Options': headers.frameDeny ? 'DENY' : undefined,
        'X-Content-Type-Options': headers.contentTypeNosniff ? 'nosniff' : undefined,
        'Referrer-Policy': headers.referrerPolicy,
        'Permissions-Policy': headers.permissionsPolicy,
        ...headers.customResponseHeaders,
      }).filter(([, value]) => value),
    )
    assert.deepEqual(sent, {
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
    })
    // Express names itself on the API; the middleware takes that away
    assert.deepEqual(
      Object.entries(headers.customResponseHeaders).filter(([, value]) => value === ''),
      [['X-Powered-By', '']],
    )
    // The frontends' Caddyfile sends the same on Dev, where no such middleware stands before them
    const caddy = read('infra/docker/Caddyfile')
    for (const [name, value] of Object.entries(sent)) {
      const line = caddy.match(new RegExp(`^\\s*${name} (.+)$`, 'm'))?.[1]
      assert.equal(line?.replace(/^"(.*)"$/, '$1'), value, name)
    }
  })

  it('admit traffic to a workload only from what calls it', () => {
    const policies = of('NetworkPolicy')
    const deny = policies.find((policy) => policy.metadata.name === 'default-deny-ingress')
    assert.deepEqual(deny.spec, { podSelector: {}, policyTypes: ['Ingress'] })
    const from = (name) =>
      policies
        .filter(
          (policy) => policy.spec.podSelector.matchLabels?.['app.kubernetes.io/name'] === name,
        )
        .flatMap((policy) => policy.spec.ingress.flatMap((rule) => rule.from))
    assert.deepEqual(from('imgproxy'), [
      { podSelector: { matchLabels: { 'app.kubernetes.io/name': 'api' } } },
    ])
    assert.deepEqual(from('portal-head'), [
      { podSelector: { matchLabels: { 'app.kubernetes.io/name': 'portal' } } },
    ])
  })

  // Let's Encrypt asks each host for its token over http, which the ingress controller routes to
  // the solver cert-manager starts in OPOS's namespace beside the certificate
  it("admit the ingress controller to cert-manager's HTTP-01 solvers", () => {
    const solver = of('NetworkPolicy').filter(
      (policy) =>
        policy.spec.podSelector.matchLabels?.['acme.cert-manager.io/http01-solver'] === 'true',
    )
    assert.equal(solver.length, 1)
    assert.deepEqual(solver[0].spec.ingress, [
      {
        from: [
          { namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': 'traefik' } } },
        ],
        ports: [{ port: 8089 }],
      },
    ])
  })

  // An entry point's redirect outranks every router by default, the solvers' too: the token's
  // request then goes to https, where no router answers it
  it('redirect http to https below the routers of the solvers', () => {
    const addons = read('infra/modules/cluster-addons/main.tf')
    assert.match(
      addons,
      /entryPoint = \{ to = "websecure", scheme = "https", permanent = true, priority = 1 \}/,
    )
  })

  it('pull the images with the key that pulls alone', () => {
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      if (resource.metadata.name === 'imgproxy') continue
      assert.deepEqual(
        podOf(resource).spec.imagePullSecrets,
        [{ name: 'registry' }],
        resource.metadata.name,
      )
    }
    assert.deepEqual(remoteNames.get('registry'), [env.registry.pull_secret])
  })
})

// The log agent pushes to Cockpit's Loki where Scaleway keeps the cluster's own logs and alerts
describe("production's logs", () => {
  it("keep Cockpit's source, token and alerts in the cluster's region", () => {
    const unit = stack.match(/unit "cockpit" \{[\s\S]*?\n\}/)[0]
    assert.match(unit, /^ {4}region +=\s*local\.cluster\.region$/m)
    assert.match(read('infra/units/cockpit/terragrunt.hcl'), /^ {2}region +=\s*values\.region$/m)
  })

  // The source's push_url already ends with Loki's push path
  it("push to the source's push URL as the provider gives it", () => {
    const outputs = read('infra/modules/cockpit/outputs.tf')
    assert.match(outputs, /value += scaleway_cockpit_source\.logs\.push_url\n/)
    assert.doesNotMatch(outputs, /loki\/api\/v1\/push/)
  })

  const cockpit = read('infra/modules/cockpit/main.tf')

  // Grafana picks up Cockpit's sources and Scaleway's dashboards only on a sync
  it('sync the data sources into Grafana whenever a source or the alert manager is replaced', () => {
    const sync = cockpit.match(/resource "terraform_data" "grafana_sync" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(sync)
    assert.match(
      sync,
      /triggers_replace = \[\s*scaleway_cockpit_source\.logs\.id,\s*scaleway_cockpit_source\.metrics\.id,\s*scaleway_cockpit_alert_manager\.this\.id,?\s*\]/,
    )
    assert.match(
      sync,
      /command = "scw cockpit grafana sync-data-sources project-id=\$\{var\.project_id\}"/,
    )
  })

  // Scaleway names a product Kubernetes, LB, Cockpit: env.yaml writes them lowercase
  it("turn on Scaleway's alerts of the products env.yaml names, whatever their case", () => {
    assert.match(
      cockpit,
      /if contains\(\[for product in var\.alert_products : lower\(product\)\], lower\(alert\.product_name\)\)/,
    )
  })

  it("sign in to Grafana with the operator's key, which reaches neither a plan nor the state", () => {
    const variable = read('infra/modules/cockpit/variables.tf').match(
      /variable "operator_secret_key" \{[\s\S]*?\n\}/,
    )?.[0]
    assert.ok(variable)
    assert.match(variable, /ephemeral += true/)
    assert.match(variable, /sensitive += true/)
    const provider = read('infra/modules/cockpit/providers.tf')
    assert.match(provider, /auth += "anonymous"/)
    assert.match(provider, /"X-Auth-Token" = var\.operator_secret_key/)
  })

  /** The dashboard of the pods' logs, as the cockpit module fills its template. */
  const dashboard = JSON.parse(
    read('infra/modules/cockpit/pods-logs.json.tftpl').replaceAll(
      '${source}',
      'opos-production-pods',
    ),
  )
  const variableNames = dashboard.templating.list.map((variable) => variable.name)
  const queries = [
    ...dashboard.panels.flatMap((panel) => panel.targets.map((target) => target.expr)),
    ...dashboard.templating.list.map((variable) => variable.definition).filter(Boolean),
  ]

  it("show the pods' logs in a dashboard of the source alone, by the labels the agent sets", () => {
    assert.match(
      cockpit,
      /templatefile\("\$\{path\.module\}\/pods-logs\.json\.tftpl", \{\s*source = scaleway_cockpit_source\.logs\.name\s*\}\)/,
    )
    const source = dashboard.templating.list.find((variable) => variable.type === 'datasource')
    assert.deepEqual([source.query, source.regex], ['loki', '/opos-production-pods/'])
    const agent = read('infra/modules/cluster-addons/alloy.alloy')
    const labels = new Set(
      [...agent.matchAll(/target_label {2}= "(\w+)"/g)].map((match) => match[1]),
    )
    const used = new Set(
      queries.flatMap((query) => [...query.matchAll(/(\w+)=~/g)].map((m) => m[1])),
    )
    assert.ok(used.size > 0)
    for (const label of used) assert.ok(labels.has(label), label)
    for (const label of used) assert.ok(variableNames.includes(label), label)
  })

  // Loki's source reads a variable's query as { type, label, stream }, type 1 asking a label's
  // values: any other shape lists nothing, and the variable offers All alone
  it('list the values of each label the dashboard filters by, within the labels chosen before', () => {
    const labelValues = dashboard.templating.list.filter((variable) => variable.type === 'query')
    assert.ok(labelValues.length > 0)
    labelValues.forEach((variable, index) => {
      const { type, label, stream } = variable.query
      assert.deepEqual([type, label], [1, variable.name], variable.name)
      const before = labelValues.slice(0, index).map((earlier) => earlier.name)
      const filters = stream ? [...stream.matchAll(/(\w+)=~"\$(\w+)"/g)] : []
      assert.deepEqual(
        filters.map(([, name, value]) => [name, value]),
        before.map((name) => [name, name]),
        variable.name,
      )
      assert.equal(
        variable.definition,
        stream ? `label_values(${stream}, ${label})` : `label_values(${label})`,
      )
    })
  })

  // Argo CD's resource and application links open the dashboard on what they are shown beside
  it('link each pod, workload and the application in Argo CD to its logs in the dashboard', () => {
    const addons = read('infra/modules/cluster-addons/main.tf')
    const links = addons.match(/logs_links = \{[\s\S]*?\n {2}\}/)?.[0]
    assert.ok(links)
    const params = [...links.matchAll(/[?&]var-(\w+)=/g)].map((match) => match[1])
    assert.ok(params.length >= 9)
    for (const name of params) assert.ok(variableNames.includes(name), name)
    assert.match(addons, /"resource\.links" += yamlencode\(local\.logs_links\.resource\)/)
    assert.match(addons, /"application\.links" += yamlencode\(local\.logs_links\.application\)/)
    assert.match(stack, /logs_dashboard_url += dependency\.cockpit\.outputs\.logs_dashboard_url/)
  })
})

// Each application Argo CD applies is confined by a project of its own, and its default project
// admits nothing (docs/adr/0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md)
describe("Argo CD's projects", () => {
  const CONFIG = 'infra/modules/cluster-config'
  const config = read(`${CONFIG}/main.tf`)
  const SETTINGS = {
    namespace: 'opos',
    argo_cd_namespace: 'argocd',
    repository_url: 'https://github.com/opos-land/opos',
  }
  /** A project's file as the unit's templatefile renders it, with the settings above. */
  const project = (name) => {
    const text = read(`${CONFIG}/projects/${name}.yaml`).replace(/\$\{(\w+)\}/g, (_, key) => {
      assert.ok(key in SETTINGS, key)
      return SETTINGS[key]
    })
    const parsed = parse(text)
    assert.equal(parsed.kind, 'AppProject', name)
    assert.deepEqual(parsed.metadata, { name, namespace: 'argocd' }, name)
    return parsed.spec
  }
  /** The group of an apiVersion, '' for the core group. */
  const groupOf = (apiVersion) => (apiVersion.includes('/') ? apiVersion.split('/')[0] : '')
  const kinds = (list) => list.map(({ group, kind }) => `${group}/${kind}`).sort()

  it('make the projects of the files beside the unit, and no other', () => {
    assert.deepEqual(readdirSync(join(ROOT, CONFIG, 'projects')).sort(), [
      'default.yaml',
      'opos.yaml',
      'release.yaml',
    ])
    assert.match(
      config,
      /for_each = \{ for file in fileset\("\$\{path\.module\}\/projects", "\*\.yaml"\) : trimsuffix\(file, "\.yaml"\) => file \}/,
    )
    assert.match(config, /templatefile\("\$\{path\.module\}\/projects\/\$\{each\.value\}"/)
  })

  it('admit nothing through the default project, which Argo CD makes and the unit takes over', () => {
    const spec = project('default')
    assert.deepEqual(spec.sourceRepos, [])
    assert.deepEqual(spec.sourceNamespaces, [])
    assert.deepEqual(spec.destinations, [])
    assert.deepEqual(spec.clusterResourceWhitelist, [])
    assert.deepEqual(spec.namespaceResourceBlacklist, [{ group: '*', kind: '*' }])
    assert.match(
      config,
      /import \{\s+to += kubernetes_manifest\.project\["default"\]\s+id += "apiVersion=argoproj\.io\/v1alpha1,kind=AppProject,namespace=\$\{var\.argo_cd_namespace\},name=default"\s+\}/,
    )
    // Argo CD's server owns the fields it wrote when it made the project
    assert.match(config, /field_manager \{\s+force_conflicts = true\s+\}/)
  })

  it("let the root application write applications into Argo CD's namespace, and nothing else", () => {
    const spec = project('release')
    assert.deepEqual(spec.sourceRepos, [SETTINGS.repository_url])
    assert.deepEqual(spec.destinations, [
      { server: 'https://kubernetes.default.svc', namespace: 'argocd' },
    ])
    assert.deepEqual(spec.clusterResourceWhitelist, [])
    assert.deepEqual(kinds(spec.namespaceResourceWhitelist), ['argoproj.io/Application'])
    const root = config.match(/resource "kubernetes_manifest" "root" \{[\s\S]*?\n\}/)?.[0]
    assert.ok(root)
    assert.match(root, /project += "release"/)
  })

  it("let a release apply into OPOS's namespace the kinds its manifests hold, and nothing else", () => {
    const spec = project('opos')
    assert.deepEqual(spec.sourceRepos, [SETTINGS.repository_url])
    assert.deepEqual(spec.destinations, [
      { server: 'https://kubernetes.default.svc', namespace: 'opos' },
    ])
    assert.deepEqual(spec.clusterResourceWhitelist, [])
    const used = [...new Set(resources.map((r) => `${groupOf(r.apiVersion)}/${r.kind}`))].sort()
    assert.deepEqual(kinds(spec.namespaceResourceWhitelist), used)
    // Nothing a release applies grants rights or runs as another identity
    for (const kind of ['Role', 'RoleBinding', 'ServiceAccount', 'Secret']) {
      assert.ok(!used.some((entry) => entry.endsWith(`/${kind}`)), kind)
    }
  })
})
