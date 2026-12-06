# 0134. Run e2e only on a push, a pull request into main and Dependabot's

- Status: Accepted
- Date: 2026-12-02

## Context

The `e2e` job of CI sets up the local stack, migrates and seeds the database, installs Chromium,
starts the API and the three frontends, and runs every scenario of `e2e/specs`. Since
[0086](0086-skip-the-e2e-job-on-a-pull-request-it-cannot-fail.md) it skips a pull request confined to
paths it does not read, and runs on every other pull request, into `develop` included.

Nothing on `develop` waits on a pull request's checks: its ruleset requires none
([0017](0017-integrate-on-develop-and-release-through-main.md)). The push to `develop` that a squash
merge makes runs `e2e` again before `release` deploys Dev
([0075](0075-release-dev-from-ci-through-a-signed-webhook.md)), and the pull request from `develop`
into `main` runs it before production. A pull request into `develop` paid the job's time twice for a
result that blocked nothing.

Dependabot's pull requests are different: nobody wrote their change or ran anything on it before it
was proposed ([0087](0087-propose-version-updates-through-dependabot-after-the-release-age.md)).
CI is the first and only check an update gets before it is merged, and an update of a package moves
code that no diff of the repository shows, so neither turbo's `--affected` nor 0086's scope can
tell what it touches, and a result an operator's machine wrote to the remote cache
([0111](0111-let-operators-write-to-the-turborepo-remote-cache-from-their-machines.md)) was computed
on the old version.

## Decision

`e2e` runs on a push to `develop` or `main`, on a pull request into `main`, where 0086's scope still
skips a change it cannot fail, and on every pull request Dependabot opens. Any other pull request,
into `develop` or another branch, skips it; `scope` runs there without a step. Its author runs
`pnpm test:e2e` locally before a pull request that changes a flow.

Dependabot's pull request also runs every turbo task of `check` and `frontend`, not only what it
affects, and takes no result from a cache, as a push does.

A pull request is Dependabot's when its author is `dependabot[bot]`, whoever pushed or reran it
since.

The rules are in [ARCHITECTURE.md, CI](../ARCHITECTURE.md#ci).

## Alternatives

- **Keep `e2e` on every pull request into `develop`.** The job is the longest of CI, and its result
  there blocks no merge.
- **Run `e2e` on a pull request into `develop` only on a label.** One more thing to remember on
  each pull request, for a check the push after the merge runs anyway.
- **Treat Dependabot's pull request like any other.** A broken update would show only after the
  merge, on `develop`'s push, and stop Dev's release, though the update was the one change no
  person had tried.
- **Tell Dependabot by the actor of the run.** The actor is whoever last pushed or reran the pull
  request; a person rebasing an update would drop it back to the partial checks.

## Consequences

- A pull request into `develop` by a person finishes without the e2e scenarios; a change that
  breaks one reaches `develop` and stops Dev's release until a fix follows, while `main` stays
  guarded by its required `e2e`.
- Every Dependabot pull request takes the time of a push's run.
- 0086's scope decides for a pull request into `main` alone.
