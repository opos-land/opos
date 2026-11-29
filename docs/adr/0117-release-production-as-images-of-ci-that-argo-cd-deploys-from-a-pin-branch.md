# 0117. Release production as images of CI that Argo CD deploys from a pin branch

- Status: Accepted
- Date: 2026-11-30

## Context

A push to `main` deploys production behind a reviewer
([0017](0017-integrate-on-develop-and-release-through-main.md)), and a dump comes before every
release ([0033](0033-host-dev-on-the-teams-coolify-server-and-leave-productions-hosting-open.md)).
Production runs in a Kapsule cluster
([0116](0116-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md)),
which has no server to build images on. The frontends bake the API's address into their bundles, so
an environment needs its own build of them. The API and the tools images are the same for every
environment.

Dev builds on its server, and CI only signs a webhook that deploys a commit
([0075](0075-release-dev-from-ci-through-a-signed-webhook.md)). The infrastructure changes only from
an operator's machine ([0035](0035-describe-the-infrastructure-in-opentofu-units-run-by-terragrunt.md)).
The repository is public, so a process in the cluster reads it with no credential.

## Decision

- **Argo CD runs in production's cluster**, installed by the operators' OpenTofu with a root
  application, and deploys OPOS's workloads, which the manifests of `infra/k8s` describe. It holds
  no credential to GitHub and none to Dev. The cluster's add-ons, Argo CD among them, are Helm
  releases the operators' OpenTofu applies, since they take values only an apply knows, such as
  the load balancer's IP and External Secrets' key.
- **The pin branch.** Its root application tracks `release/production`, which holds a single file:
  the application of a release, naming one commit of `main`. The manifests and the images Argo CD
  deploys come from that one commit.
- **The release job.** Once the checks of a push to `main` passed, CI's release job runs in the
  GitHub environment `production`, which waits for a reviewer. It then:
  1. builds every image of the commit, the frontends with production's API address, with no cache
     ([0111](0111-let-operators-write-to-the-turborepo-remote-cache-from-their-machines.md));
  2. pushes them to production's namespace of Scaleway's Container Registry, tagged with the
     commit;
  3. writes the commit into `release/production`.
- **CI's two rights.** It pushes to that registry namespace with a key that may do nothing else, and
  it writes to `release/production`, which a ruleset lets only GitHub Actions update, fast-forward
  alone. It never reaches the cluster's API and never applies infrastructure.
- **The hooks.** Before Argo CD rolls the workloads out, its hooks run a dump into production's
  backups ([0114](0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md)), then the
  tools: `db:roles`, `db:migrate`, `db:verify`. A failed hook stops the release, and the replicas
  of the previous release keep serving.
- **Migrations.** They run while the previous release still serves, so a migration keeps the
  running release working. A change that removes or renames what it reads ships in two releases:
  first the code that stops reading it, then the migration.
- **Releasing by hand.** The `release-production` workflow, started by hand on `main`, releases the
  head of `main` the same way once CI's checks of its push passed.
- **A rollback** writes an earlier released commit into `release/production`, through the same
  workflow and the same reviewer. The schema stays as the later release left it.
- Infrastructure changes stay with the operators' `deploy:*` commands: the cluster, its node pool,
  Argo CD's installation, the registry, the secrets and the DNS records.

## Alternatives

- **Argo CD Image Updater.** CI would only push images and Argo CD would pick them up. The manifests
  would then track `main` apart from the images, so a manifest could arrive before the image it
  needs, and the images of one release could arrive unevenly.
- **CI applying to the cluster with a stored credential.** No agent in the cluster, but a credential
  in GitHub that reaches every workload of production, and no record in Git of what runs.
- **Argo CD tracking `main` directly.** No pin, but every merge would deploy before its images exist
  and without the reviewer of the environment.
- **Images built on a server, as on Dev.** Production has no server to build on, and building in
  the cluster would take the API's CPU when a sale opens.
- **Flux.** The same model, with no web view of what is deployed and why a sync failed, which the
  operators would use.

## Consequences

- What production runs is one commit, named in `release/production`. Its history is the list of
  releases, and the API's `X-Opos-Commit` names the same commit.
- CI reaches Scaleway for the first time, through a key that only pushes images. It is copied into
  the GitHub environment `production`, which admits `main` alone
  ([0118](0118-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).
- A change to an add-on of the cluster is an operator's apply, after its review on `develop`, and
  never waits for a release.
- Every release is built anew in CI, which the reviewer waits for.
- A failed migration leaves production on the previous release, with whatever the migration had
  committed. The dump the hook made just before is the way back.
- Not built yet: the workflow, the ruleset, the manifests, the registry and Argo CD
  ([spec 0017 Production deployment](../specs/0017-production-deployment.md)).
