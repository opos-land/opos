# 0154. Run the checks that need no stack in a CI job the others wait for

- Status: Accepted
- Date: 2026-12-05

## Context

The `check` job of CI ran the cheap checks (the dependencies' licences, format, the tests of the
scripts and of `.claude`, the doc links, tests-first, the migration journal, the catalogs) in its
first minute, then started the local stack, typechecked, linted, tested and built. The other jobs,
`frontend`, `images` and `e2e`, waited for nothing but `tested`
([0126](0126-release-a-merge-of-develop-on-the-checks-its-push-to-develop-passed.md)), so they ran
to their end after a cheap check had failed `check`. On a push to `develop` whose decision records
clashed in number, `check` failed after 52 seconds while `e2e` ran for eleven minutes, `frontend`
for four and `images` for three. Two pull requests valid alone that clash once both merge fail only
on `develop`, so such a failure repeats with every round of fixes.

The pre-push hook ran the typecheck and the tests of the packages a branch affects, minutes beside
the stack, and none of the tests of the scripts: a misnumbered record reached CI after them.

The ruleset of `main` requires `check`, `e2e`, `frontend` and `secrets`
([0089](0089-test-the-frontends-in-a-ci-job-of-their-own.md)). A job skipped because a job it
waits for failed passes a required check.

## Decision

A `static` job runs the checks that need neither the stack nor a build. `check`, `frontend`,
`images` and `e2e` wait for it and run only when it passed; `secrets`, as cheap, runs beside it.
The ruleset of `main` requires `static`, and the releases of Dev and production wait for it.

The pre-push hook runs its jobs one after another, cheapest first, and stops at the first failure:
the tests of the scripts, the migration journal, then the typecheck and the tests.

The rule is in [ARCHITECTURE.md, CI](../ARCHITECTURE.md#ci).

## Alternatives

- **Cheap checks first within `check`, the other jobs beside it.** What CI did: `check` failed
  fast, the other jobs did not.
- **Cancelling the run from a failed cheap check.** The job would need the right to write the
  repository's Actions, and the other jobs would end cancelled rather than skipped, a state the
  release checks would have to tell apart from a run cancelled by a newer push.
- **Making each waiting job fail at once when `static` failed, with no change to the ruleset.**
  Four jobs would turn red for one cause.
- **Every job waiting for `static`, `secrets` too.** gitleaks and the audit take as long as
  `static` and need nothing it checks.

## Consequences

- A cheap failure ends a run in about a minute; a green run starts its stack, its tests and its
  images that minute later.
- A new check that needs no stack goes into `static`; `scripts/ci-shape.test.mjs` holds the cheap
  checks there and out of the jobs that wait for it.
- The ruleset in `.github/rulesets/protect-main.json` takes effect once an operator applies it to the
  repository in GitHub. Until then a pull request into `main` whose `static` failed shows `check`,
  `frontend` and `e2e` skipped, which passes them.
- A run of a push to `develop` from before this change has no `static` job: a release of its head
  into `main` checks the push to `main` itself instead of taking that run's checks.
- The tests of the scripts now run inside a git hook, which exports `GIT_DIR` and its kin; a test's
  own repository would otherwise be the checkout the hook runs in. `pnpm test:scripts` loads
  `scripts/test-git-env.mjs` first in every test process, which drops those variables.
- Two branches that each take the next free record number still clash only once both merge; the
  pre-push hook cannot see the other branch.
