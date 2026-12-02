# 0125. Merge a release into `main` with a merge commit and a branch into `develop` by squash

- Status: Accepted
- Date: 2026-12-02

## Context

A release is a pull request from `develop` into `main`
([0017](0017-integrate-on-develop-and-release-through-main.md)). The repository allowed squash and
rebase alone. Both write new commits on `main`: a squash one commit for the whole release, a rebase
a copy of each commit with a new hash, since GitHub's rebase never fast-forwards. Either way `main`
holds commits that `develop` does not, their merge base stays where it was, and the next release
pull request shows every commit of the earlier ones again. A squash also leaves GitHub's notes of a
release ([0123](0123-name-each-release-of-production-with-a-tag-of-its-day.md)) naming the release
pull request alone. GitHub's merge button has no fast-forward.

## Decision

- **A release merges into `main` with a merge commit**, which keeps `develop`'s commits as they
  are: the next release pull request shows only what is new, and the notes of a release name every
  pull request it brings.
- **A pull request into `develop` merges by squash**, one commit for each, so `develop` stays
  linear and `git log --first-parent main` reads one merge for each release.
- **Rulesets enforce both:** `protect-main` allows the merge commit alone, `protect-develop` the
  squash alone. The repository allows both, in `.github/repository.json`, which an administrator
  applies with `gh api` the way the rulesets are applied.

## Alternatives

- **A fast-forward of `main` by a push of `develop`.** No merge commit at all, but GitHub offers it
  only outside its merge button, and `protect-main` refuses any push that is not a pull request's
  merge, with no actor to bypass it.
- **Squash or rebase into `main`, then reset `develop` onto it after each release.** A linear
  `main`, at the price of a force-push of `develop` at every release, under everyone's branches.
- **The repository's settings in the `github` unit.** OpenTofu would have to import the repository
  and state every setting it holds, or reset the ones it does not name; the rulesets beside it are
  applied by hand from their files already.

## Consequences

- `main` gains one merge commit at each release; `git blame` is unchanged, since a merge without
  conflicts brings no line of its own.
- A direct push to `develop` is refused: it changes only through a pull request, on which CI still
  blocks nothing.
- Rebase stays allowed for a pull request into any other branch, such as a stack's.
