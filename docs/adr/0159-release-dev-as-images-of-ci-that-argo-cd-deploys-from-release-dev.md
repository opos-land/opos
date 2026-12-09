# 0159. Release Dev as images of CI that Argo CD deploys from release/dev

- Status: Accepted
- Date: 2026-12-10

## Context

[0075](0075-release-dev-from-ci-through-a-signed-webhook.md) released Dev by a push signed for
Coolify's webhook, and Coolify built the commit on the server. Dev now runs in a k3s cluster that
Argo CD deploys, with no Coolify
([0158](0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md)), and its Kubernetes API is
reached only through an SSH tunnel, which GitHub's runners do not have.

Production is released by CI's images and an application written into the branch
`release/production`, which its Argo CD follows
([0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)). The
organisation's release App writes that branch, the one actor its ruleset lets past it
([0124](0124-write-productions-release-as-a-github-app-of-the-organisation.md)); its key sits in
the environment `production`, which waits for an administrator.

## Decision

- Dev is released as production is: on a push to `develop` whose checks passed, or by hand through
  `release-dev`, CI builds every image of the head of `develop` with Dev's addresses, pushes them
  to Dev's registry tagged with the commit, and writes the application of the release into the
  branch `release/dev`, which Dev's Argo CD follows. The job ends once Dev's API names the commit.
- A run releases only the head of `develop`; a newer push releases itself.
- `release/dev` is written with the job's own token, granted `contents: write`, in a job of its own
  that builds and installs nothing. The images are built in a job whose token only reads. A
  ruleset refuses a deletion of `release/dev` and a push that rewrites it.
- The environment `dev` admits `develop` alone and holds the key that pushes to Dev's registry;
  OpenTofu writes it with the branch, the path and the addresses the release reads.

## Alternatives

- **The release App writes `release/dev` too.** Its key in the environment `dev`, which no one
  approves, would let any push to `develop` mint a token that writes `release/production` and the
  release tags.
- **A deploy key of its own.** A ruleset could name it as the one actor past `release/dev`, at the
  cost of a key to issue and rotate; it would write any branch no ruleset guards, as the job's
  token does.
- **Argo CD follows `develop` and builds nothing.** The manifests would move ahead of the images,
  and Dev would run a commit whose checks had not passed.
- **CI applies the manifests itself.** It needs the cluster's API from GitHub's runners, which
  [0158](0158-host-dev-in-a-k3s-vm-on-the-teams-proxmox-server.md) keeps closed.

## Consequences

- Dev and production run the same images, built by the same step, from the same Dockerfile; only
  the addresses the frontends bake differ.
- The one write by a job's own token in the repository is `release/dev`; a change of what that
  job runs is a change of who can write the branch Dev deploys.
- Nothing stops that token from moving `release/dev` to another commit by fast-forward: Dev, which
  holds no real data, is released by whatever writes it.
- A rollback of Dev is a revert on `develop`.
