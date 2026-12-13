# 0173. Leave Snyk out of CI

- Status: Accepted
- Date: 2026-12-13

## Context

CI ran Snyk Code over the tree and Snyk IaC over what changed in `infra/` on the release pull
request ([0170](0170-scan-the-release-pull-request-with-snyk.md)). Its first full run, on the
seventh release, reported 10 high, 27 medium and 155 low findings of Snyk Code, and 61 low ones of
Snyk IaC over 34 files. Each of the 10 high ones, read against the code, was no weakness: names of
browser storage keys and of an HKDF label taken for secrets, values escaped before they are
written taken for cross-site scripting, and addresses the API or a build fixes taken for requests
an outsider steers.

What Snyk looks for is already checked where a breach can happen:

- the dependencies by `pnpm audit` and the history by gitleaks, in CI's `secrets` job, and the
  staged changes by gitleaks before a commit
  ([0078](0078-scan-the-staged-changes-for-secrets-before-a-commit.md));
- the manifests of production by `scripts/k8s.test.mjs`, which holds every pod template to Pod
  Security's `restricted` level and every kind to its Argo CD project
  ([0171](0171-enforce-restricted-pod-security-on-production-workloads.md),
  [0151](0151-confine-what-argo-cd-applies-to-a-project-of-each-application.md));
- tenant isolation and permissions by the tests of `packages/db` and `apps/api`, and a change to
  them by the `tenant-isolation-reviewer` agent before a pull request.

## Decision

- CI runs no Snyk scan, and the repository holds no Snyk CLI, script or token.
- The `secrets` job, the tests above and the reviewer agents stay the checks of the platform's
  weaknesses.

## Alternatives

- **Keep the job and ignore each false finding in Snyk.** Every new rule of Snyk and every new file
  brings more to read and ignore by hand, in an account the team keeps for this alone, with a token
  that lapses every 90 days.
- **Keep the job, without failing on a high finding.** A check nobody reads once it stops failing
  checks nothing.
- **Snyk's GitHub integration in place of the CLI.** The same findings, scans of `develop` on every
  push from the same monthly allowance, and settings made by hand in Snyk's web UI.

## Consequences

- No static analysis reads the platform's code for weaknesses in CI. A class of weakness that slips
  past the checks above gets a check of its own, a test or a lint rule, where it would land.
- An operator removes the token: `mise run deploy:apply dev github` first, which drops the
  repository's secret `SNYK_TOKEN`, then `mise run deploy:apply dev secrets`, which deletes
  `snyk-token` from Dev's Secret Manager. The personal access token is revoked in the Snyk account.
- A release pull request no longer spends Snyk's monthly tests, and its checks are those `main`
  requires.
