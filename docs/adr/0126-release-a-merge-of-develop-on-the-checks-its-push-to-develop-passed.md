# 0126. Release a merge of `develop` on the checks its push to `develop` passed

- Status: Accepted
- Date: 2026-12-02

## Context

A release is a pull request from `develop` into `main`, merged with a merge commit
([0125](0125-merge-a-release-into-main-with-a-merge-commit-and-a-branch-into-develop-by-squash.md)),
and production's release waits for the checks of the push to `main`
([0120](0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md)). Those
checks take about twenty minutes, e2e among them, which no cache shortens. While `main` is an
ancestor of `develop`, the merge holds exactly the tree of the head of `develop` it brings, and ci's
run of the push of that head to `develop` already ran the same checks on the same files, with no
cache standing in for them.

## Decision

- **A push to `main` names the run that checked its tree.** A job of ci looks up whether the push is
  a merge of two parents whose tree is that of its second parent, the head of `develop` it brought,
  and whether the latest attempt of ci's run of that head's push to `develop` passed `check`,
  `frontend`, `e2e`, `images` and `secrets`.
- **Named, the push skips those checks** and production's release waits for the reviewer at once.
  Otherwise, a failed lookup included, the push runs every check and the release waits for them, as
  before.
- **A release by hand accepts the same run**, beside the push's own run of `main`.
- The lookup is [scripts/release-checks.mjs](../../scripts/release-checks.mjs), which both
  workflows run.

## Alternatives

- **Skip the release pull request's own checks instead.** The ruleset of `main` requires them, and
  they also test the merge with `main` before anyone merges; the push afterwards adds nothing new.
- **Let the push to `main` read turbo's remote cache.** It shortens `check` alone; e2e and the
  images have no cache.
- **Trust the release pull request's run.** GitHub names that run by the head of the pull request,
  not by the merge it tested, so its tree cannot be compared as plainly; `develop`'s push is a
  checked run of the very commit.

## Consequences

- A release of an ordinary merge reaches the reviewer within a minute of the merge.
- A merge whose tree differs from the head it brought, as when `main` holds a commit `develop` does
  not, is checked in full.
- A push to `main` that skips the checks writes nothing to turbo's remote cache; `develop`'s push
  wrote it for the same tree.
- Every run of ci starts with the short job of the lookup, whose step stands aside on any event but
  a push to `main`.
