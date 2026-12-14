---
name: release
description: Open or refresh the release PR from develop into main, which releases production once an administrator merges it and approves the run. Gathers what develop brings since the last release (PRs, migrations, breaking changes to the contract, infrastructure an operator applies, records and specs still open, develop's run), and writes the PR's title and notes in the one fixed shape every release uses. Use when asked for a release, a release PR or release notes, and when develop moves while a release PR is open.
---

# release

A release merges `develop` into `main` with a merge commit; CI then releases production. The rules
live in [ARCHITECTURE.md, CI](../../../docs/ARCHITECTURE.md#ci) and
[Environments](../../../docs/ARCHITECTURE.md#environments) and in the records
[0017](../../../docs/adr/0017-integrate-on-develop-and-release-through-main.md),
[0120](../../../docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md),
[0123](../../../docs/adr/0123-name-each-release-of-production-with-a-tag-of-its-day.md),
[0125](../../../docs/adr/0125-merge-a-release-into-main-with-a-merge-commit-and-a-branch-into-develop-by-squash.md)
and [0126](../../../docs/adr/0126-release-a-merge-of-develop-on-the-checks-its-push-to-develop-passed.md);
the operator's side is in [infra/README.md](../../../infra/README.md), Production. This skill
writes the PR. Its notes are read by the administrator who merges and by the operators who apply
what the release needs, and they stay as the record of what each release held: the merge commit
takes them as its description, and the release on GitHub carries them below its list of PRs
([0175](../../../docs/adr/0175-carry-the-release-pull-requests-notes-into-its-merge-commit-and-release.md)).
What the PR says when it is merged is what the release keeps, so refresh it before then.

## What the agent does and never does

- Opens the PR, or refreshes the open one, and reports its link. One release PR is open at a time:
  its head is `develop` itself, never a branch cut from it, and its base `main`.
- Never merges it, never approves the `production` environment, never applies a ruleset, and never
  runs a `deploy:*` command that applies, destroys, imports or sets a secret. `mise run
  deploy:plan production` only reads, and is run when the operator is signed in.
- Asks the user, before opening, whatever the notes cannot state from the repository: whether a
  domain owner has accepted a record or a spec, whether an operator has applied a unit.
- Ticks a checklist box only for what it verified itself or the user confirmed in this session.

## 1. Gather the facts

Read from Git, not from `gh api repos/…/commits/<sha>`: that endpoint carries every file's patch,
and a release's response runs past the megabyte `gh`'s output may fill.

```sh
git fetch --tags origin
gh pr list --base main --head develop --state open                      # refresh, don't open a second
gh release view --json tagName,publishedAt -q '.tagName + " " + .publishedAt'   # the last release
gh pr list --base main --head develop --state merged --json number -q length    # + 1: its ordinal
git rev-parse --short=8 origin/develop                                   # the head the PR releases
git log --first-parent --format='%h %s' origin/main..origin/develop      # one line a PR, (#N) last
git tag --list | node scripts/release-tag.mjs next                       # the tag, if merged today (UTC)
git log --format='%h %s%n%b' origin/main..origin/develop | grep -E '^[0-9a-f]+ [a-z]+\([a-z-]+\)!:|^BREAKING CHANGE'   # contract breaks
```

Then, for the same range:

| Fact                                     | Command                                                                                                                       |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| each PR's intent, operator steps, issues | `gh pr view <N> --json title,body,closingIssuesReferences`; its issues and its steps before and after the merge carry into it |
| migrations                               | `git diff --name-only --diff-filter=A origin/main origin/develop -- 'packages/db/drizzle/*.sql'`                              |
| infrastructure an operator applies       | `git diff --stat origin/main origin/develop -- infra/units infra/modules infra/live/production`; each changed unit is a step  |
| what Argo CD applies with the release    | `git diff --stat origin/main origin/develop -- infra/k8s`; a new kind needs `cluster-config` first                            |
| rulesets an admin applies                | `git diff --name-only origin/main origin/develop -- .github/rulesets`                                                         |
| records and specs                        | `git diff --name-status origin/main origin/develop -- docs/adr docs/specs`, and the `Status` line of each                     |
| develop's run of the head                | `gh run list --workflow ci.yml --branch develop --event push --commit <full sha> --json databaseId,status,conclusion,url`     |
| production's drift                       | `mise run deploy:plan production`, when the operator is signed in                                                             |

A record still `Proposed` or a spec still `Accepted` whose feature the range completes is a
question to its domain owner before the release, and a box in "Before merging".

## 2. The title

`chore(repo): release <what it holds>`: two or three headline items, lowercase, joined by commas and
"and", the whole header at most 72 characters. Name what a convention or an operator notices, not
the plumbing: `release shop test mode, link previews and argo cd projects`.

## 3. The notes

Always these parts, in this order, with these headings; a part with nothing to say keeps its
heading and says "None." Write in the repository's English, glossary terms only, no emoji.

```md
The <ordinal> release of production, with <N> PRs merged into `develop` since `<last tag>`. <One
or two sentences: its features, then the rest grouped (hardening, infrastructure, tooling), each
with its PR numbers.>

It carries <migrations NNNN–NNNN | no migrations> and <K breaking changes to the contract (#N) |
no change to the contract>. <Operators apply … before / after the release (see Before merging) |
It needs no operator's step.> <If the tag differs from the day's first: Today's release `<tag>`
already exists, so this one gets `<tag>.2`.>

## What it holds

### Product

- **<What changes, as a convention sees it>** (#N, closes #M, [spec NNNN "Title"](…)). <One or two
  sentences; sub-bullets for parts.> Decision record [ADR NNNN "Title"](…).
  - **Breaking:** <what stops working, for whom>.
- **Smaller fixes**: <one line each> (#N).

### Security

### Infrastructure

### Repository and CI

## What merging does

1. **CI on `main` reuses `develop`'s checks**, provided `develop`'s push run of `<sha>` passed
   ([ADR 0126 "Release a merge of develop on the checks its push to develop passed"](…)).
2. **`release-production` waits** for an administrator's approval in the `production` environment.
3. **The images are built**, and the pin is written into `release/production`.
4. **Argo CD rolls out**:
   - it dumps the database;
   - it runs the database steps, which apply <migrations NNNN–NNNN (<what they add>) | no migration>;
   - it replaces the pods<, and adds …>.
5. **The job tags the release** once `https://api.opos.land/health` names the commit: the tag of
   the day it runs, `<tag>` if that is today.

## Before merging

- [ ] **`develop`'s push run of `<sha>` is green** ([run <id>](<url>), <in progress | passed>).
      Until it passes, `main` checks everything again, about 20 minutes.
- [ ] **<An operator's or a domain owner's step>** (#N): <the exact command>. <What the plan
      should show; what happens without it.>
- [ ] **`mise run deploy:plan production` shows no other change.**
- [ ] **Merge with "Create a merge commit"**, the only method `protect-main` allows.

## After merging

- **Approve the run** in the `production` environment.
- **<A step that waits for the release>** (#N): <the exact command, and why it must come after>.
- **Check the release.** `curl -sI https://api.opos.land/health` names the commit in
  `X-Opos-Commit`, and `<tag>` is on the Releases page.
- **<What users notice>**: <links that stop working, a tab to reload>.
- **Rolling back** to `<last tag>` through `release-production`: <what it does, or "works as
  usual">.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```

### Writing each part

- **Every item names its PRs** as `#N`, which GitHub links. Every PR of the range appears once at
  least; the small ones gather into one line of their group.
- **Every item names the issues its PRs close**, beside the PR: `(#231, closes #198)`, and
  `refs #N` for an issue the PR is a part of. An internal issue is written
  `opos-land/opos-internal#N`: a link, never its title or its content. A PR whose text names no
  issue is asked about only when its work plainly came from one.
- **"What it holds" groups by who notices**: Product (a convention, an attendee, an org), Security,
  Infrastructure (production, Dev, operators' tools), Repository and CI. A group with nothing in
  it is left out of this part alone.
- **A record or a spec is named with its number and title** and linked by an absolute address,
  `https://github.com/opos-land/opos/blob/develop/docs/adr/<file>.md`: a relative link in a PR's
  text resolves under `/pull/` and leads nowhere.
- **A migration is named by its number**, a range when there are several, with what it adds in a
  few words in "What merging does".
- **A breaking change** says what stops answering and who notices it, in its item as
  `**Breaking:**` and in "After merging" when users or open tabs feel it.
- **Security is told as what now holds**, never as the weakness production still has until this
  release runs: the PR is public before the release
  ([0153](../../../docs/adr/0153-keep-issues-about-unfixed-weaknesses-in-a-private-repository.md)).
  "A scanner's token passes only where …", not "an attacker could …". An internal issue is linked,
  never restated.
- **Operator steps** carry the exact `mise run …`, `gh api …` or `kubectl …` command, what its plan
  should show, and whether it goes before or after the release. Order them as they must run.
- **Dev's steps** that do not depend on the merge get one closing sentence in "After merging", not
  boxes.

## 4. Open or refresh

Write the notes to the scratchpad and open the PR from them:

```sh
gh pr create --base main --head develop --title "chore(repo): release …" --body-file <notes>
```

The notes become the merge commit's description, where GitHub reads a skip directive: one in them
starts no run of `ci` on `main`, so the release does not start. Before every `gh pr create` and
`gh pr edit`, this prints nothing, or the notes are reworded:

```sh
grep -niE '\[(skip ci|ci skip|no ci|skip actions|actions skip)\]|skip-checks: *true' <notes>
```

When a PR merges into `develop` while the release PR is open, refresh it rather than open another:
the count of PRs, the head's short sha, its run, the migrations and the steps, through
`gh pr edit <N> --title … --body-file <notes>`. Report the PR's link, the boxes still open, and
anything the user must ask a domain owner or an operator.
