# 0158. Host Dev in a k3s VM on the team's Proxmox server

- Status: Accepted
- Date: 2026-12-10

## Context

[0033](0033-host-dev-on-the-teams-coolify-server-and-leave-productions-hosting-open.md) put Dev on
the team's Coolify server: the containers of a compose file behind Coolify's Traefik, with the
Turborepo remote cache, the copy of production's backups
([0114](0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md)) and a mail
catcher beside it. The server now runs Proxmox instead, and Coolify is gone with everything it ran.
Its ports 80, 443 and 6443 are closed; SSH and Proxmox's own interface are open.

Production runs in a Kapsule cluster that Argo CD deploys
([0119](0119-host-production-on-kapsule-with-the-shared-control-plane-and-two-nodes-behind-a-load-balancer.md),
[0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)), with
its secrets read from Scaleway's Secret Manager by External Secrets
([0121](0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).
Its manifests, its cluster's add-ons and its Argo CD are in the repository already.

## Decision

- Dev runs in a k3s cluster of one node, in a VM on the team's Proxmox server. The VM and k3s are
  made outside the repository, k3s with its own Traefik turned off; the host forwards ports 80 and
  443 to the VM. The repository holds what runs in the cluster, as for production.
- The same units set the cluster up as production's: Traefik, cert-manager, External Secrets and
  Argo CD, then Argo CD's projects and the root application. The differences are those of one
  node: Traefik is one replica behind k3s's own load balancer, with no Scaleway load balancer and
  no Cockpit. Dev's records in `dev.opos.land` point at the server's address.
- The Kubernetes API is never exposed. An operator reaches it through an SSH tunnel through the
  Proxmox server, which the scripts open for the units that reach the cluster, for
  `tool:kubeconfig` and for `tool:argo`. The cluster's kubeconfig is a secret an operator enters
  in Dev's Secret Manager; the scripts read it under the operator's own Scaleway identity and keep
  it in a file readable by its owner alone while they run.
- Dev's workloads are production's manifests through an overlay of Dev's: one replica each, no
  disruption budget, no backups, the seed in the database steps, basic auth on the frontends, and
  Mailpit as the mail catcher. Their secrets come from Dev's Secret Manager through External
  Secrets, as production's do.
- The Turborepo remote cache and the copy of production's backups run in the same cluster as
  Kubernetes workloads, each on a volume of the node.

## Alternatives

- **Coolify again, in a VM.** The compose file, Coolify's provider and its API's allowlist back,
  and Dev kept apart from the manifests production runs.
- **Plain Docker Compose in a VM.** Nothing to deploy it from CI without an open port or a key on
  the runners, and again a second description of the workloads.
- **The Kubernetes API behind a public port with its client certificates.** Fewer moving parts for
  an operator, but the API of a one-node cluster open to the internet, where a tunnel through SSH,
  already open, costs nothing.
- **A VPN to the server.** It reaches the API as well, at the cost of a VPN to run and to give each
  operator; the SSH tunnel needs nothing beyond the SSH access operators have.

## Consequences

- Dev and production share their manifests, their add-ons and their units: a change to either is
  tried on Dev first, and Dev's overlay names every way Dev differs.
- An operator applies the units that reach the cluster only with SSH access to the Proxmox server
  through ssh-agent; CI never reaches the cluster.
- One node holds Dev: a failure of the server takes Dev, the remote cache and the copy of the
  backups down until it is back. The cache and the copy are rebuilt from CI and from the bucket.
- The VM, k3s and the forwarding of the ports are not in the repository: the runbook in
  `infra/README.md` says how they are made.
- `infra:graph` draws no workload of a cluster, Dev's now included.
