# 0123. Name each release of production with a tag of its day

- Status: Accepted
- Date: 2026-12-02

## Context

A release of production is a commit of `main` that CI's release job writes into
`release/production`, once a reviewer approved it
([0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)). The
branch's history, the GitHub environment's deployments and the API's `X-Opos-Commit` say which
commit runs, but name no release a person can cite, and list no change it brought. OPOS is a
service, not a library: nobody depends on a promise its version number would make.

## Decision

- **A GitHub release for each release of production.** Once production's API names the commit,
  the release job makes a tag at it and a GitHub release of that tag, marked the latest, with the
  notes GitHub writes of the pull requests since the previous release.
- **The tag is the day, in UTC**: `2026.12.05`, and from the second release of a day on, its
  number, `2026.12.05.2`. The job takes it from
  [release-tag.mjs](../../scripts/release-tag.mjs).
- **A commit released before** makes no new tag: a rollback, or the same commit released again,
  marks its earlier release the latest.
- **CI's third right.** The release job makes tags and releases with its own token, under the same
  right to write the repository's contents. A ruleset lets GitHub Actions alone make, move or
  delete a tag, so a tag of the repository always names a release production ran.

## Alternatives

- **Semantic versions.** A number says what changed for those who depend on it; OPOS's users
  depend on the service, and someone would have to decide each bump.
- **Releases cut by hand.** A release named apart from the deployment can name a commit production
  never ran, or miss one it did.
- **No release on GitHub.** What runs is known from the pin branch and the deployments, with no
  name and no list of changes.

## Consequences

- The repository's releases list what production ran, the latest being what runs.
- The notes list the pull requests into `develop` only when `main` takes `develop`'s commits as
  they are; a squash of `develop` into `main` leaves one commit, and the notes then name only the
  pull request into `main`.
- A failed release, which production never ran, gets no tag.
- An administrator applies the tags' ruleset once, like that of `release/production`.
