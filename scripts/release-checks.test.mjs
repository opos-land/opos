import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { REQUIRED, developRun, main, passedRun } from './release-checks.mjs'

const REPOSITORY = 'opos-land/opos'
const MERGE = 'a'.repeat(40)
const MAIN = 'b'.repeat(40)
const HEAD = 'c'.repeat(40)

/**
 * A GitHub API over `commits` (sha → { tree, parents }) and `runs` (`<branch>/<sha>` → { id, jobs },
 * jobs mapping a name to its conclusion), recording the paths it is asked for. It answers a commit
 * only from the Git Database endpoint, which carries no patches: `commits/<sha>` holds the patch of
 * every file a commit changes, past a megabyte for a release that brings large migrations.
 */
function github({ commits = {}, runs = {} } = {}) {
  const asked = []
  const api = async (path) => {
    asked.push(path)
    const commit = /^repos\/opos-land\/opos\/git\/commits\/(\w+)$/.exec(path)
    if (commit) {
      const found = commits[commit[1]]
      if (!found) throw new Error(`gh: Not Found (HTTP 404) ${path}`)
      return {
        sha: commit[1],
        tree: { sha: found.tree },
        parents: found.parents.map((sha) => ({ sha })),
      }
    }
    const list =
      /^repos\/opos-land\/opos\/actions\/workflows\/ci\.yml\/runs\?event=push&branch=(\w+)&head_sha=(\w+)&per_page=1$/.exec(
        path,
      )
    if (list) {
      const run = runs[`${list[1]}/${list[2]}`]
      return { workflow_runs: run ? [{ id: run.id }] : [] }
    }
    const jobs =
      /^repos\/opos-land\/opos\/actions\/runs\/(\d+)\/jobs\?filter=latest&per_page=100$/.exec(path)
    if (jobs) {
      const run = Object.values(runs).find((candidate) => String(candidate.id) === jobs[1])
      return {
        jobs: Object.entries(run.jobs).map(([name, conclusion]) => ({ name, conclusion })),
      }
    }
    throw new Error(`unexpected ${path}`)
  }
  return { api, asked }
}

const passed = Object.fromEntries(REQUIRED.map((name) => [name, 'success']))

/** A release's merge of develop's head into main, holding exactly the head's tree. */
const release = {
  [MERGE]: { tree: 't1', parents: [MAIN, HEAD] },
  [HEAD]: { tree: 't1', parents: [MAIN] },
}

describe('passedRun', () => {
  it("names ci's run of a push whose latest attempt passed every required job", async () => {
    const { api, asked } = github({ runs: { [`develop/${HEAD}`]: { id: 7, jobs: passed } } })
    assert.equal(await passedRun(api, REPOSITORY, 'develop', HEAD), 7)
    assert.deepEqual(asked, [
      `repos/${REPOSITORY}/actions/workflows/ci.yml/runs?event=push&branch=develop&head_sha=${HEAD}&per_page=1`,
      `repos/${REPOSITORY}/actions/runs/7/jobs?filter=latest&per_page=100`,
    ])
  })

  it('names none when a required job did not pass, was skipped or is missing', async () => {
    for (const jobs of [
      { ...passed, e2e: 'failure' },
      { ...passed, check: 'skipped' },
      { ...passed, secrets: null },
      Object.fromEntries(REQUIRED.slice(1).map((name) => [name, 'success'])),
    ]) {
      const { api } = github({ runs: { [`develop/${HEAD}`]: { id: 7, jobs } } })
      assert.equal(await passedRun(api, REPOSITORY, 'develop', HEAD), undefined)
    }
  })

  it('names none when ci has no run of that push', async () => {
    const { api } = github({ runs: { [`main/${HEAD}`]: { id: 7, jobs: passed } } })
    assert.equal(await passedRun(api, REPOSITORY, 'develop', HEAD), undefined)
  })
})

// docs/adr/0126-release-a-merge-of-develop-on-the-checks-its-push-to-develop-passed.md
describe('developRun', () => {
  it("names develop's passed run of the head a release merged, whose tree the merge holds", async () => {
    const { api, asked } = github({
      commits: release,
      runs: { [`develop/${HEAD}`]: { id: 9, jobs: passed } },
    })
    assert.equal(await developRun(api, REPOSITORY, MERGE), 9)
    assert.deepEqual(asked.slice(0, 2), [
      `repos/${REPOSITORY}/git/commits/${MERGE}`,
      `repos/${REPOSITORY}/git/commits/${HEAD}`,
    ])
  })

  it('names none when the merge changed the tree of the head it brought', async () => {
    const { api } = github({
      commits: { ...release, [MERGE]: { tree: 't2', parents: [MAIN, HEAD] } },
      runs: { [`develop/${HEAD}`]: { id: 9, jobs: passed } },
    })
    assert.equal(await developRun(api, REPOSITORY, MERGE), undefined)
  })

  it('names none for a commit that is no merge of two parents', async () => {
    const { api, asked } = github({
      commits: { [MERGE]: { tree: 't1', parents: [HEAD] } },
      runs: { [`develop/${HEAD}`]: { id: 9, jobs: passed } },
    })
    assert.equal(await developRun(api, REPOSITORY, MERGE), undefined)
    assert.equal(asked.length, 1)
  })

  it("names none when develop's run of the head did not pass", async () => {
    const { api } = github({
      commits: release,
      runs: { [`develop/${HEAD}`]: { id: 9, jobs: { ...passed, e2e: 'failure' } } },
    })
    assert.equal(await developRun(api, REPOSITORY, MERGE), undefined)
  })
})

/** Runs main with `argv` against `world`, collecting what it prints. */
async function run(argv, world, env = { GITHUB_REPOSITORY: REPOSITORY }) {
  const out = []
  const error = []
  const code = await main(argv, {
    api: github(world).api,
    env,
    out: (line) => out.push(line),
    error: (line) => error.push(line),
  })
  return { code, out, error }
}

describe('main', () => {
  it('develop prints the run for the job outputs of ci, or nothing, and passes either way', async () => {
    const world = { commits: release, runs: { [`develop/${HEAD}`]: { id: 9, jobs: passed } } }
    assert.deepEqual(await run(['develop', MERGE], world), {
      code: 0,
      out: ['run=9'],
      error: [],
    })
    assert.deepEqual(await run(['develop', MERGE], { commits: release }), {
      code: 0,
      out: [],
      error: [],
    })
  })

  // A failed lookup must not stop a release whose own checks then run and pass
  it('develop names a failed lookup in a warning and passes, so ci checks the push itself', async () => {
    const { code, out, error } = await run(['develop', MERGE], {})
    assert.equal(code, 0)
    assert.deepEqual(out, [])
    assert.equal(error.length, 1)
    assert.match(error[0], /^::warning::.*Not Found/)
  })

  it("main passes on the push's own passed run of main", async () => {
    const { code, out } = await run(['main', MERGE], {
      runs: { [`main/${MERGE}`]: { id: 5, jobs: passed } },
    })
    assert.equal(code, 0)
    assert.match(out[0], /run 5/)
  })

  it("main passes on develop's passed run of the tree the merge holds", async () => {
    const { code, out } = await run(['main', MERGE], {
      commits: release,
      runs: {
        [`main/${MERGE}`]: { id: 5, jobs: Object.fromEntries(REQUIRED.map((n) => [n, 'skipped'])) },
        [`develop/${HEAD}`]: { id: 9, jobs: passed },
      },
    })
    assert.equal(code, 0)
    assert.match(out[0], /run 9/)
  })

  it('main fails with an error naming the commit when neither run passed', async () => {
    const { code, error } = await run(['main', MERGE], {
      commits: release,
      runs: { [`develop/${HEAD}`]: { id: 9, jobs: { ...passed, check: 'failure' } } },
    })
    assert.equal(code, 1)
    assert.match(error[0], new RegExp(`^::error::.*${MERGE}`))
  })

  it('refuses a commit that is no full hash, an unknown command and a missing repository', async () => {
    for (const argv of [['main', 'HEAD'], ['develop'], ['tag', MERGE], []]) {
      const { code, error } = await run(argv, {})
      assert.equal(code, 64, argv.join(' '))
      assert.match(error[0], /Usage/)
    }
    const { code, error } = await run(['main', MERGE], {}, {})
    assert.equal(code, 64)
    assert.match(error[0], /GITHUB_REPOSITORY/)
  })
})
