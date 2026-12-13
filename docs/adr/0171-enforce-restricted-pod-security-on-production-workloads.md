# 0171. Enforce Restricted Pod Security on production workloads

- Status: Accepted
- Date: 2026-12-13

## Context

[0151](0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md) bounds what a
release applies by kind and namespace, but left what a pod in OPOS's namespace may ask of its node
to the manifests alone: a release could still run a privileged pod, one on the node's network or
one that mounts the node's files. That record named Pod Security admission on the namespace, at its
`restricted` level, as the separate step that closes it.

In production the namespace is the `cluster-addons` unit's, which an operator applies. What runs
there is OPOS's workloads, which already run without root and without privileges, and
cert-manager's HTTP-01 solver pods, which run without root, with every capability dropped and with
`RuntimeDefault` seccomp.

## Decision

The `cluster-addons` unit labels production's workload namespace to enforce Pod Security's
`restricted` level, pinned to the cluster's Kubernetes minor version in `env.yaml`. The release's
project cannot change the namespace, so a release cannot loosen it. No workload is exempted.

`scripts/k8s.test.mjs` holds the manifests of production to the same level, so a release that
breaks it fails in CI instead of at admission, and holds the pinned version to the cluster's.

## Alternatives

- The checks in CI alone: they catch a manifest that breaks the level before it is released, but
  only admission holds every pod the cluster is asked to run, a solver's or a hand-run Job's too.
- Pinning to `latest`: an upgrade of the cluster would tighten the level with no review. The pin
  moves with the minor version in the same change, which the test asks for.
- `baseline`, the level Dev's pods are held to: OPOS's workloads already meet `restricted`, so
  nothing is gained by allowing more.

## Consequences

- Admission rejects a pod, not its Deployment, Job or CronJob: a template that breaks the level
  is accepted, but its pods are not made, the rollout does not finish and the previous release
  keeps serving.
- Labelling the namespace evicts no running pod. Before the first apply, the operator checks the
  pods already there with
  `kubectl label --dry-run=server --overwrite namespace opos pod-security.kubernetes.io/enforce=restricted`,
  which names each pod that breaks the level.
- Raising `cluster.kubernetes_version` raises the pinned version with it, and the test fails until
  it does.
- Dev's namespace is its managers', and its pods meet `baseline` there
  ([0158](0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)); this record changes nothing
  in Dev.
