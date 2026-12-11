# 0163. Publish the README's badges from a workflow that writes the badges branch

- Status: Accepted
- Date: 2026-12-11

## Context

The README shows what Dev and production run: production by the tag of its release
([0123](0123-name-each-release-of-production-with-a-tag-of-its-day.md)), Dev by the pull request
whose commit it runs, each coloured green, red or yellow by the state of its latest deployment.
shields.io draws a version or a deployment's state from GitHub, never both in one badge; its
endpoint badge draws any label, message and colour from a JSON file at a public address. Every
workflow's token only reads, but for the job that writes `release/dev`
([0159](0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md)).

## Decision

- A workflow `badges` writes `dev.json` and `production.json` in shields.io's endpoint shape into
  the branch `badges`, which holds them alone, with no history of `develop`; the README's badges
  read them through `raw.githubusercontent.com`.
- It runs once a run of `ci`, `release-dev` or `release-production` ends, but a run of a pull
  request, and every quarter of an hour, which catches a release waiting for its approval.
- It reads GitHub's API alone: each environment's latest deployment and its state, the pull
  request of Dev's commit and production's latest release. It runs the scripts of the default
  branch, never the code of the run that woke it, and it holds no secret.
- Its job's own token, granted `contents: write`, writes the branch `badges`, and a commit only
  when a badge changed. A ruleset refuses a deletion of `badges` and a push that rewrites it.

## Alternatives

- **The release jobs write the badges.** They know the outcome first, but production's caller
  would have to grant a write its token does not take
  ([0124](0124-write-productions-release-as-a-github-app-of-the-organisation.md)), and a release
  that fails before its last step would leave its badge as it was.
- **Two badges an environment, one for the version and one for the state.** No workflow, but the
  version stays one colour and Dev's pull request cannot be drawn at all.
- **A gist that the workflow writes.** It needs a personal token to issue and rotate by hand.

## Consequences

- A second job's own token writes the repository, a branch nothing deploys from; a change of what
  that job runs is a change of who can write the badges.
- The badges lag a deployment by the workflow's run and by the caches of GitHub's raw files and
  of shields.io, a few minutes; a release waiting for its approval shows within a quarter of an
  hour.
- The ruleset of `badges` is applied by an administrator of the repository, as the others are.
