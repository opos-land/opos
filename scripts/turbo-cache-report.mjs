#!/usr/bin/env node
// Says where the results of a job's turbo runs came from: the remote cache, the local one, or
// computed. turbo writes a summary of each run into .turbo/runs when TURBO_RUN_SUMMARY is set, and
// prints the same "cache hit" for a local and a remote hit; CI sets it on every step that reads
// the remote cache and runs this last
// (docs/adr/0111-let-operators-write-to-the-turborepo-remote-cache-from-their-machines.md). It
// reads the summaries' tasks alone, never the user or the commit they also hold.

import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Per run, in the order the runs started: its command and its tasks counted by their source. */
export function tally(summaries) {
  return [...summaries]
    .sort((one, other) => one.execution.startTime - other.execution.startTime)
    .map(({ execution, tasks }) => {
      const hits = (source) =>
        tasks.filter(({ cache }) => cache.status === 'HIT' && cache.source === source).length
      return {
        command: execution.command,
        tasks: tasks.length,
        remote: hits('REMOTE'),
        local: hits('LOCAL'),
        missed: tasks.filter(({ cache }) => cache.status !== 'HIT').length,
      }
    })
}

/** The counts as a Markdown table, a row per run. */
export function render(rows) {
  return [
    '| Run | Tasks | Remote hits | Local hits | Computed |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(
      ({ command, tasks, remote, local, missed }) =>
        `| \`${command}\` | ${tasks} | ${remote} | ${local} | ${missed} |`,
    ),
  ].join('\n')
}

/** `root`, a checkout of its own, `env` and `log(line)` are injected by the tests. */
export function main(_argv, { root = repositoryRoot, env = process.env, log = console.log } = {}) {
  const dir = join(root, '.turbo/runs')
  const files = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.json')) : []
  if (files.length === 0) {
    log('No turbo run left a summary in .turbo/runs')
    return 0
  }
  const table = render(
    tally(files.map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')))),
  )
  log(table)
  if (env.GITHUB_STEP_SUMMARY)
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### Turbo cache\n\n${table}\n`)
  return 0
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
