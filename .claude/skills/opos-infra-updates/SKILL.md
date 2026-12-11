---
name: opos-infra-updates
description: Triage, review and merge Dependabot's pull requests that update the infrastructure - OpenTofu providers in infra/modules, GitHub Actions in .github/workflows, compose images in infra/local - into develop. Sorts the open ones, closes the stale, runs the checks CI cannot (infra:lock, infra:check), fixes what a bump breaks on its own branch (the clusters' imgproxy, a lock file), reads the release notes of a major, squash-merges one at a time and names the units an operator applies. Use when asked about Dependabot, the weekly update PRs, provider, action or image upgrades, or a red Dependabot PR under infra/ or .github/. Not for the npm updates.
---

# opos-infra-updates

Every Monday Dependabot proposes, into `develop`, the updates of three ecosystems that are
infrastructure ([dependabot.yml](../../../.github/dependabot.yml),
[ARCHITECTURE.md, Tooling and versions](../../../docs/ARCHITECTURE.md#tooling-and-versions)):

| Label            | Changes                                                        | Commit prefix  |
| ---------------- | -------------------------------------------------------------- | -------------- |
| `github_actions` | the actions of `.github/workflows`, each pinned by a full hash | `ci(repo)`     |
| `docker_compose` | the images of `infra/local/compose.yaml`                       | `build(infra)` |
| `opentofu`       | `versions.tf` and `.terraform.lock.hcl` of `infra/modules/*`   | `chore(infra)` |

The npm updates are not this skill's. The tools of `mise.toml` and the Dockerfile's base images are
moved by hand and never arrive here.


## What the agent does and never does

- Merges into `develop` alone, by squash, the one method `protect-develop` allows, one pull request
  at a time. That ruleset requires no check, so a merge waits for every check to be green and for
  the local checks below to pass: the agent verifies that, nothing else does.
- Merges a patch or minor update without asking once it passes. Asks the user before merging a
  major, a bump whose release notes change something the repository uses, or a provider whose
  `deploy:plan` shows a change; and before closing a pull request that is not stale.
- Never runs a `deploy:*` command that applies, imports or sets a secret. `mise run deploy:plan dev
  <unit>` only reads, and runs when the operator is signed in.

## A worktree for each branch

Every local check and fix runs in a worktree of its own, never in the user's checkout: `mise run
infra:lock` rewrites the lock files of whatever checkout it runs in.

```sh
git fetch origin <branch>
git worktree add --detach ../opos-dep-<N> FETCH_HEAD
cd ../opos-dep-<N> && [ "$(git rev-parse --show-toplevel)" = "$PWD" ] && pnpm install --frozen-lockfile
# ... checks and fix commits ...
git push origin HEAD:<branch>
cd - && git worktree remove ../opos-dep-<N>
```

Run each command of the worktree behind that `cd … &&`, since a failed `cd` leaves the shell in the
user's checkout. `pnpm install` is what the hooks and `node --test scripts/…` need; never link the
user's `node_modules` instead. After the last worktree, `git status` of the user's checkout shows
nothing new.

## 1. Triage

```sh
gh pr list --author app/dependabot --state open --limit 100 \
  --json number,title,labels,headRefName,createdAt,files,statusCheckRollup --jq '.[]
  | select([.labels[].name] | any(. == "github_actions" or . == "docker_compose" or . == "opentofu"))
  | "#\(.number) \(.createdAt[:10]) \(.title)\n  branch \(.headRefName)\n  files \([.files[].path] | join(" "))\n  red \([.statusCheckRollup[] | select(.conclusion == "FAILURE") | .name] | join(" "))"'
```

Sort each pull request into one of these, and report the list, one line each, before merging:

- **Stale**: a file it changes is gone from `develop` (`git ls-tree origin/develop -- <path>` prints
  nothing), its directory has left `dependabot.yml`, or a newer open pull request makes the same
  change. Close it, naming which: `gh pr close <N> --comment "<why>; #<newer> carries the update."`.
  A superseded one Dependabot closes itself.
- **Red**: read the failing job and fix it on the branch (section 3). Never merge red.

  ```sh
  gh pr view <N> --json statusCheckRollup --jq '.statusCheckRollup[] | select(.conclusion == "FAILURE") | .detailsUrl'
  gh run view <run id from that URL> --log-failed | grep -E '✖|AssertionError|Error|error:' | head -30
  ```

- **Siblings**: the same provider in several pull requests, one per module (as
  `hashicorp/kubernetes`). Review them together and merge them one after the other; when it keeps
  happening, propose a group for it in `dependabot.yml` in a pull request of its own.
- **Ready**: green. Review it (section 2).

Oldest first. A merge that touches a lock file or a workflow another open pull request changes may
make that one conflict: `git merge-tree --write-tree origin/develop <its head>` tells before the
merge. Comment `@dependabot rebase` on a conflicting one and wait for its checks again; Dependabot no
longer rebases a branch someone else pushed to, so rebase that one yourself.

## 2. Review

**Every ecosystem.** Read the version jump from the title, or from the files for a group, whose
title names none. For a major, for any action that a workflow runs with a secret or a write token
(the release workflows), and for an image, read the release notes between the two versions (`gh
release view <tag> --repo <owner>/<repo>`, or the changelog) and grep the repository for what they
change: an input, a resource, an attribute, a default. A security fix is a reason to merge sooner,
not to ask.

**OpenTofu.** CI installs no OpenTofu, so no job checks a module: a green pull request says nothing
about the provider. In the worktree:

```sh
mise run infra:lock     # every module's lock for linux_amd64, linux_arm64 and darwin_arm64, ~1.5 min
mise run infra:check    # format, init -lockfile=readonly, validate of every unit, the manifests
```

Expect `infra:lock` to change Dependabot's lock file: it leaves `constraints` at the old version,
and may miss a platform's hashes. Commit what it changes, `chore(infra): lock <provider> <version>
for every platform`, and push. A provider bump changes nothing deployed until an operator applies
the units built on that module; name them in the report:

```sh
grep -l 'infra/modules/<module>"' infra/units/*/terragrunt.hcl | xargs -n1 dirname | xargs -n1 basename
```

The `release` skill carries them into the release notes. When the operator is signed in, `mise run
deploy:plan dev <unit>` should plan no change; a change is a question for the user before the merge.
A group "across N directories" leaves the modules still in their cooldown behind: after the merge,
`grep -h -A1 'source *= *"<provider>"' infra/modules/*/versions.tf | grep version | sort | uniq -c`
shows the versions left, which next week's pull request carries.

**GitHub Actions.** The hash must be the commit of the release the title names:
`gh api repos/<owner>/<repo>/commits/<tag> --jq .sha` equals the new hash, and the trailing comment
(`# v5`) stays as it was. Run `actionlint` on the changed workflows. `scripts/ci-shape.test.mjs`, in
`static`, keeps every action pinned by hash.

**Compose.** CI's `check` and `e2e` start the local stack from `infra/local/compose.yaml`, so their
green covers the new image locally. The clusters run the local stack's imgproxy, the same image and
digest (`scripts/k8s.test.mjs`): an `imgproxy` bump is red in `static` until
`infra/k8s/base/imgproxy.yaml` carries the same `image:` line. Copy it there, check with `node --test
scripts/k8s.test.mjs` and `mise run infra:check`, commit `build(infra): run the clusters' imgproxy at
<version>` and push. Argo CD then runs it in Dev after the merge and in production at the next
release.

## 3. Fix on the branch

A fix goes onto the Dependabot branch in a commit of its own, under the repository's commit rules:
the hooks run (commitlint, Prettier, gitleaks; `tests-first` takes none of these files as code).
After the push, `gh pr checks <N> --watch --fail-fast` again, then review again. A fix that would
need a change beyond the version, such as a removed attribute or a renamed input, goes to the user
first.

## 4. Merge

```sh
gh pr checks <N> --watch --fail-fast
gh pr merge <N> --squash --subject "<header> (#<N>)" --body "<why, for a fix commit>"
```

The squash's header and body are the one commit `develop` keeps, so they name everything the pull
request does, under the commit rules Dependabot's titles break: lowercase, the whole header with
`(#<N>)` at most 72 characters, the type and scope of the table. A bump alone:
`ci(repo): bump jdx/mise-action to 5.5.0 (#267)`, empty body. With a fix:
`build(infra): bump imgproxy to v4.0.27 in the stack and the clusters (#268)`, and a body that says
why (`The clusters run the local stack's imgproxy.`). Remove the worktree after.

Finish with a report: what was merged, closed, fixed or left and why, and for each provider merged
the units an operator applies.
