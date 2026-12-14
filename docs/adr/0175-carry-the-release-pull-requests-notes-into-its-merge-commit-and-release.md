# 0175. Carry the release pull request's notes into its merge commit and release

- Status: Accepted
- Date: 2026-12-14

## Context

Every release of production goes through a pull request from `develop` into `main`, and its
description holds the release's notes in one fixed shape. They say what the release holds, what
merging it does, and the steps operators take before and after it
([release](../../.claude/skills/release/SKILL.md)). The repository merged it with GitHub's classic
message, `Merge pull request #N from opos-land/develop`, followed by the pull request's title alone. The release on GitHub
carried only the list of pull requests GitHub writes
([0123](0123-name-each-release-of-production-with-a-tag-of-its-day.md)). So the notes were kept only
on the pull request's page: neither `main`'s history nor the repository's releases held them.

## Decision

- **The merge commit takes the pull request's title and description.** `.github/repository.json`
  sets `merge_commit_title` to `PR_TITLE` and `merge_commit_message` to `PR_BODY`. It also sets the
  squash's, which `develop` already used, so the file states both. An administrator applies it, as
  `infra/README.md` says under "The repository on GitHub".
- **The release on GitHub carries that description below GitHub's list.** The release job asks
  GitHub for its list of the pull requests since the previous release, then adds the merge
  commit's body, read from Git, below a thematic break. The list comes first so that nothing in the
  description can swallow it, such as a code block or an HTML comment left open. A commit with no
  body, such as an earlier commit released by hand, gets the list alone. A rollback makes no new
  release, so it changes no notes.

## Alternatives

- **Read the pull request through GitHub's API in the release job.** That needs a right to read
  pull requests, which neither the job's own token nor the release App holds
  ([0124](0124-write-productions-release-as-a-github-app-of-the-organisation.md)). It would also
  leave `main`'s history without the notes.
- **Paste the notes by hand**, into the merge dialog or into the release afterwards. Each release
  depends on someone remembering to do it.
- **Notes alone, without GitHub's list.** The list names every pull request and its author, and it
  costs nothing to keep.
- **The description above the list**, as `gh release create` puts notes passed with
  `--generate-notes`. The description is Markdown typed by hand. A code block or an HTML comment
  left open in it would turn the list below it into code or hide it.

## Consequences

- `git log main` and the repository's releases carry the notes of each release, its checklists
  included, as they stood when it was merged. A release pull request is refreshed before it is
  merged, not after.
- The administrator who merges keeps the message the dialog fills in. An edit there becomes the
  release's notes.
- Until an administrator applies `repository.json`, a release's notes are the list with its pull
  request's title below it.
- GitHub reads a skip directive, such as `[skip ci]`, anywhere in a commit's message, and starts
  no push run of a commit that holds one. A release pull request's description now reaches that
  message, so one in it would leave `main`'s merge without a release. The release skill checks its
  notes for them before it opens or refreshes the pull request. A release skipped all the same is
  started by hand with `release-production`, which takes `develop`'s checks of the same tree.
