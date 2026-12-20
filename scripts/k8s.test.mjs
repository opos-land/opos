// The manifests Argo CD deploys into OPOS's namespace of an environment's cluster
// (docs/specs/0020-production-deployment.md): each secret comes from the environment's Secret
// Manager through External Secrets, and the postgres URL and the bucket's key reach only what needs
// them; each image is a release's; in production the database steps run after a dump and before the
// workloads roll out. Dev's overlay gives what only Dev uses, the seed, basic auth and the mail
// catcher, and leaves production's backups to production
// (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md).
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parse as parseHcl } from '@cdktf/hcl2json'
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
const local = parse(read('infra/local/compose.yaml')).services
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

/** The workloads that run an image pinned by its digest here, not one of the release. */
const PINNED = new Set(['imgproxy', 'errors'])

/** The workload of each part of a deployment, by its kind and name. */
const WORKLOADS = {
  api: ['Deployment', 'api'],
  imgproxy: ['Deployment', 'imgproxy'],
  portal: ['Deployment', 'portal'],
  panel: ['Deployment', 'panel'],
  admin: ['Deployment', 'admin'],
  'portal-head': ['Deployment', 'portal-head'],
  tools: ['Job', 'database-steps'],
}

// What only Dev's workloads get: basic auth in front of the frontends, and the seed with what it
// reaches, which production never runs (docs/specs/0020-production-deployment.md, P8)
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
  portal: ['BASIC_AUTH_PASSWORD'],
  panel: ['BASIC_AUTH_PASSWORD'],
  admin: ['BASIC_AUTH_PASSWORD'],
}

/** The names of the settings the cluster-config unit of a stack writes. */
const settingsOf = (text) =>
  new Set(
    [...text.match(/settings = \{([\s\S]*?)\n {6}\}/)[1].matchAll(/^ {8}([A-Z0-9_]+) +=/gm)].map(
      (match) => match[1],
    ),
  )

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

/** The operator's IAM allowlist must match the values the release actually uses. */
const assertSecretValueScope = (settings, environmentStack, namesByTarget) => {
  const names = [...new Set([...namesByTarget.values()].flat())].sort()
  assert.deepEqual(settings.external_secrets.workload_secret_names, names)
  const identity = environmentStack.match(/"external-secrets" = \{\n([\s\S]*?)\n {6}\}/)?.[1]
  assert.ok(identity, 'External Secrets service identity')
  assert.match(identity, /permission_sets += \["SecretManagerReadOnly"\]/)
  assert.match(
    identity,
    /secret_value_names += local\.env\.external_secrets\.workload_secret_names/,
  )
}

it("grant production's External Secrets identity access to workload values alone", () => {
  assertSecretValueScope(env, stack, remoteNames)
})

/** The Kubernetes secrets a workload's container reads, whatever the variable. */
const secretsOf = (resource) =>
  new Set(
    containerOf(resource)
      .env.map((entry) => entry.valueFrom?.secretKeyRef?.name)
      .filter(Boolean),
  )

describe('the manifests of production', () => {
  it("give no workload what only Dev's get", () => {
    for (const [service, [kind, name]] of Object.entries(WORKLOADS)) {
      const given = variables(named(kind, name))
      for (const variable of DEV_ONLY[service] ?? []) {
        assert.ok(!given.has(variable), `${service} gets Dev's ${variable}`)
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

  it('run imgproxy at the image and with the settings of the local stack', () => {
    const imgproxy = named('Deployment', 'imgproxy')
    assert.equal(containerOf(imgproxy).image, local.imgproxy.image)
    const given = variables(imgproxy)
    for (const [name, value] of Object.entries(local.imgproxy.environment)) {
      if (!String(value).includes('${')) assert.equal(given.get(name)?.value, String(value), name)
    }
  })

  it('run every other workload from an image of the release, named and tagged by the release', () => {
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      if (PINNED.has(resource.metadata.name)) continue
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
    const settings = settingsOf(stack)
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
      if (name === 'errors') continue
      const replicas = overlay.replicas.find((entry) => entry.name === name)
      assert.equal(replicas?.count, 2, name)
      const [spread] = podOf(deployment).spec.topologySpreadConstraints
      assert.equal(spread.topologyKey, 'kubernetes.io/hostname', name)
      const budget = of('PodDisruptionBudget').find((pdb) => pdb.metadata.name === name)
      assert.equal(budget?.spec.minAvailable, 1, name)
      assert.deepEqual(budget.spec.selector, deployment.spec.selector, name)
    }
  })

  it('enforce Restricted Pod Security on the operator-owned namespace', () => {
    const addons = read('infra/modules/cluster-addons/main.tf')
    const namespace = addons.match(
      /resource "kubernetes_namespace_v1" "opos" \{([\s\S]*?)\n\}/,
    )?.[1]
    assert.match(namespace ?? '', /"pod-security\.kubernetes\.io\/enforce"\s*= "restricted"/)
    const version = namespace?.match(
      /"pod-security\.kubernetes\.io\/enforce-version"\s*= "([^"]+)"/,
    )?.[1]
    assert.equal(version, `v${env.cluster.kubernetes_version}`)
  })

  it('keep every pod template free of host access and every container unprivileged', () => {
    const allowedVolumes = new Set([
      'configMap',
      'csi',
      'downwardAPI',
      'emptyDir',
      'ephemeral',
      'image',
      'persistentVolumeClaim',
      'projected',
      'secret',
    ])
    for (const resource of [...of('Deployment'), ...of('Job'), ...of('CronJob')]) {
      const spec = podOf(resource).spec
      const { name } = resource.metadata
      const pod = spec.securityContext ?? {}
      for (const field of ['hostNetwork', 'hostPID', 'hostIPC']) {
        assert.ok(!spec[field], `${name}: ${field}`)
      }
      assert.ok(!pod.windowsOptions?.hostProcess, name)
      for (const { name: volume, ...sources } of spec.volumes ?? []) {
        for (const source of Object.keys(sources)) {
          assert.ok(allowedVolumes.has(source), `${name}/${volume}: ${source}`)
        }
      }
      for (const container of [
        ...spec.containers,
        ...(spec.initContainers ?? []),
        ...(spec.ephemeralContainers ?? []),
      ]) {
        const id = `${name}/${container.name}`
        const context = container.securityContext ?? {}
        const uid = context.runAsUser ?? pod.runAsUser
        assert.equal(context.runAsNonRoot ?? pod.runAsNonRoot, true, id)
        assert.ok(Number.isInteger(uid) && uid > 0, id)
        assert.ok(!context.privileged && !context.windowsOptions?.hostProcess, id)
        assert.equal(context.allowPrivilegeEscalation, false, id)
        assert.deepEqual(context.capabilities, { drop: ['ALL'] }, id)
        assert.equal(context.seccompProfile?.type ?? pod.seccompProfile?.type, 'RuntimeDefault', id)
        assert.equal(context.procMount ?? 'Default', 'Default', id)
        for (const port of container.ports ?? []) {
          assert.ok(!port.hostPort && !port.hostIP, id)
        }
        for (const handler of [
          container.livenessProbe,
          container.readinessProbe,
          container.startupProbe,
          container.lifecycle?.postStart,
          container.lifecycle?.preStop,
        ]) {
          assert.ok(!handler?.httpGet?.host && !handler?.tcpSocket?.host, id)
        }
      }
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
      if (PINNED.has(resource.metadata.name)) continue
      assert.deepEqual(
        podOf(resource).spec.imagePullSecrets,
        [{ name: 'registry' }],
        resource.metadata.name,
      )
    }
    assert.deepEqual(remoteNames.get('registry'), [env.registry.pull_secret])
  })
})

describe('the manifests of Dev', () => {
  const DEV = 'infra/k8s/overlays/dev'
  const devEnv = parse(read('infra/live/dev/env.yaml'))
  const devStack = read('infra/live/dev/terragrunt.stack.hcl')
  const kustomization = parse(read(`${DEV}/kustomization.yaml`))
  const extra = manifests(DEV)
  const extraOf = (kind, name) => {
    const found = extra.find(
      (resource) => resource.kind === kind && resource.metadata.name === name,
    )
    assert.ok(found, `${kind} ${name}`)
    return found
  }
  /** The JSON patches of the targets whose name matches `name`, with the kinds they target. */
  const operations = (kind, name) =>
    kustomization.patches
      .filter(
        ({ target }) =>
          target?.kind === kind && target.name && new RegExp(`^${target.name}$`).test(name),
      )
      .flatMap((patch) => parse(patch.patch))
  /** The resources of the base the overlay deletes, as `kind/name`; a kind alone for every one. */
  const deleted = kustomization.patches
    .map(({ patch, target }) => ({ doc: parse(patch), target }))
    .filter(({ doc }) => doc.$patch === 'delete')
    .map(({ doc, target }) =>
      target?.name || !target ? `${doc.kind}/${doc.metadata.name}` : doc.kind,
    )
  const kept = resources.filter(
    (resource) =>
      !deleted.includes(resource.kind) &&
      !deleted.includes(`${resource.kind}/${resource.metadata.name}`),
  )
  const workloadsOf = (list) =>
    list.filter((r) => ['Deployment', 'Job', 'CronJob'].includes(r.kind))
  /** The variables a workload of the base is given in Dev: its own and the overlay's. */
  const devVariables = (resource) => {
    const added = operations(resource.kind, resource.metadata.name)
      .filter((operation) => operation.path === '/spec/template/spec/containers/0/env/-')
      .map((operation) => operation.value)
    return new Map([...containerOf(resource).env, ...added].map((entry) => [entry.name, entry]))
  }

  /** Every value Dev's Secret Manager holds, by name: env.yaml's, and those the units make. */
  const DEV_SECRETS = new Set([
    ...devEnv.secrets.entered,
    ...Object.keys(devEnv.secrets.generated),
    devEnv.mail.smtp_secret,
    devEnv.files.key_secret,
    devEnv.supabase.secret_key_secret,
    devEnv.registry.pull_secret,
  ])
  /** The remote names each Kubernetes secret is made of in Dev, the overlay's additions among them. */
  const devRemoteNames = new Map(
    [...kept, ...extra]
      .filter((resource) => resource.kind === 'ExternalSecret')
      .map((external) => [
        external.spec.target.name,
        [
          ...external.spec.data,
          ...operations('ExternalSecret', external.metadata.name)
            .filter((operation) => operation.path === '/spec/data/-')
            .map((operation) => operation.value),
        ].map(({ remoteRef }) => remoteRef.key.replace(/^name:/, '')),
      ]),
  )

  it("grant Dev's External Secrets identity access to workload values alone", () => {
    assertSecretValueScope(devEnv, devStack, devRemoteNames)
  })

  it('keep one replica of each Deployment on the one node, with no budget that stops it draining', () => {
    assert.equal(devEnv.cluster.kind, 'k3s')
    const replicas = Object.fromEntries(
      kustomization.replicas.map((entry) => [entry.name, entry.count]),
    )
    const deployments = of('Deployment').map((deployment) => deployment.metadata.name)
    assert.deepEqual(Object.keys(replicas).sort(), [...deployments].sort())
    for (const name of deployments) assert.equal(replicas[name], 1, name)
    assert.ok(deleted.includes('PodDisruptionBudget'))
    assert.deepEqual(
      kept.filter((resource) => resource.kind === 'PodDisruptionBudget'),
      [],
    )
  })

  it("read no secret Dev's Secret Manager lacks, and so leave production's backups to production", () => {
    for (const [secret, names] of devRemoteNames) {
      for (const name of names) assert.ok(DEV_SECRETS.has(name), `${secret} reads ${name}`)
    }
    for (const name of ['backup', 'backup-files', 'backup-before-release']) {
      assert.ok(!kept.some((resource) => resource.metadata.name === name), name)
    }
    for (const resource of [...workloadsOf(kept), ...workloadsOf(extra)]) {
      const read = [...devVariables(resource).values()]
        .map((entry) => entry.valueFrom?.secretKeyRef)
        .filter(Boolean)
      for (const { name, key } of read) {
        assert.ok(
          devRemoteNames.has(name),
          `${resource.metadata.name} reads ${name}, which nothing makes`,
        )
        const external = [...kept, ...extra].find(
          (candidate) => candidate.kind === 'ExternalSecret' && candidate.spec.target.name === name,
        )
        const keys = [
          ...Object.keys(external.spec.target.template.data),
          ...operations('ExternalSecret', external.metadata.name)
            .filter((operation) => operation.path.startsWith('/spec/target/template/data/'))
            .map((operation) => operation.path.split('/').at(-1)),
        ]
        assert.ok(keys.includes(key), `${resource.metadata.name} reads ${name}.${key}`)
      }
    }
  })

  it('give the database steps and the frontends what only Dev gives them, and nothing else', () => {
    for (const [service, [kind, name]] of Object.entries(WORKLOADS)) {
      const base = variables(named(kind, name))
      const added = [...devVariables(named(kind, name)).keys()].filter(
        (variable) => !base.has(variable),
      )
      assert.deepEqual(added.sort(), [...(DEV_ONLY[service] ?? [])].sort(), service)
    }
    const seed = devVariables(named('Job', 'database-steps')).get('OPOS_SEED')
    assert.equal(seed.value, 'true')
    assert.deepEqual(containerOf(named('Job', 'database-steps')).args, ['tools', 'once'])
    for (const service of ['portal', 'panel', 'admin']) {
      assert.deepEqual(
        devVariables(named(...WORKLOADS[service])).get('BASIC_AUTH_PASSWORD').valueFrom,
        { secretKeyRef: { name: 'basic-auth', key: 'BASIC_AUTH_PASSWORD' } },
        service,
      )
    }
    assert.deepEqual(devRemoteNames.get('basic-auth'), ['basic-auth-password'])
  })

  it("read every plain setting from the settings of Dev's cluster-config unit", () => {
    const settings = settingsOf(devStack)
    for (const resource of [...workloadsOf(kept), ...workloadsOf(extra)]) {
      for (const entry of devVariables(resource).values()) {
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

  it("route the hosts of Dev's zone, each with its record and certificate", () => {
    const zone = devEnv.dns.zone
    const hosts = operations('Ingress', 'opos')
      .filter((operation) => operation.path.startsWith('/spec/rules/'))
      .map((operation) => operation.value)
    assert.deepEqual(hosts, [zone, `panel.${zone}`, `api.${zone}`, `admin.${zone}`])
    const mail = extraOf('Ingress', 'mail')
    assert.deepEqual(
      mail.spec.rules.map((rule) => rule.host),
      [`mail.${zone}`],
    )
    assert.equal(mail.metadata.annotations['cert-manager.io/cluster-issuer'], 'letsencrypt')
    assert.equal(
      mail.metadata.annotations['traefik.ingress.kubernetes.io/router.middlewares'],
      'opos-security-headers@kubernetescrd',
    )
    const labels = devStack.match(/labels = \[([^\]]*)\]/)[1]
    for (const label of ['""', '"panel"', '"api"', '"admin"', '"mail"']) {
      assert.ok(labels.includes(label), label)
    }
  })

  it('send every mail to the catcher beside the API, and to no relay', () => {
    assert.match(devStack, /^ {8}SMTP_HOST += "mail"$/m)
    assert.match(devStack, /^ {8}SMTP_PORT += "1025"$/m)
    // Without a user the API sends without TLS (apps/api/src/modules/mail/smtp.ts)
    assert.match(devStack, /^ {8}SMTP_USER += ""$/m)
    const service = extraOf('Service', 'mail')
    assert.ok(service.spec.ports.some((port) => port.port === 1025))
    const catcher = containerOf(extraOf('Deployment', 'mail'))
    assert.match(catcher.image, /^axllent\/mailpit:v[\d.]+@sha256:[0-9a-f]{64}$/)
    assert.deepEqual(variables(extraOf('Deployment', 'mail')).get('MP_UI_AUTH').valueFrom, {
      secretKeyRef: { name: 'basic-auth', key: 'MP_UI_AUTH' },
    })
    const policy = extraOf('NetworkPolicy', 'mail-from-ingress-and-api')
    assert.deepEqual(policy.spec.ingress[1], {
      from: [{ podSelector: { matchLabels: { 'app.kubernetes.io/name': 'api' } } }],
      ports: [{ port: 1025 }],
    })
  })

  it('run the catcher without root and without privileges', () => {
    const catcher = extraOf('Deployment', 'mail')
    assert.equal(podOf(catcher).spec.securityContext.runAsNonRoot, true)
    assert.ok(Number.isInteger(podOf(catcher).spec.securityContext.runAsUser))
    assert.equal(containerOf(catcher).securityContext.allowPrivilegeEscalation, false)
    assert.deepEqual(containerOf(catcher).securityContext.capabilities, { drop: ['ALL'] })
  })

  // The cluster's add-ons and its Argo CD serve its other tenants too, installed by the repository
  // that manages the cluster (docs/adr/0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)
  it("install no chart in Dev's shared cluster, and write only External Secrets' key there", () => {
    assert.equal(devEnv.cluster.add_ons, 'shared')
    assert.equal(devEnv.cluster.charts, undefined)
    assert.doesNotMatch(devStack, /units\/cluster-addons"/)
    const tenant = devStack.match(/^unit "cluster-tenant" \{\n[\s\S]*?\n\}$/m)?.[0]
    assert.ok(tenant, 'unit cluster-tenant')
    assert.match(tenant, /source = "\.\.\/\.\.\/units\/cluster-tenant"/)
    assert.match(tenant, /argo_cd_namespace += local\.cluster\.argo_cd_namespace/)
    assert.match(tenant, /external_secrets_namespace += local\.cluster\.external_secrets_namespace/)
    const module = read('infra/modules/cluster-tenant/main.tf')
    assert.doesNotMatch(module, /helm_release/)
    const made = [...module.matchAll(/^resource "(\w+)" "(\w+)"/gm)].map((match) => match[1])
    assert.deepEqual(made, ['kubernetes_secret_v1'])
    assert.doesNotMatch(read('infra/units/cluster-tenant/terragrunt.hcl'), /generate "helm"/)
    // Its Argo CD's default project and its issuer are the cluster's own
    const config = devStack.match(/^unit "cluster-config" \{\n[\s\S]*?\n\}$/m)?.[0] ?? ''
    assert.match(config, /^ {4}argo_cd_shared += true$/m)
    assert.doesNotMatch(config, /acme_email/)
  })

  // The cluster's managers make OPOS's namespaces and keep them: the units read them alone
  it("make none of the namespaces of Dev's shared cluster, and read each one", () => {
    for (const module of ['cluster-tenant', 'turbo-cache', 'backups-pull', 'watch']) {
      const main = read(`infra/modules/${module}/main.tf`)
      assert.doesNotMatch(main, /^resource "kubernetes_namespace_v1"/m, module)
      assert.match(main, /^data "kubernetes_namespace_v1" "\w+" \{$/m, module)
    }
  })

  // The cluster's managers hold OPOS's namespaces to Pod Security's restricted level. Each pod runs
  // as its image's own user, who owns what its volume already holds: app in the cache's image,
  // rclone in the backup pull's
  it("keep the pods OPOS's units run in Dev's namespaces to the restricted level", async () => {
    const users = { 'turbo-cache': 1001, 'backups-pull': 1009, watch: 65534 }
    const allowedVolumes = new Set(['config_map', 'empty_dir', 'persistent_volume_claim', 'secret'])
    for (const [module, user] of Object.entries(users)) {
      const { resource } = await parseHcl('main.tf', read(`infra/modules/${module}/main.tf`))
      const deployments = Object.entries(resource.kubernetes_deployment_v1 ?? {})
      assert.ok(deployments.length, module)
      assert.deepEqual(
        Object.keys(resource).filter(
          (kind) =>
            kind !== 'kubernetes_deployment_v1' &&
            /^kubernetes_(pod|job|cron_job|daemon_set|stateful_set|replication_controller|deployment)/.test(
              kind,
            ),
        ),
        [],
        `${module}: a workload this test does not read`,
      )
      for (const [name, [deployment]] of deployments) {
        const id = `${module}/${name}`
        const spec = deployment.spec[0].template[0].spec[0]
        // A dynamic block lands where these checks do not look
        assert.ok(!spec.dynamic, `${id}: a dynamic block in the pod`)
        for (const field of ['host_network', 'host_pid', 'host_ipc']) {
          assert.ok(!spec[field], `${id}: ${field}`)
        }
        const pod = spec.security_context?.[0] ?? {}
        assert.equal(pod.run_as_non_root, true, `${id}: run_as_non_root`)
        assert.equal(pod.run_as_user, user, `${id}: run_as_user`)
        assert.equal(pod.run_as_group, user, `${id}: run_as_group`)
        assert.equal(pod.seccomp_profile?.[0]?.type, 'RuntimeDefault', `${id}: seccomp_profile`)
        for (const { name: volume, ...sources } of spec.volume ?? []) {
          for (const source of Object.keys(sources)) {
            assert.ok(allowedVolumes.has(source), `${id}/${volume}: ${source}`)
          }
        }
        for (const container of [...spec.container, ...(spec.init_container ?? [])]) {
          const context = container.security_context?.[0] ?? {}
          const where = `${id}/${container.name}`
          const dynamic = Object.keys(container.dynamic?.[0] ?? {})
          assert.deepEqual(
            dynamic.filter((block) => block !== 'env'),
            [],
            `${where}: a dynamic block`,
          )
          assert.ok(!context.privileged, `${where}: privileged`)
          assert.equal(context.allow_privilege_escalation, false, where)
          assert.deepEqual(context.capabilities, [{ drop: ['ALL'] }], where)
          assert.equal(context.run_as_user, undefined, `${where}: run_as_user`)
          // The provider writes false for a container's run_as_non_root it is not given, which
          // overrides the pod's true and fails the restricted level
          assert.equal(context.run_as_non_root, true, `${where}: run_as_non_root`)
          for (const port of container.port ?? []) {
            assert.ok(!port.host_port && !port.host_ip, where)
          }
        }
      }
    }
  })

  it("reach Dev's cluster at the API address and through the SSH port its managers name", () => {
    assert.match(String(devEnv.cluster.api_address), /^\d+\.\d+\.\d+\.\d+:6443$/)
    assert.ok(Number.isInteger(devEnv.cluster.ssh_port), 'cluster.ssh_port')
  })
})

// The log agent pushes to Cockpit's Loki where Scaleway keeps the cluster's own logs and alerts
// docs/adr/0193-track-errors-with-bugsink-in-the-cluster.md,
// docs/adr/0196-upload-the-frontends-source-maps-from-inside-the-cluster.md
describe('the error tracker', () => {
  const tracker = named('Deployment', 'errors')
  const pod = podOf(tracker).spec
  const [provision] = pod.initContainers
  const given = variables(tracker)
  const provisionGiven = new Map(provision.env.map((entry) => [entry.name, entry]))
  const kustomization = parse(read(`${BASE}/kustomization.yaml`))
  const devKustomization = parse(read('infra/k8s/overlays/dev/kustomization.yaml'))
  const devEnv = parse(read('infra/live/dev/env.yaml'))
  /** The projects the setup makes, by id, which the DSNs of the API name. */
  const projects = Object.fromEntries(
    [
      ...read(`${BASE}/errors/provision.py`)
        .match(/^PROJECTS = \{([^}]*)\}$/m)[1]
        .matchAll(/(\d+): '([a-z]+)'/g),
    ].map(([, id, name]) => [name, id]),
  )

  it('runs one pod of a pinned image, which leaves its volume before the next one mounts it', () => {
    const { image } = containerOf(tracker)
    assert.match(image, /^bugsink\/bugsink:[\d.]+@sha256:[0-9a-f]{64}$/)
    assert.equal(provision.image, image)
    assert.equal(tracker.spec.replicas, 1)
    assert.deepEqual(tracker.spec.strategy, { type: 'Recreate' })
    for (const overlay of [parse(read(`${OVERLAY}/kustomization.yaml`)), devKustomization]) {
      assert.equal(overlay.replicas.find((entry) => entry.name === 'errors')?.count, 1)
    }
    // A budget that keeps the one pod would stop its node from ever draining
    assert.ok(!of('PodDisruptionBudget').some((pdb) => pdb.metadata.name === 'errors'))
    assert.equal(pod.securityContext.runAsUser, 14237)
    assert.equal(pod.securityContext.fsGroup, 14237)
  })

  it('keeps its database on a volume Argo CD never deletes or prunes', () => {
    const claim = named('PersistentVolumeClaim', 'errors')
    assert.equal(
      claim.metadata.annotations['argocd.argoproj.io/sync-options'],
      'Delete=false,Prune=false',
    )
    assert.deepEqual(claim.spec.accessModes, ['ReadWriteOnce'])
    const data = pod.volumes.find((volume) => volume.persistentVolumeClaim)
    assert.equal(data.persistentVolumeClaim.claimName, 'errors')
    for (const container of [provision, containerOf(tracker)]) {
      assert.ok(
        container.volumeMounts.some(
          (mount) => mount.name === data.name && mount.mountPath === '/data',
        ),
        container.name,
      )
    }
  })

  it('sets itself up from its script and starts from its own, both made into a ConfigMap', () => {
    const generator = kustomization.configMapGenerator.find((entry) => entry.name === 'errors')
    assert.deepEqual(generator.files.sort(), [
      'errors/provision.py',
      'errors/retention.sh',
      'errors/start.sh',
    ])
    assert.match(
      provision.command.join(' '),
      /bugsink-manage migrate && bugsink-manage shell < \/opos\/provision\.py/,
    )
    assert.deepEqual(containerOf(tracker).command, ['sh', '/opos/start.sh'])
    const scripts = pod.volumes.find((volume) => volume.configMap?.name === 'errors')
    assert.ok(scripts)
    // The image's own start, with two web workers beside its two background workers
    const start = read(`${BASE}/errors/start.sh`)
    assert.match(start, /gunicorn --config gunicorn\.docker\.conf\.py [^\n]*--workers=2/)
    assert.equal(given.get('SNAPPEA_NUM_WORKERS')?.value, '2')
    assert.match(start, /'\|\|\|' bugsink-runsnappea '\|\|\|' sh \/opos\/retention\.sh/)
  })

  // One pass of the daily retention, as infra/docker/check.sh runs it on the pinned image, against
  // a bugsink-manage that writes down what it is asked and fails the call FAIL names
  const retentionPass = (fail = '') => {
    const dir = mkdtempSync(join(tmpdir(), 'opos-retention-'))
    try {
      writeFileSync(
        join(dir, 'bugsink-manage'),
        '#!/bin/sh\necho "$*" >> "$CALLS"\n[ "$*" != "$FAIL" ]\n',
        { mode: 0o755 },
      )
      const pass = spawnSync('sh', [join(ROOT, BASE, 'errors/retention.sh'), 'once'], {
        env: {
          PATH: `${dir}:${process.env.PATH}`,
          CALLS: join(dir, 'calls'),
          FAIL: fail,
          MAX_EVENT_AGE_DAYS: '14',
        },
        encoding: 'utf8',
        timeout: 10_000,
      })
      return { ...pass, calls: readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n') }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it('keeps events, the issues left without one and source maps 14 days', () => {
    assert.equal(given.get('MAX_EVENT_AGE_DAYS')?.value, '14')
    const pass = retentionPass()
    assert.equal(pass.status, 0, pass.stderr)
    // A vacuum with no task named runs every one but the issues left without an event, the old
    // events among them, at MAX_EVENT_AGE_DAYS
    assert.deepEqual(pass.calls, [
      'vacuum --file-max-days 14',
      'vacuum --orphaned-issues --orphaned-issue-max-days 14',
    ])
  })

  it('runs the rest of a pass when a part fails, and ends failing, naming the part', () => {
    const pass = retentionPass('vacuum --file-max-days 14')
    assert.equal(pass.status, 1)
    assert.equal(pass.calls.length, 2)
    assert.match(pass.stderr, /retention: vacuuming events and files failed/)
  })

  it('takes no one but its one account, and tells nobody of itself', () => {
    assert.equal(given.get('USER_REGISTRATION')?.value, 'CB_NOBODY')
    assert.equal(given.get('PHONEHOME')?.value, 'False')
    assert.equal(provisionGiven.get('ERRORS_ADMIN_EMAIL')?.value, env.operators.email)
    // Its mail goes through the API's relay: at most 60 an hour, whatever a stranger sends
    assert.equal(given.get('MAX_EMAILS_PER_HOUR')?.value, '60')
    // Alerts reach Discord alone of the hosts outside
    assert.equal(given.get('ALERTS_WEBHOOK_OUTBOUND_MODE')?.value, 'allowlist_only')
    assert.equal(given.get('ALERTS_WEBHOOK_ALLOW_LIST')?.value, 'discord.com')
  })

  it('answers the API and the upload of the maps alone, at no host', () => {
    const policies = of('NetworkPolicy').filter(
      (policy) => policy.spec.podSelector.matchLabels?.['app.kubernetes.io/name'] === 'errors',
    )
    assert.deepEqual(
      policies.flatMap((policy) => policy.spec.ingress),
      [
        {
          from: [
            { podSelector: { matchLabels: { 'app.kubernetes.io/name': 'api' } } },
            { podSelector: { matchLabels: { 'app.kubernetes.io/name': 'sourcemaps' } } },
          ],
          ports: [{ port: 8000 }],
        },
      ],
    )
    const backends = of('Ingress').flatMap((ingress) =>
      ingress.spec.rules.flatMap((rule) =>
        rule.http.paths.map((path) => path.backend.service.name),
      ),
    )
    assert.ok(!backends.includes('errors'))
    // The health checks ask as the port-forward does, a host Django admits
    for (const probe of [containerOf(tracker).readinessProbe, containerOf(tracker).livenessProbe]) {
      assert.deepEqual(probe.httpGet.httpHeaders, [{ name: 'Host', value: 'localhost' }])
    }
    assert.equal(given.get('ALLOWED_HOSTS')?.value, 'errors,localhost')
  })

  it("gives the API a project's DSN for itself and each frontend, from the key alone", () => {
    const api = variables(named('Deployment', 'api'))
    assert.deepEqual(api.get('ERRORS_KEY')?.valueFrom, {
      secretKeyRef: { name: 'api', key: 'ERRORS_KEY' },
    })
    assert.deepEqual(Object.keys(projects).sort(), ['admin', 'api', 'panel', 'portal'])
    for (const [name, id] of Object.entries(projects)) {
      assert.equal(
        api.get(`ERRORS_DSN_${name.toUpperCase()}`)?.value,
        `http://$(ERRORS_KEY)@errors:8000/${id}`,
        name,
      )
    }
    // The API's key is the tracker's, made the same way
    const external = named('ExternalSecret', 'api')
    const errors = named('ExternalSecret', 'errors')
    assert.equal(
      external.spec.target.template.data.ERRORS_KEY,
      errors.spec.target.template.data.ERRORS_KEY,
    )
    assert.equal(
      errors.spec.target.template.data.ERRORS_KEY,
      '{{ .errorsKey | sha256sum | trunc 32 }}',
    )
  })

  it('reads every secret it uses from Secret Manager, the webhook of the alerts where there is one', () => {
    for (const [, entry] of [...given, ...provisionGiven]) {
      const ref = entry.valueFrom?.secretKeyRef
      if (!ref) continue
      assert.ok(remoteNames.has(ref.name), `errors reads ${ref.name}, which nothing makes`)
      assert.equal(Boolean(ref.optional), ref.name === 'errors-discord', ref.name)
    }
    assert.deepEqual(remoteNames.get('errors-discord'), [env.cockpit.discord_webhook_secret])
    assert.ok(!given.has('ERRORS_DISCORD_WEBHOOK'), 'only the setup reads the webhook')
    // Dev has no channel of its own: its overlay leaves the webhook out
    const deleted = devKustomization.patches
      .map(({ patch }) => parse(patch))
      .filter((doc) => doc.$patch === 'delete')
      .map((doc) => `${doc.kind}/${doc.metadata.name}`)
    assert.ok(deleted.includes('ExternalSecret/errors-discord'))
    for (const name of [
      'errors-key',
      'errors-upload-token',
      'errors-read-token',
      'errors-secret-key',
      'errors-admin-password',
    ]) {
      assert.equal(env.secrets.generated[name], 1, name)
      assert.equal(devEnv.secrets.generated[name], 1, name)
    }
  })

  it('uploads the maps of each web image of the release after a sync, with a token that only uploads', () => {
    const job = named('Job', 'sourcemaps')
    assert.equal(job.metadata.annotations['argocd.argoproj.io/hook'], 'PostSync')
    assert.equal(
      job.metadata.annotations['argocd.argoproj.io/hook-delete-policy'],
      'BeforeHookCreation',
    )
    const spec = podOf(job).spec
    assert.equal(containerOf(job).image, 'opos-sourcemaps')
    assert.deepEqual(
      spec.initContainers.map((container) => container.image),
      ['opos-portal', 'opos-panel', 'opos-admin'],
    )
    for (const container of spec.initContainers) {
      const app = container.image.replace(/^opos-/, '')
      assert.match(
        container.command.join(' '),
        new RegExp(`/maps/assets/\\*\\.map /out/${app}/$`),
        app,
      )
    }
    const uploader = variables(job)
    assert.equal(uploader.get('SENTRY_URL')?.value, 'http://errors:8000')
    // The tracker sends the tool's chunks back to the address the tool reached it at
    assert.equal(given.get('UPLOAD_BASE_URL')?.value, uploader.get('SENTRY_URL').value)
    assert.deepEqual(uploader.get('SENTRY_AUTH_TOKEN')?.valueFrom, {
      secretKeyRef: { name: 'sourcemaps', key: 'ERRORS_UPLOAD_TOKEN' },
    })
    assert.deepEqual(remoteNames.get('sourcemaps'), ['errors-upload-token'])
  })
})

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
    assert.match(stack, /logs_push_url += dependency\.cockpit\.outputs\.logs_push_url/)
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
    release_branch: 'release/production',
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
      /projects = \{\s+for file in fileset\("\$\{path\.module\}\/projects", "\*\.yaml"\) : trimsuffix\(file, "\.yaml"\) => file\s+if !\(var\.argo_cd_shared && file == "default\.yaml"\)\s+\}/,
    )
    assert.match(config, /for_each = local\.projects$/m)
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
      /import \{\s+for_each = toset\(contains\(keys\(local\.projects\), "default"\) \? \["default"\] : \[\]\)\s+to += kubernetes_manifest\.project\[each\.value\]\s+id += "apiVersion=argoproj\.io\/v1alpha1,kind=AppProject,namespace=\$\{var\.argo_cd_namespace\},name=\$\{each\.value\}"\s+\}/,
    )
    // Production's Argo CD is OPOS's own; a shared one's default project serves other tenants
    assert.doesNotMatch(stack, /argo_cd_shared/)
    assert.match(
      read(`${CONFIG}/variables.tf`),
      /variable "argo_cd_shared" \{[\s\S]*?default += false/,
    )
    // Argo CD's server owns the fields it wrote when it made the project
    assert.match(config, /field_manager \{\s+force_conflicts = true\s+\}/)
  })

  // A shared cluster's issuer is the cluster's own, of the same name
  it("make the issuer of the hosts' certificates only where the cluster has none of its own", () => {
    const issuer = config.match(/resource "kubernetes_manifest" "issuer" \{[\s\S]*?\n\}/)?.[0]
    assert.match(issuer ?? '', /^ {2}count = var\.acme_email == null \? 0 : 1$/m)
    assert.match(issuer, /metadata += \{ name = "letsencrypt" \}/)
    assert.match(stack, /acme_email += local\.env\.operators\.email/)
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
    const all = [...resources, ...manifests('infra/k8s/overlays/dev')]
    // The ConfigMaps the base's generator makes
    const generated = parse(read(`${BASE}/kustomization.yaml`)).configMapGenerator?.length
      ? ['/ConfigMap']
      : []
    const used = [
      ...new Set([...all.map((r) => `${groupOf(r.apiVersion)}/${r.kind}`), ...generated]),
    ].sort()
    assert.deepEqual(kinds(spec.namespaceResourceWhitelist), used)
    // Nothing a release applies grants rights or runs as another identity
    for (const kind of ['Role', 'RoleBinding', 'ServiceAccount', 'Secret']) {
      assert.ok(!used.some((entry) => entry.endsWith(`/${kind}`)), kind)
    }
  })
})
