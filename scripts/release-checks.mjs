#!/usr/bin/env node
// The checks a release of main stands on. A release merges develop's head into main with a merge
// commit; when the merge holds exactly the tree of that head, ci's run of develop's push of it
// checked the very files main now holds, and the push to main need not check them again
// (docs/adr/0126-release-a-merge-of-develop-on-the-checks-its-push-to-develop-passed.md).
//
//   develop <commit>  prints `run=<id>` for ci's job outputs when develop's run of the head the
//                     merge brought passed; nothing otherwise, and a failed lookup only warns, so
//                     ci then checks the push itself
//   main <commit>     passes when ci's run of the push to main passed, or develop's run of the
//                     tree it holds did; fails with an error otherwise, for a release by hand

import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** The jobs of ci a release waits for, the same as the needs of its release jobs. */
export const REQUIRED = ['static', 'check', 'frontend', 'e2e', 'images', 'secrets']

const COMMIT = /^[0-9a-f]{40}$/

/**
 * The id of ci's run of a push of `commit` to `branch` whose latest attempt passed every job of
 * REQUIRED; undefined when there is none.
 */
export async function passedRun(api, repository, branch, commit) {
  const runs = await api(
    `repos/${repository}/actions/workflows/ci.yml/runs?event=push&branch=${branch}&head_sha=${commit}&per_page=1`,
  )
  const run = runs.workflow_runs[0]
  if (!run) return undefined
  const { jobs } = await api(
    `repos/${repository}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`,
  )
  const succeeded = new Set(
    jobs.filter((job) => job.conclusion === 'success').map((job) => job.name),
  )
  return REQUIRED.every((name) => succeeded.has(name)) ? run.id : undefined
}

/**
 * The id of develop's passed run of the head that the merge `commit` brought into main, when the
 * merge holds exactly that head's tree; undefined otherwise. The commits are read from the Git
 * Database endpoint, which carries no patches: `commits/<sha>` holds the patch of every file a
 * release changes, past the megabyte `gh`'s output may fill.
 */
export async function developRun(api, repository, commit) {
  const merge = await api(`repos/${repository}/git/commits/${commit}`)
  if (merge.parents.length !== 2) return undefined
  const head = await api(`repos/${repository}/git/commits/${merge.parents[1].sha}`)
  if (head.tree.sha !== merge.tree.sha) return undefined
  return passedRun(api, repository, 'develop', head.sha)
}

/* node:coverage ignore next 3 */
function githubApi(path) {
  return Promise.resolve(JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8' })))
}

/** `api`, `env`, `out` and `error` are injected by the tests. */
export async function main(
  [command, commit],
  { api = githubApi, env = process.env, out = console.log, error = console.error } = {},
) {
  if (!['develop', 'main'].includes(command) || !COMMIT.test(commit ?? '')) {
    error('Usage: node scripts/release-checks.mjs develop|main <commit>')
    return 64
  }
  const repository = env.GITHUB_REPOSITORY
  if (!repository) {
    error('Usage: GITHUB_REPOSITORY names the repository, as in a workflow')
    return 64
  }
  if (command === 'develop') {
    try {
      const run = await developRun(api, repository, commit)
      if (run) out(`run=${run}`)
    } catch (failure) {
      error(`::warning::Cannot tell whether develop's run checked ${commit}: ${failure.message}`)
    }
    return 0
  }
  const own = await passedRun(api, repository, 'main', commit)
  if (own) {
    out(`ci's run ${own} of the push of ${commit} to main passed ${REQUIRED.join(' ')}`)
    return 0
  }
  const develop = await developRun(api, repository, commit)
  if (develop) {
    out(`ci's run ${develop} of develop passed ${REQUIRED.join(' ')} on the tree ${commit} holds`)
    return 0
  }
  error(
    `::error::Neither ci's run of ${commit} on main nor develop's run of the tree it holds passed ${REQUIRED.join(' ')}`,
  )
  return 1
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2))
}
