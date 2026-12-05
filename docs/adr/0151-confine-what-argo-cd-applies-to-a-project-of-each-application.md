# 0151. Confine what Argo CD applies to a project of each application

- Status: Accepted
- Date: 2026-12-05

## Context

Argo CD deploys production from `release/production`
([0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)). The
root application follows that branch and applies the application of a release, which CI writes
there. That application applies `infra/k8s/overlays/production` at the released commit. Both named
Argo CD's `default` project.

Argo CD makes the `default` project when its server starts. The project admits every repository,
every cluster and namespace, and every kind, cluster-wide kinds among them. The overlay's
`namespace: opos` only sets the namespace of namespaced objects, and a cluster-wide object passes
through it unchanged. The application controller holds cluster-wide rights. So a commit that
reached `main` and was released could bind `cluster-admin`, read External Secrets' key and with it
every secret of production, or change Argo CD and the add-ons. That breaks the rule of spec 0020
that the add-ons, the root application, the keys and the secrets change only through the
operators' applies, and the claim of 0120 that CI never applies infrastructure.

An Argo CD project bounds the applications that name it: their source repositories, their
destination clusters and namespaces, and the kinds they may apply. Argo CD refuses to sync an
application that reaches past its project. The project of an application is a field of the
application itself, so an application that a branch writes may name any project, `default`
included.

## Decision

- **The root application** is in the project `release`. It may read this repository alone and
  apply applications alone, into Argo CD's namespace alone. The branch can add no project, no
  add-on and no cluster-wide object.
- **The application of a release** is in the project `opos`. It may read this repository alone and
  apply into OPOS's namespace alone, on the cluster Argo CD runs in. It may apply the namespaced
  kinds the manifests hold, listed one by one, and no cluster-wide kind. No Role, RoleBinding,
  ServiceAccount or Secret is among them, so a release grants no rights and runs under no other
  identity. A manifest that needs a new kind adds it to the project in the same change, and
  `scripts/k8s.test.mjs` fails until it does.
- **The `default` project admits nothing**: no repository, no destination, no kind. Argo CD
  recreates the project when it is deleted, so the cluster-config unit takes it over through an
  import instead and empties it. An application that names it, or a project the branch does not
  know, deploys nothing.
- The three projects are the cluster-config unit's, one file each beside it, applied by an
  operator like the root application.

## Alternatives

- **Keep `default` and only add projects.** An application written into `release/production`
  could still name `default` and reach everything. The new projects would bound only the
  applications that choose them.
- **A list of kinds that are refused, in place of a list of kinds that are allowed.** A refused
  list misses each kind added to the cluster later, such as a CRD an add-on brings. The allowed
  list costs one line per new kind.
- **Narrow the application controller's own rights.** The controller also manages Argo CD's own
  namespace, and a ClusterRole that follows the projects would need to change with each kind. The
  projects already bound what the branch can make Argo CD apply. Narrower rights would protect
  only against a compromise of Argo CD itself, and are left for later.
- **An admission policy (Kyverno, Gatekeeper or a ValidatingAdmissionPolicy) on the namespace.** It
  would add another add-on to run and upgrade, for what Argo CD's projects already refuse.

## Consequences

- A release's manifests apply nothing outside OPOS's namespace, and nothing in it but the listed
  kinds. A new kind in `infra/k8s` also needs a line in the project file, and then an operator's
  apply of `cluster-config` before the release that uses it. Otherwise Argo CD refuses that
  release's sync, the release job times out, and the previous release keeps serving.
- A rollback to a commit released before this record writes an application in `default`, which
  Argo CD refuses to sync. The rollback then fails safely: production keeps the release it runs.
  Commits released after this record roll back as before.
- On a running cluster, the change applies in two steps. The operator's apply of `cluster-config`
  makes the projects and empties `default`. Until the next release names `opos`, the running
  application stays in `default`, so Argo CD stops syncing it but leaves its workloads running.
- What a release does inside OPOS's namespace is still bounded by the manifests alone: a pod there
  may run privileged. Pod Security admission on the namespace, at its `restricted` level, is the
  separate step that closes it.
- External Secrets' store reads any secret of production's project for OPOS's namespace. A release
  can still name another secret of that project in an ExternalSecret. This record leaves that as it
  is.
