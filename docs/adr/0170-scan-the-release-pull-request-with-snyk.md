# 0170. Scan the release pull request with Snyk

- Status: Superseded by [0173](0173-leave-snyk-out-of-ci.md)
- Date: 2026-12-13

## Context

CI checks the dependencies with `pnpm audit` and the history with gitleaks in its `secrets` job,
but nothing reads the platform's own code or its infrastructure for weaknesses: an injection in
the API, a manifest that runs a container as root, a bucket open to the world.

Snyk's free plan reads both, through its CLI: Snyk Code, a static analysis of the sources, and
Snyk IaC, a check of the Terraform modules and the Kubernetes manifests. It counts its tests by
the month and by product: 100 for Snyk Code, where one scan of the repository is one test, and 300
for Snyk IaC, where every file scanned is one. `infra/` holds about 85 such files, and CI runs about
35 times a month on the pull requests from `develop` into `main` alone, each push to the release
pull request a run.

The repository is public, and so is every log of its Actions. A weakness not yet fixed is never
published ([0153](0153-keep-issues-about-unfixed-weaknesses-in-a-private-repository.md)).

## Decision

- A job `snyk` of CI runs on the pull request from `develop` into `main` alone, on every push to
  it. It runs Snyk Code over the whole tree, and Snyk IaC over what changed in `infra/` since the
  head of the last run before it whose `snyk` job passed, or since the pull request's base when
  none did, which a rerun keeps where `main` may have taken the change since: a change a cancelled
  or failed run held is scanned again until a run passes, and a file Snyk declines to read fails
  the job like a scan that could not finish.
- Snyk IaC reads each changed Terraform file still in the tree. A change under `infra/k8s`, a
  deletion included, scans what each overlay renders through kustomize, one file per overlay,
  since an overlay changes resources its base files do not show.
- The findings go to Snyk's web UI (`--report`), under the project `opos` of the team's Snyk
  account. The job's log holds only their counts by severity.
- A high or critical finding fails the job. No ruleset requires it: the release's administrator
  sees it fail, reads the finding in Snyk and decides.
- The Snyk CLI comes from mise at a pinned version, its checksums in `mise.lock`, installed with
  kustomize in that job alone, which reads the repository's Actions runs too. Its token is an
  entered secret of Dev, `snyk-token`, which OpenTofu writes into the repository's secret
  `SNYK_TOKEN`.

The rules are in [ARCHITECTURE.md, CI](../ARCHITECTURE.md#ci).

## Alternatives

- **Snyk on every pull request and push.** Every pull request into `develop` and every push would
  spend the 100 tests of Snyk Code in the first days of a month.
- **Snyk IaC over every file of `infra/` on each run.** About 85 tests a run, so the 300 a month
  would last four runs.
- **Snyk IaC over what the push changed since the pull request's previous head.** A push that
  cancels a run still scanning, or follows one that failed, would leave that run's changes
  unscanned for good.
- **Snyk IaC over the Kubernetes manifests as written.** A patch or a kustomization is no resource
  Snyk reads, and a base file does not show what an overlay makes of it.
- **Snyk Open Source.** It repeats `pnpm audit`, and counts a test for every package of the
  workspace on each run.
- **The findings in the job's log, or in GitHub's code scanning.** Either publishes a weakness of
  the platform before it is fixed.
- **A required check of `main`.** A Snyk outage, a lapsed token or a used-up month would hold a
  release that nothing else blocks.
- **Snyk's GitHub Action.** It runs the CLI in a container at a version it picks; mise pins the CLI
  and checks its download like every other tool.

## Consequences

- Snyk becomes another account the team keeps. The free plan issues its token only by hand in that
  account, so an operator enters it with `mise run deploy:secret:set dev snyk-token` and enters a
  new one before it expires; until then the job fails on every release pull request.
- Snyk reads the sources, which are public already, and receives no personal data.
- A finding in an IaC file a release does not change is not scanned again, and a new rule of Snyk
  reaches such a file only once it changes. A full scan of `infra/` costs about 70 tests, one per
  Terraform file and per overlay, and runs from an operator's machine when the month's allowance
  has room.
- A push to the release pull request that brings no IaC file spends one test, Snyk Code's. While
  the job fails, every push scans again the IaC files changed since its last pass, and a change
  under `infra/k8s` costs a test per overlay.
