import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { main, render, tally } from './turbo-cache-report.mjs'

const fixtures = []
after(() => {
  for (const root of fixtures) rmSync(root, { recursive: true, force: true })
})

const task = (taskId, status, source) => ({
  taskId,
  cache: { status, ...(source ? { source } : {}) },
})

/** A run summary as turbo writes it with TURBO_RUN_SUMMARY, reduced to what the report reads. */
const summary = (command, startTime, tasks) => ({
  execution: { command, startTime },
  tasks,
})

const BUILD = summary('turbo run build', 2, [
  task('@opos/api#build', 'HIT', 'REMOTE'),
  task('@opos/panel#build', 'HIT', 'REMOTE'),
  task('@opos/i18n#i18n:compile', 'HIT', 'LOCAL'),
  task('@opos/portal#build', 'MISS'),
])
const LINT = summary('turbo run typecheck lint --affected', 1, [])

/** A checkout whose .turbo/runs holds `summaries`, and a file for the step summary. */
function checkout(summaries) {
  const root = mkdtempSync(join(tmpdir(), 'turbo-cache-report-'))
  fixtures.push(root)
  mkdirSync(join(root, '.turbo/runs'), { recursive: true })
  summaries.forEach((content, index) =>
    writeFileSync(join(root, `.turbo/runs/run-${index}.json`), JSON.stringify(content)),
  )
  const stepSummary = join(root, 'step-summary.md')
  writeFileSync(stepSummary, '')
  return { root, stepSummary }
}

test('counts the tasks of each run by where their result came from, in the order they ran', () => {
  assert.deepEqual(tally([BUILD, LINT]), [
    { command: 'turbo run typecheck lint --affected', tasks: 0, remote: 0, local: 0, missed: 0 },
    { command: 'turbo run build', tasks: 4, remote: 2, local: 1, missed: 1 },
  ])
})

test('renders a table with a row per run', () => {
  assert.equal(
    render(tally([BUILD])),
    [
      '| Run | Tasks | Remote hits | Local hits | Computed |',
      '| --- | --- | --- | --- | --- |',
      '| `turbo run build` | 4 | 2 | 1 | 1 |',
    ].join('\n'),
  )
})

test("prints the table and adds it to the job's summary on GitHub", () => {
  const { root, stepSummary } = checkout([BUILD, LINT])
  const lines = []
  const status = main([], {
    root,
    env: { GITHUB_STEP_SUMMARY: stepSummary },
    log: (line) => lines.push(line),
  })
  assert.equal(status, 0)
  assert.match(lines.join('\n'), /\| `turbo run build` \| 4 \| 2 \| 1 \| 1 \|/)
  const written = readFileSync(stepSummary, 'utf8')
  assert.match(written, /^### Turbo cache\n\n\| Run \|/)
  assert.ok(
    written.indexOf('typecheck lint') < written.indexOf('turbo run build'),
    'the runs in the order they ran',
  )
})

test('prints the table alone off GitHub, and says so when no run left a summary', () => {
  const { root, stepSummary } = checkout([BUILD])
  const lines = []
  assert.equal(main([], { root, env: {}, log: (line) => lines.push(line) }), 0)
  assert.match(lines.join('\n'), /turbo run build/)
  assert.equal(readFileSync(stepSummary, 'utf8'), '')

  const empty = mkdtempSync(join(tmpdir(), 'turbo-cache-report-'))
  fixtures.push(empty)
  const none = []
  assert.equal(main([], { root: empty, env: {}, log: (line) => none.push(line) }), 0)
  assert.deepEqual(none, ['No turbo run left a summary in .turbo/runs'])
})
