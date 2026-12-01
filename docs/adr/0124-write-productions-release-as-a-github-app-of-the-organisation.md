# 0124. Write production's release as a GitHub App of the organisation

- Status: Accepted
- Date: 2026-12-02

## Context

Production's release job writes `release/production` and makes the release's tag
([0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md),
[0123](0123-name-each-release-of-production-with-a-tag-of-its-day.md)). Both records let it do so
with the job's own token, under rulesets that let GitHub Actions alone past them. GitHub refuses
that ruleset in a repository of an organisation: a bypass actor must be an App installed in the
owning organisation, and GitHub's own Actions app is installed nowhere. A ruleset with no bypass
actor would stop the release itself.

## Decision

- **The release App.** A GitHub App of the `opos-land` organisation, installed on this repository
  alone, with the right to write its contents and nothing else, no webhook, and installable only in
  its own organisation. Both release rulesets name it as their one bypass actor.
- **A token minted in the job.** The release job mints the installation's token with
  `actions/create-github-app-token`, after the images are pushed and before the write of
  `release/production`, scoped to this repository's contents. It pushes the branch and names the
  release with it; the action revokes it when the job ends.
- **The job's own token reads.** No workflow grants its token the right to write the repository's
  contents; the checkout keeps no token, so git pushes with the App's alone.
- **The key in Secret Manager.** The App's private key is an entered secret of production,
  `release-app-private-key`, which the `github` unit writes into the environment `production`
  beside the App's client id, so only a run a reviewer approved reads it
  ([0121](0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).

## Alternatives

- **A deploy key with write access.** Made and stored by commands alone, but it is a lasting key
  that writes the whole repository, a ruleset's bypass covers every deploy key of the repository
  at once, and it cannot call the API that makes a release.
- **An administrator's personal token.** A lasting credential of one person, with that person's
  rights over every repository they reach.
- **No bypass, the rulesets lifted for each release.** A step by hand in every release, and the
  branch unguarded while it lasts.

## Consequences

- An organisation owner makes the App and its key by hand: GitHub makes an App and its key by no
  API. A new key is made there, entered with `deploy:secret:set`, applied, and the old one deleted
  in the App's settings.
- The App's id stands in both rulesets and in production's `env.yaml`; a new App changes all three
  and the rulesets are applied again.
- A commit of `release/production` and a tag are the App's bot user's, not `github-actions[bot]`'s.
- A push with the App's token would start workflows that a push with the job's token does not;
  none runs on `release/production` or on a tag.
