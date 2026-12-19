# Production deployment

- Status: Accepted
- Domain owner: the team: the deployment is part of the platform, not of a module
- Decisions: [0113](../adr/0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md),
  [0114](../adr/0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md),
  [0139](../adr/0139-back-up-the-uploaded-files-as-an-encrypted-archive-beside-the-dumps.md),
  [0115](../adr/0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md),
  [0119](../adr/0119-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md),
  [0120](../adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md),
  [0121](../adr/0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md),
  [0122](../adr/0122-write-the-records-of-opos-land-at-cloudflare-from-productions-opentofu.md),
  [0157](../adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md),
  [0191](../adr/0191-watch-production-from-outside-with-gatus-on-devs-k3s.md)
- Brief: [0003 Production hosting: Cloud Run against Kapsule](../briefs/0003-production-hosting.md)

## Goal

Production runs what Dev runs, for conventions and their attendees, at `opos.land`:

- the API, the portal with its head server, the panel and the admin application;
- their database and sign-in in a Supabase project of its own;
- the bucket of uploaded files, imgproxy and the mail.

It stays up when one machine is lost, keeps its own backups, and is released from `main` behind a
reviewer. Its infrastructure is code the operators apply, as Dev's is
([spec 0015 Deployment](0015-deployment.md)); its workloads are what Argo CD deploys from a released
commit.

## Business rules

Every rule is the team's. The rules of spec 0015 hold for production too, where those below do not
replace them: E2, E4, C2–C4, S1–S4, F1–F2 and K1–K4.

### Environment

| #   | Rule                                                                                                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Production is the Scaleway project `opos-land-production`. Its bucket of uploaded files lies in `production-opos-land-files` and its backups in `production-opos-land-backups`, each a project that holds it alone. All three are in `fr-par`.                                               |
| P2  | Production runs in a Kapsule cluster of its own, with the Mutualized control plane, on one pool of two nodes in the project's Private Network. A node takes no inbound connection on its public address.                                                                                     |
| P3  | The portal is at `opos.land`, the panel at `panel.opos.land`, the API at `api.opos.land` and the admin application at `admin.opos.land`, with no basic auth, behind one load balancer that passes the visitor's address by the PROXY protocol.                                               |
| P4  | Every service that answers a host, imgproxy and the head server run two replicas spread over the nodes, and a disruption budget keeps one of each running. Losing a node or rolling out a release leaves every host answering.                                                               |
| P5  | The records of `opos.land` are written by production's OpenTofu at Cloudflare, DNS only; certificates come from Let's Encrypt by the HTTP challenge.                                                                                                                                         |
| P6  | Production's Supabase project is Free, in `eu-central-1`, in an organisation of its own owned by its operators. Its database is reached through Supavisor's session mode, and every API process sizes its pools so that the replicas of a rollout stay within Supavisor's pool of each role. |
| P7  | Production sends its mail through Transactional Email from `opos.land`; nothing of it is caught.                                                                                                                                                                                             |
| P8  | The seed never runs on production, and production's data never leaves production but as the encrypted backups of B1–B5.                                                                                                                                                                      |

### Who changes what

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W1  | The infrastructure changes only through the deploy commands, from an operator's machine: the projects, the cluster and its pool, the cluster's add-ons with Argo CD among them, its root application and the settings of `env.yaml` in the cluster, the registry, the keys, the secrets, the buckets and the records. No workflow applies, and an agent never runs a command that applies, destroys or sets a secret. |
| W2  | What runs in OPOS's namespace is what `infra/k8s` describes at the commit `release/production` names, and Argo CD alone applies it. A change made there by hand is undone at the next sync.                                                                                                                                                                                                                           |
| W3  | A release is CI's. A push to `main` whose checks passed waits for a reviewer in the GitHub environment `production`. Its job then builds every image, pushes it to production's registry tagged with the commit, and writes the commit into `release/production`.                                                                                                                                                     |
| W4  | Before the workloads roll out, the release dumps the database (B1) and runs `db:roles`, `db:migrate` and `db:verify`; a failure stops the release, and the previous one keeps serving.                                                                                                                                                                                                                                |
| W5  | A migration keeps the release still running working. A change that removes or renames what that release reads ships in two releases.                                                                                                                                                                                                                                                                                  |
| W6  | A rollback writes an earlier released commit into `release/production`, behind the same reviewer; it leaves the schema as it is.                                                                                                                                                                                                                                                                                      |

### Secrets

| #   | Rule                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | The workloads read their values through External Secrets, whose key may only read the secrets of production's project and lies in a namespace that runs nothing else.                                                             |
| X2  | Each workload's Kubernetes secret holds only the values it uses: only the tools and the backup hold the `postgres` URL, only the API holds the bucket's key, and only the API and imgproxy hold imgproxy's key.                   |
| X3  | CI holds two things of production, both in the GitHub environment `production`, which admits `main` alone: the key that pushes to production's registry namespace and nothing else, and the right to update `release/production`. |
| X4  | The key that decrypts the backups is never in the cluster nor on Dev's server: the backup encrypts to a public recipient, and the operators keep the identity in Secret Manager and outside Scaleway.                             |
| X5  | Supabase's metrics are read with a secret key of their own, which the agent alone holds, so that it is revoked without the API's.                                                                                                 |

### Backups

| #   | Rule                                                                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Every six hours, and before every release, a job in the cluster writes an encrypted `pg_dump` of `public`, `auth` and `drizzle` into the backups bucket, with a key that writes objects there and cannot delete them.                                                  |
| B2  | The bucket keeps each dump and each archive of B5 three months. Dev's server pulls each new one with a key that only reads the bucket and keeps its copy three months, deleting none because the bucket did.                                                           |
| B3  | A restore drill runs monthly on a throwaway server, never on a developer's machine nor on Dev's, restores the newest dump and the newest archive of B5, and ends with `pnpm db:roles`, `pnpm db:verify`, a sign-in with a restored account and a restored file opened. |
| B4  | An alert reaches the operators when the newest dump is more than seven hours old, or the newest archive of B5 more than 25 hours.                                                                                                                                      |
| B5  | Once a day a job in the cluster copies the bucket of uploaded files with a key that only reads it, and writes an encrypted archive of it into the backups bucket with the key of B1.                                                                                   |

### Observing

| #   | Rule                                                                                                                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | The pods' logs go to Scaleway Cockpit in production's project, kept for a short time, and the metrics the alerts read beside them, by an agent that reads the pods, their logs and those metrics and nothing else.                                                                                                           |
| O2  | An alert reaches the operators by mail when the API is not ready, a host does not answer at its address or its certificate nears its end, a pod restarts over and over or runs out of memory, a node runs short of memory or disk, a job fails, a sync of Argo CD fails, a backup is late (B4) or the metrics stop arriving. |
| O3  | Every answer of the API and of the frontends names the released commit in `X-Opos-Commit`.                                                                                                                                                                                                                                   |
| O4  | An alert reaches the operators by mail when Supabase or its Postgres does not answer, Postgres holds most of the connections it allows, Supavisor or Postgres refuses a connection, the database nears the size of its plan, the project's disk or memory runs short, or a transaction runs over 15 minutes.                 |
| O5  | Cockpit bills each rule and each sample: three rules hold every alert, each naming its problem, and a fourth, the heartbeat of O7, alerts no one, Scaleway's own alerts stay off, and each metric pushed is one a rule reads.                                                                                                |
| O6  | A critical alert also reaches the operators' Discord channel, whose webhook is entered as a secret is.                                                                                                                                                                                                                       |
| O7  | Production is watched from outside Scaleway: a watcher on Dev probes its hosts and takes a heartbeat from Cockpit, alerting Discord when a host fails or the heartbeat stops, and Cockpit warns the operators by mail when the watcher does not answer.                                                                      |

## Shape

### Units of `infra/live/production`

| Unit             | Applied by    | Makes                                                                                                                                                                |
| ---------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared`         | administrator | the operators' group and its rights; the keys of SMTP, the bucket, the registry push, External Secrets and the backups, each into its secret                         |
| `secrets`        | operator      | a secret per name of `env.yaml`, and the generated values                                                                                                            |
| `files`          | operator      | the bucket of uploaded files                                                                                                                                         |
| `backups`        | operator      | the backups bucket: versioning, three months, no public access                                                                                                       |
| `mail`           | operator      | Transactional Email for `opos.land`, and the records it needs as an output                                                                                           |
| `dns`            | operator      | the records of `opos.land` at Cloudflare: the four hosts, the mail, `CAA`, the delegation of `dev`                                                                   |
| `supabase`       | operator      | Supabase Auth's settings in production's project, the API's secret key and the key of its metrics                                                                    |
| `registry`       | operator      | production's namespace of the Container Registry                                                                                                                     |
| `cluster`        | operator      | the Private Network, the Kapsule cluster and its pool                                                                                                                |
| `cockpit`        | operator      | the sources of the logs and the metrics, the token the agent pushes both with, the rules of the alerts, and their contact                                            |
| `cluster-addons` | operator      | the ingress controller at the load balancer's IP, cert-manager, External Secrets with its key, Argo CD, the agent of the logs and the metrics with its two exporters |
| `cluster-config` | operator      | OPOS's namespace and its `opos-environment` settings, External Secrets' store, the certificates' issuer, Argo CD's root application                                  |
| `github`         | operator      | the GitHub environment `production`, with its reviewer, the registry key and address                                                                                 |

The bootstrap of an environment whose zone is at Cloudflare makes the state's bucket and passphrase,
the files and backups projects, and registers no domain at Scaleway.

### What `infra/k8s` describes

| Part                           | Holds                                                                                                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base/`                        | the API, imgproxy, the portal, the panel, the admin application, the head server, their services, budgets, network policies and external secrets; the hooks and the backup |
| `overlays/production/`         | the hosts, the replicas, the resources and the secrets of production                                                                                                       |
| `release/production`, a branch | one file: the application of the released commit                                                                                                                           |

The workloads' variables are those of [compose.yaml](https://github.com/opos-land/opos/blob/da035bf7aba62e12c5bdff014ed7897df1fa8c44/infra/docker/compose.yaml), less Dev's
basic auth, seed and mail catcher.

### Workflows

| Workflow                  | Runs                                                                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `ci.yml`                  | on a push to `main` with its checks green, calls `_production-release.yml`                                 |
| `_production-release.yml` | in the environment `production`: builds and pushes the images, writes the commit into `release/production` |
| `release-production.yml`  | by hand on `main`: releases its head once CI's checks of its push passed, or an earlier released commit    |

## Tenant isolation and permissions

- No tenant is a part of the deployment. It keeps tenant isolation by handing the API only the
  runtime roles' URLs, never `postgres` (X2).
- The operators' rights in production's project add Kubernetes, the Container Registry, the Private
  Network and Cockpit to those of spec 0015.
- The keys of the running services: one sends mail, one reads, writes and deletes the objects of the
  files bucket, one only reads its objects for the backup, one writes objects of the backups bucket,
  one reads production's secrets, one pushes images, and one writes logs and metrics to Cockpit.
  None changes a setting. The key of Supabase's metrics may do what the API's may, as every secret
  key of Supabase may (X5).
- Argo CD reads the public repository with no credential and holds none of GitHub's.

## Tests

On every run, without signing in:

- `scripts/k8s.test.mjs`:
  - every variable compose gives a service, its workload gets too, less Dev's alone;
  - every secret an external secret reads is named in production's `env.yaml`;
  - the `postgres` URL reaches only the tools and the backup, the bucket's key only the API, and
    the files backup's read key only the archive of the uploaded files;
  - every image comes from production's registry, tagged with the release;
  - no Kubernetes secret is written in the manifests.
- `mise run infra:check`: the units of both environments valid, and every manifest of
  `infra/k8s/overlays/production` built and valid against the schemas of its kinds.
- `scripts/ci-shape.test.mjs`: the release job runs only in `production`, only on `main`, pins
  every action, and alone writes to the repository, to `release/production`.
- `scripts/deploy.test.mjs`: the bootstrap of a zone at Cloudflare, and the sign-in's kubeconfig.
- `scripts/backup.test.mjs`: the dump and the archive of the uploaded files upload only
  ciphertext, take no secret as an argument, and upload nothing when a step fails.
- `scripts/alerts.test.mjs`: every rule names the job of each metric it reads, the agent scrapes
  that job and keeps that metric, a rule tells when each job stops, the rules of O2, B4 and O4
  exist, and the agent's token only writes.
- `mise run infra:images`: the backup image builds and dumps against the local stack.

After the first deployment, by hand: the checks of [infra/README.md](../../infra/README.md), with
one node drained, a forged `X-Forwarded-For`, a sign-up mail, an image's variant, a dump and an archive of the
uploaded files in the bucket and on Dev's server, a restore drill, a test alert, and each metric a rule reads
present in Cockpit.

## Out of scope

- Staging, and Dev on Kubernetes (issue #149).
- A fixed outbound address for Przelewy24: production's accounts admit any address until one is
  needed, through a Public Gateway.
- A store of the rate limiter shared between the API's replicas.
- A CDN, Cloudflare's proxy, and limiting at the edge who reaches `admin.opos.land`.
- The upgrade of production's Supabase organisation to Pro
  ([0113](../adr/0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)).
