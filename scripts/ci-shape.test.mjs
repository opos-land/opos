import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { IMAGES } from './release-pin.mjs'
import { REQUIRED } from './release-checks.mjs'

// The shape of the workflows and of the ruleset, read as text: a workflow is YAML and the root has
// no YAML parser, so the checks are regular expressions over the file.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const ci = read('../.github/workflows/ci.yml')
// Dev's images and the write of release/dev, which ci.yml and release-dev.yml call
const devRelease = read('../.github/workflows/_dev-release.yml')
// Dev's release started by hand
const releaseDev = read('../.github/workflows/release-dev.yml')
// Production's images and the write of release/production, which ci.yml and release-production.yml call
const productionRelease = read('../.github/workflows/_production-release.yml')
// Production's release started by hand, or a rollback
const releaseProduction = read('../.github/workflows/release-production.yml')
// The JSON of the README's badges, written into the branch badges
const badges = read('../.github/workflows/badges.yml')
// The weekly check of Stripe's answers against the sandbox kept for CI
const stripeSandbox = read('../.github/workflows/stripe-sandbox.yml')
const workflows = Object.fromEntries(
  readdirSync(new URL('../.github/workflows/', import.meta.url))
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => [name, read(`../.github/workflows/${name}`)]),
)
const ruleset = JSON.parse(read('../.github/rulesets/protect-main.json'))

/** The text of every `run:` step: the one-line form and the block scalar. */
function runBlocks(workflow) {
  const lines = workflow.split('\n')
  const blocks = []
  for (let idx = 0; idx < lines.length; idx++) {
    const match = /^(\s*)(?:- )?run:\s*(.*)$/.exec(lines[idx])
    if (!match) continue
    if (!/^[|>][+-]?$/.test(match[2])) {
      blocks.push(match[2])
      continue
    }
    const body = []
    const indent = match[1].length + (lines[idx].includes('- run:') ? 2 : 0)
    while (idx + 1 < lines.length) {
      const next = lines[idx + 1]
      if (next.trim() !== '' && next.length - next.trimStart().length <= indent) break
      body.push(next)
      idx++
    }
    blocks.push(body.join('\n').trimEnd())
  }
  return blocks
}

/** The contexts a ruleset requires to pass. */
function requiredChecks(rules) {
  return rules.rules
    .filter((rule) => rule.type === 'required_status_checks')
    .flatMap((rule) => rule.parameters.required_status_checks.map((check) => check.context))
}

test("every workflow reads the repository, and no job's own token writes it", () => {
  assert.deepEqual(Object.keys(workflows).sort(), [
    '_dev-release.yml',
    '_production-release.yml',
    'badges.yml',
    'ci.yml',
    'release-dev.yml',
    'release-production.yml',
    'stripe-sandbox.yml',
  ])
  // Dev's pin job writes release/dev with its own token, which its callers grant
  // (docs/adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md)
  // The badges job writes the branch badges with its own
  // (docs/adr/0163-publish-the-readmes-badges-from-a-workflow-that-writes-the-badges-branch.md)
  // The report of the check of Stripe's answers opens an issue on a failure
  // (docs/adr/0185-check-stripes-answers-against-a-sandbox-of-ci-weekly.md)
  const writers = {
    '_dev-release.yml': { pin: 'contents' },
    'badges.yml': { badges: 'contents' },
    'ci.yml': { release: 'contents' },
    'release-dev.yml': { release: 'contents' },
    'stripe-sandbox.yml': { report: 'issues' },
  }
  for (const [name, workflow] of Object.entries(workflows)) {
    assert.match(workflow, /^permissions:\n {2}contents: read\n\n/m, name)
    assert.doesNotMatch(workflow, /id-token/, name)
    // Production's release writes release/production and its tags as the release App, whose token
    // it mints itself (docs/adr/0124-write-productions-release-as-a-github-app-of-the-organisation.md)
    // (the App's token takes its right from an input of the action, permission-contents)
    const granted = [...workflow.matchAll(/^ +(?!permission-)([\w-]+): write$/gm)]
    assert.deepEqual(
      granted.map((match) => match[1]),
      Object.values(writers[name] ?? {}),
      name,
    )
    for (const [writer, right] of Object.entries(writers[name] ?? {})) {
      assert.match(
        job(writer, workflow),
        new RegExp(`^ {4}permissions:\\n {6}${right}: write\\n {4}\\S`, 'm'),
        `${name} ${writer}`,
      )
    }
  }
  // No other job widens the reading right: the remote cache comes from the secrets of an
  // environment, not a sign-in; and the jobs that call a release grant the called workflow nothing
  // more than its pin job takes
  assert.doesNotMatch(job('images', devRelease), /^ {4}permissions:/m)
  assert.doesNotMatch(productionRelease, /^ {4}permissions:/m)
  for (const name of [
    'static',
    'check',
    'frontend',
    'e2e',
    'images',
    'secrets',
    'release-production',
  ]) {
    assert.doesNotMatch(job(name), /^ {4}permissions:/m, name)
  }
  assert.doesNotMatch(job('release', releaseProduction), /^ {4}permissions:/m)
})

// GitHub's list of workflows shows their names: each is its file's, and one that only another
// workflow calls, which nobody runs from the list, starts with an underscore
test('every workflow is named after its file, one only called with an underscore', () => {
  for (const [file, workflow] of Object.entries(workflows)) {
    const name = /^name: (\S+)$/m.exec(workflow)?.[1]
    assert.equal(`${name}.yml`, file, file)
    const onlyCalled = /^on:\n {2}workflow_call:\n/m.test(workflow)
    assert.equal(name.startsWith('_'), onlyCalled, file)
  }
})

test('every action is pinned by a full commit hash', () => {
  for (const [name, workflow] of Object.entries(workflows)) {
    for (const use of workflow.matchAll(/uses: (\S+)/g)) {
      // A workflow of this repository, called at the commit that calls it
      if (use[1].startsWith('./.github/workflows/')) continue
      assert.match(use[1], /@[0-9a-f]{40}$/, name)
    }
  }
  assert.ok([...ci.matchAll(/uses: (\S+)@/g)].length > 0)
})

test('no run step interpolates event data', () => {
  for (const [name, workflow] of Object.entries(workflows)) {
    const blocks = runBlocks(workflow)
    assert.ok(blocks.length > 0, name)
    for (const block of blocks) assert.doesNotMatch(block, /\$\{\{\s*github\./, name)
  }
})

test('the run block reader follows block scalars, folded or not', () => {
  const blocks = runBlocks(
    'jobs:\n  a:\n    steps:\n      - run: one\n      - run: |\n          two\n          three\n        env:\n          X: 1\n      - run: >-\n          four\n',
  )
  assert.deepEqual(blocks, ['one', '          two\n          three', '          four'])
})

test('a job installs only Node and the Supabase CLI unless it enables another tool itself', () => {
  const tools = read('../mise.toml').split('\n[tools]\n')[1].split(/\n\[/)[0]
  const names = [...tools.matchAll(/^(?!#)"?([^"=\s]+)"? = /gm)].map((match) => match[1])
  const others = names.filter((name) => !['node', 'aqua:supabase/cli'].includes(name))
  assert.ok(others.length > 0)
  const disabled = /^env:\n {2}MISE_DISABLE_TOOLS: (\S+)$/m.exec(ci)
  assert.ok(disabled, 'the workflow disables tools for every job')
  assert.deepEqual(disabled[1].split(',').sort(), others.sort())
})

test('static runs the doc links and the migration journal', () => {
  assert.match(job('static'), /check-doc-links\.mjs/)
  assert.match(job('static'), /check-migrations\.mjs --base/)
})

test('the migration journal is checked against the base branch and against the previous push', () => {
  assert.match(ci, /check-migrations\.mjs --base "origin\/\$BASE_REF"/)
  assert.match(ci, /BASE_REF: \$\{\{ github\.base_ref \}\}/)
  assert.match(ci, /check-migrations\.mjs --base "\$BEFORE_SHA"/)
  assert.match(ci, /BEFORE_SHA: \$\{\{ github\.event\.before \}\}/)
})

test('a push that creates a branch skips the journal check against the previous push', () => {
  assert.match(
    ci,
    /if: github\.event_name == 'push' && github\.event\.before != '0{40}'\n\s+run: node scripts\/check-migrations\.mjs --base "\$BEFORE_SHA"/,
  )
})

test('secrets scans the tree and the whole history', () => {
  assert.match(ci, /^ {2}secrets:$/m)
  assert.match(ci, /gitleaks dir/)
  assert.match(ci, /gitleaks git/)
  assert.match(ci, /pnpm audit --audit-level high/)
})

// The checkout fetches every branch; the history scan reads the commit being checked and its
// ancestors alone, so another branch's commits never fail a run that does not carry them
test("secrets scans the checked commit's history, not every branch the checkout fetched", () => {
  const scans = [...ci.matchAll(/gitleaks git \. (.*)$/gm)].map((match) => match[1])
  assert.deepEqual(scans, ['--redact --no-banner --log-opts="--full-history HEAD"'])
})

test('gitleaks comes from mise, in the secrets job alone and before both scans', () => {
  assert.match(read('../mise.toml'), /^"aqua:gitleaks\/gitleaks" = "\d+\.\d+\.\d+"$/m)
  assert.doesNotMatch(ci, /releases\/download|sha256sum/)
  const secrets = job('secrets')
  // The job's own list is the workflow's without gitleaks
  const workflowList = /^env:\n {2}MISE_DISABLE_TOOLS: (\S+)$/m.exec(ci)[1].split(',')
  const jobList = /^ {6}MISE_DISABLE_TOOLS: (\S+)$/m.exec(secrets)
  assert.ok(jobList, 'the secrets job sets its own list of disabled tools')
  assert.deepEqual(
    jobList[1].split(',').sort(),
    workflowList.filter((name) => name !== 'aqua:gitleaks/gitleaks').sort(),
  )
  const mise = secrets.indexOf('jdx/mise-action@')
  assert.ok(mise > 0)
  assert.ok(mise < secrets.indexOf('gitleaks dir . --redact --no-banner'))
  assert.ok(mise < secrets.indexOf('gitleaks git . --redact --no-banner'))
})

// A download that differs from its checksum in mise.lock stops the install
// (docs/adr/0077-lock-the-tools-checksums-in-mise-lock.md)
test('every job installs the tools from mise.lock alone', () => {
  assert.match(ci, /^env:\n(?: {2}.*\n)* {2}MISE_LOCKED: 'true'$/m)
  assert.match(read('../mise.toml'), /^lockfile = true$/m)
})

test('a pull request warns once of the tools of mise.toml with a release past the release age', () => {
  const step = ci.split(/\n(?= {6}- )/).find((chunk) => chunk.includes('mise outdated'))
  assert.ok(step, 'static looks for newer tools')
  assert.ok(job('static').includes(step), 'static looks for newer tools')
  assert.match(step, /^ {6}- if: github\.event_name == 'pull_request'$/m)
  // The release age of the dependencies, the tools CI does not install too, and a token against
  // the rate limit of GitHub's API, which mise reads the releases from
  const minutes = Number(/^minimumReleaseAge: (\d+)$/m.exec(read('../pnpm-workspace.yaml'))?.[1])
  assert.match(step, new RegExp(`^ {10}MISE_MINIMUM_RELEASE_AGE: ${minutes / 24 / 60}d$`, 'm'))
  assert.match(step, /^ {10}MISE_DISABLE_TOOLS: ''$/m)
  assert.match(step, /^ {10}GITHUB_TOKEN: \$\{\{ github\.token \}\}$/m)
  // Every tool in one annotation, and a failure to look one warning that fails nothing
  const [block] = runBlocks(step)
  assert.match(block, /mise outdated --bump --json/)
  assert.match(block, /join\(", "\)/)
  assert.equal(block.match(/::warning /g)?.length, 2)
  assert.doesNotMatch(block, /\b(for|while)\b/)
  assert.match(block, /exit 0/)
})

test('mise.lock holds a checksum of every tool of mise.toml for every platform', () => {
  const toml = read('../mise.toml')
  const tools = toml.split('\n[tools]\n')[1].split(/\n\[/)[0]
  const pins = [...tools.matchAll(/^(?!#)"?([^"=\s]+)"? = "([^"]+)"/gm)]
  const platforms = JSON.parse(/^lockfile_platforms = (\[.*\])$/m.exec(toml)[1])
  assert.deepEqual(platforms.sort(), ['linux-x64', 'macos-arm64', 'windows-x64'])
  const lock = read('../mise.lock')
  for (const [, name, version] of pins) {
    const quoted = name.includes(':') ? `"${name}"` : name
    const head = `[[tools.${quoted}]]\nversion = "${version}"\n`
    assert.ok(lock.includes(head), `mise.lock locks ${name} ${version}`)
    const entry = lock.slice(lock.indexOf(head)).split('\n[[')[0]
    for (const platform of platforms) {
      assert.match(
        entry,
        new RegExp(`\\."platforms\\.${platform}"\\]\\nchecksum = "sha256:[0-9a-f]{64}"`),
        `${name} on ${platform}`,
      )
    }
  }
})

test('lefthook scans the staged changes for secrets before a commit', () => {
  assert.match(
    read('../lefthook.yml'),
    /run: gitleaks git --pre-commit --staged --redact --no-banner/,
  )
})

test('gitleaks keeps its default rules', () => {
  const gitleaks = read('../.gitleaks.toml')
  assert.match(gitleaks, /\[extend\]\s*\n\s*useDefault = true/)
})

/** The `[[allowlists]]` tables of the gitleaks configuration, each as its text and path entries. */
function gitleaksAllowlists() {
  return read('../.gitleaks.toml')
    .split('[[allowlists]]')
    .slice(1)
    .map((text) => {
      const list = /paths = \[([^\]]*)\]/.exec(text)
      assert.ok(list, 'an allowlist names its paths')
      const entries = [...list[1].matchAll(/'''(.*?)'''|"([^"]*)"/g)].map((m) => m[1] ?? m[2])
      assert.ok(entries.length > 0)
      // a path entry is a regular expression: strip its anchors and escapes before comparing
      const paths = entries.map((entry) =>
        entry.replace(/^\^/, '').replace(/\$$/, '').replaceAll('\\', ''),
      )
      return { text, paths }
    })
}

test('a history allowlist needs both a listed commit and a listed path', () => {
  const histories = gitleaksAllowlists().filter(({ text }) => text.includes('commits = ['))
  assert.equal(histories.length, 3)
  for (const { text } of histories) assert.match(text, /condition = "AND"/)
  const gitleaks = read('../.gitleaks.toml')
  for (const short of [
    '7e5f8cc',
    '4149f7b',
    '218ab5d',
    '382189a',
    '5965ad6',
    '3321ce2',
    '670cf95',
    '293b97a',
    '053eb82',
  ]) {
    assert.match(gitleaks, new RegExp(`"${short}[0-9a-f]{33}"`))
  }
})

test('the commit that once held the demo secret is allowed for the seed alone', () => {
  const seed = gitleaksAllowlists().find(({ text }) => text.includes('293b97a'))
  assert.deepEqual(seed.paths, ['packages/db/src/seed.ts'])
})

test('the commit that wrote out the names of the secrets is allowed for the stack alone', () => {
  const names = gitleaksAllowlists().find(({ text }) => text.includes('053eb82'))
  assert.deepEqual(names.paths, ['infra/live/dev/terragrunt.stack.hcl'])
})

test('only the test fixtures are allowed by path alone, wherever a squash merge puts them', () => {
  const fixtures = gitleaksAllowlists().filter(({ text }) => !text.includes('commits = ['))
  assert.equal(fixtures.length, 1)
  assert.deepEqual(fixtures[0].paths.sort(), [
    'apps/api/src/modules/payments/przelewy24/account.test.ts',
    'apps/portal/src/features/shop/pages/order-link-page.test.tsx',
    'packages/db/src/totp.test.ts',
    'scripts/bff-boundary.test.mjs',
  ])
})

test('no allowlist covers a path beyond the files the hits are in', () => {
  const allowed = new Set([
    'apps/api/.env.example',
    'apps/api/src/modules/payments/przelewy24/account.test.ts',
    'apps/portal/src/features/shop/pages/order-link-page.test.tsx',
    'docs/PLAN.md',
    'infra/live/dev/terragrunt.stack.hcl',
    'packages/db/src/seed.ts',
    'packages/db/src/totp.test.ts',
    'scripts/bff-boundary.test.mjs',
  ])
  for (const { paths } of gitleaksAllowlists()) {
    for (const path of paths) assert.ok(allowed.has(path), `unexpected allowlist path ${path}`)
  }
})

/** The text of one job of a workflow, ci by default: from its name to the next job at the same depth. */
const job = (name, workflow = ci) => {
  const start = workflow.search(new RegExp(`^ {2}${name}:$`, 'm'))
  assert.notEqual(start, -1, name)
  const rest = workflow.slice(start + 1)
  const end = rest.search(/^ {2}\S/m)
  return end === -1 ? rest : rest.slice(0, end)
}

test('check and e2e set up the stack with stack:init, before the database steps', () => {
  for (const name of ['check', 'e2e']) {
    const steps = job(name)
    const init = steps.indexOf('- run: pnpm stack:init')
    assert.notEqual(init, -1, name)
    assert.ok(init < steps.indexOf('- run: pnpm db:migrate'), name)
    assert.ok(init < steps.indexOf('pnpm db:seed'), name)
  }
})

// A job skipped by its `if` passes a required check; one whose scope failed or was never asked runs.
// A pull request into any branch but main never runs it, Dependabot's aside, which always does: a
// push to develop does, before Dev's release
// (docs/adr/0086-skip-the-e2e-job-on-a-pull-request-it-cannot-fail.md,
// docs/adr/0134-run-e2e-only-on-a-push-a-pull-request-into-main-and-dependabots.md)
test("e2e runs on a push, on Dependabot's pull request, and on one into main unless its scope says it cannot fail it", () => {
  const e2e = job('e2e')
  assert.deepEqual(needs(e2e), ['scope', 'static'])
  assert.match(
    e2e,
    /^ {4}if: \$\{\{ !cancelled\(\) && \(github\.event_name == 'push' \|\| github\.base_ref == 'main' \|\| github\.event\.pull_request\.user\.login == 'dependabot\[bot\]'\) && needs\.scope\.outputs\.e2e != 'false' && needs\.static\.result == 'success' \}\}$/m,
  )
})

// A release's merge of develop holds the very tree develop's push checked: the push to main skips
// the checks and releases at once; anything else, a failed lookup included, checks the push itself
// (docs/adr/0126-release-a-merge-of-develop-on-the-checks-its-push-to-develop-passed.md)
test("a push to main that holds a tree develop's push checked skips the checks", () => {
  const tested = job('tested')
  // Skipped, it would skip every job after it that keeps the default status check, Dev's release
  // among them: it runs on every event, and only its step stands aside
  assert.doesNotMatch(tested, /^ {4}if:/m)
  assert.match(tested, /^ {4}permissions:\n {6}actions: read\n {6}contents: read\n {4}\S/m)
  assert.match(tested, /^ {4}outputs:\n {6}run: \$\{\{ steps\.develop\.outputs\.run \}\}$/m)
  const find = step('tested', '- id: develop')
  assert.match(find, /if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/)
  assert.match(find, /node scripts\/release-checks\.mjs develop "\$COMMIT" >> "\$GITHUB_OUTPUT"/)
  assert.match(find, /COMMIT: \$\{\{ github\.sha \}\}/)
  assert.match(find, /GH_TOKEN: \$\{\{ github\.token \}\}/)
  const checkout = step('tested', '- uses: actions/checkout@')
  assert.match(checkout, /if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/)

  for (const name of ['static', 'secrets']) {
    const body = job(name)
    assert.deepEqual(needs(body), ['tested'], name)
    assert.match(
      body,
      /^ {4}if: \$\{\{ !cancelled\(\) && needs\.tested\.outputs\.run == '' \}\}$/m,
      name,
    )
  }
  // Skipped with static, as static is with tested
  for (const name of ['check', 'frontend', 'images']) {
    const body = job(name)
    assert.deepEqual(needs(body), ['static'], name)
    assert.match(
      body,
      /^ {4}if: \$\{\{ !cancelled\(\) && needs\.static\.result == 'success' \}\}$/m,
      name,
    )
  }
  // The jobs ci's release waits for are those the script requires of develop's run
  assert.deepEqual(needs(job('release')).sort(), [...REQUIRED].sort())
})

// A skipped job skips every job after it in the chain of needs that keeps the default status check,
// the release of a push included: on a push scope runs, and only its steps stand aside
test('scope diffs a pull request into main against main, and otherwise runs without a step', () => {
  const scope = job('scope')
  assert.doesNotMatch(scope, /^ {4}if:/m)
  assert.match(scope, /^ {4}outputs:\n {6}e2e: \$\{\{ steps\.e2e\.outputs\.e2e \}\}$/m)
  const checkout = step('scope', '- uses: actions/checkout@')
  assert.match(checkout, /if: github\.event_name == 'pull_request' && github\.base_ref == 'main'/)
  assert.match(checkout, /fetch-depth: 0/)
  const diff = step('scope', '- id: e2e')
  assert.match(diff, /if: github\.event_name == 'pull_request' && github\.base_ref == 'main'/)
  assert.match(diff, /run: node scripts\/e2e-scope\.mjs --base "origin\/\$BASE_REF"/)
  assert.match(diff, /BASE_REF: \$\{\{ github\.base_ref \}\}/)
  // Node of the runner: the script needs no dependency, and the job installs none
  assert.doesNotMatch(scope, /mise-action|pnpm install/)
})

test('a push to develop runs e2e before its release, which never takes a skipped e2e', () => {
  assert.ok(needs(job('release')).includes('e2e'))
  assert.doesNotMatch(job('release'), /always\(\)|!cancelled\(\)/)
})

/** The run steps of a job, each step's first line. */
const runs = (name) =>
  [...job(name).matchAll(/^ {6}- (?:if: .*\n {8})?run: (.+)$/gm)].map((match) => match[1])

// What needs neither the stack nor a build fails the run in a minute: the jobs that start the stack,
// build or test wait for it, and a failure skips them instead of leaving them running for minutes
test('static runs the checks that need no stack, and every job that needs one waits for it', () => {
  const fast = [
    'pnpm deps:licenses',
    'pnpm format:check',
    'pnpm test:scripts',
    'node .claude/skills/docs-sync/scripts/check-doc-links.mjs',
    'node scripts/tests-first.mjs --base "origin/$BASE_REF"',
    'node scripts/check-migrations.mjs --base "origin/$BASE_REF"',
    'node scripts/check-migrations.mjs --base "$BEFORE_SHA"',
    'pnpm i18n:check',
  ]
  const own = runs('static')
  for (const command of fast) {
    assert.ok(own.includes(command), `static runs ${command}`)
    for (const name of ['check', 'frontend', 'e2e', 'images']) {
      assert.ok(!runs(name).includes(command), `${name} leaves ${command} to static`)
    }
  }
  assert.doesNotMatch(
    job('static'),
    /stack:|db:|turbo run (typecheck|lint|test|build)|pnpm build|docker/,
  )
  // tests-first and the migration journal diff against the base branch and need the history
  assert.match(step('static', '- uses: actions/checkout@'), /fetch-depth: 0/)
  for (const name of ['check', 'frontend', 'e2e', 'images']) {
    assert.ok(needs(job(name)).includes('static'), name)
  }
})

test('no job starts the stack through compose', () => {
  assert.doesNotMatch(ci, /docker compose/)
})

// The runner hands out ports of its ephemeral range to outgoing connections; one on a port of the
// stack fails supabase start with "address already in use", and a closed one keeps its port in
// TIME_WAIT for 60 seconds, which blocks the bind even with SO_REUSEADDR. Reserved in the job's
// first step, the ports stay out of every connection the job's steps open; the wait outlasts those
// the runner opened before the first step
test('check and e2e reserve every port of the local Supabase stack first, and wait for them to be free', () => {
  const ports = [
    ...read('../supabase/config.toml').matchAll(/^(?:shadow_|smtp_)?port = (\d+)$/gm),
  ].map((match) => Number(match[1]))
  assert.ok(ports.length > 0)
  for (const name of ['check', 'e2e']) {
    const steps = job(name)
    const match = /sudo sysctl -w net\.ipv4\.ip_local_reserved_ports=(\d+)-(\d+)/.exec(steps)
    assert.ok(match, name)
    const [low, high] = [Number(match[1]), Number(match[2])]
    for (const port of ports) assert.ok(low <= port && port <= high, `${name}: ${port}`)
    const first = /^ {6}- /m.exec(steps.slice(steps.indexOf('    steps:')))
    assert.ok(first, name)
    assert.equal(
      steps.indexOf('- run: sudo sysctl', steps.indexOf('    steps:')),
      steps.indexOf('    steps:') + first.index + 6,
      `${name}: the reservation is the first step`,
    )
    const filter = `sport >= :${low} and sport <= :${high}`
    const wait = steps.indexOf(`ss -Htan '( ${filter} )'`)
    assert.ok(wait > match.index, `${name}: waits for the reserved ports to be free`)
    assert.ok(wait < steps.indexOf('- run: pnpm stack:init'), name)
    assert.ok(steps.includes(`sudo ss -Htanp '( ${filter} )'`), `${name}: names what holds a port`)
  }
})

// The check of the images curls its own containers on 127.0.0.1, and each closed connection keeps
// its port of the ephemeral range in TIME_WAIT for 60 seconds; a fixed host port that one of them
// drew fails the next container's bind. Docker draws a port it picks itself again when the bind
// fails, and never one it was given
test('the check of the images publishes no fixed host port, and the images job runs it', () => {
  assert.match(job('images'), /- run: infra\/docker\/check\.sh$/m)
  const check = read('../infra/docker/check.sh')
  const published = [...check.matchAll(/-p (\S+)/g)].map((match) => match[1])
  assert.ok(published.length > 0)
  for (const mapping of published) assert.match(mapping, /^127\.0\.0\.1::\d+$/, mapping)
})

test('the built api starts from the .env that stack:init wrote', () => {
  assert.match(job('check'), /node --env-file=apps\/api\/\.env apps\/api\/dist\/main\.js/)
  assert.doesNotMatch(ci, /--env-file=apps\/api\/\.env\.example/)
})

test('secrets reads the whole history', () => {
  const secrets = ci.slice(ci.search(/^ {2}secrets:$/m))
  assert.match(secrets, /fetch-depth: 0/)
})

// A push, a pull request into main and Dependabot's compute every task themselves: what operators'
// machines wrote to the remote cache only ever stands in on another pull request into develop
// (docs/adr/0111-let-operators-write-to-the-turborepo-remote-cache-from-their-machines.md,
// docs/adr/0134-run-e2e-only-on-a-push-a-pull-request-into-main-and-dependabots.md)
const FORCE =
  /TURBO_FORCE: \$\{\{ github\.event_name == 'push' \|\| github\.base_ref == 'main' \|\| github\.event\.pull_request\.user\.login == 'dependabot\[bot\]' \}\}$/m

test("a push, a pull request into main and Dependabot's run every turbo step uncached", () => {
  for (const [name, first] of [
    ['check', '- run: pnpm turbo run typecheck lint ${TURBO_ARGS:+"$TURBO_ARGS"}'],
    ['check', '- run: pnpm turbo run test'],
    ['check', '- run: pnpm build'],
    ['frontend', '- run: pnpm turbo run test'],
  ]) {
    assert.match(step(name, first), FORCE, first)
  }
  assert.doesNotMatch(ci, /TURBO_FORCE: \$\{\{ github\.event_name == 'push' \}\}/)
})

test("a pull request but Dependabot's runs the tests on what it affects, and a push or one into main uncached, in each turbo step", () => {
  for (const [name, first] of [
    ['check', '- run: pnpm turbo run typecheck lint ${TURBO_ARGS:+"$TURBO_ARGS"}'],
    ['check', '- run: pnpm turbo run test'],
    ['frontend', '- run: pnpm turbo run test'],
  ]) {
    const text = step(name, first)
    assert.match(text.split('\n')[0], /\$\{TURBO_ARGS:\+"\$TURBO_ARGS"\}$/, first)
    assert.match(
      text,
      /TURBO_ARGS: \$\{\{ github\.event_name == 'pull_request' && github\.event\.pull_request\.user\.login != 'dependabot\[bot\]' && '--affected' \|\| '' \}\}/,
      first,
    )
    assert.match(text, FORCE, first)
    assert.match(text, /TURBO_SCM_BASE: /, first)
  }
})

/** The text of one step of a job, from the line that starts it to the next step. */
const step = (name, first) => {
  const steps = job(name)
  const start = steps.indexOf(first)
  assert.notEqual(start, -1, first)
  const end = steps.indexOf('\n      - ', start + 1)
  return end === -1 ? steps.slice(start) : steps.slice(start, end)
}

test('check and frontend enter the environment that writes to the remote cache only on a push, and record no deployment', () => {
  for (const name of ['check', 'frontend']) {
    assert.match(
      job(name),
      /^ {4}environment:\n {6}name: \$\{\{ github\.event_name == 'push' && 'cache-write' \|\| 'cache-read' \}\}\n {6}deployment: false\n {4}steps:$/m,
      name,
    )
  }
  for (const name of ['e2e', 'secrets']) assert.doesNotMatch(job(name), /^ {4}environment:/m, name)
})

test('OpenTofu writes both environments of check, and only develop and main enter the one that writes', () => {
  const unit = read('../infra/live/dev/terragrunt.stack.hcl')
  assert.match(unit, /^ {6}"cache-write" += \{$/m)
  assert.match(unit, /^ {6}"cache-read" += \{$/m)
  const env = read('../infra/live/dev/env.yaml')
  const branches = /^ {2}write_branches:\n((?: {4}- \S+\n)+)/m.exec(env)
  assert.ok(branches, 'cache.write_branches in env.yaml')
  assert.deepEqual([...branches[1].matchAll(/- (\S+)/g)].map((match) => match[1]).sort(), [
    'develop',
    'main',
  ])
})

test('every step that runs turbo tasks gets the remote cache of its environment, and never an empty cache mode', () => {
  for (const [name, first] of [
    ['check', '- run: pnpm turbo run typecheck lint ${TURBO_ARGS:+"$TURBO_ARGS"}'],
    ['check', '- run: pnpm turbo run test'],
    ['check', '- run: pnpm build'],
    ['frontend', '- run: pnpm turbo run test'],
  ]) {
    const text = step(name, first)
    assert.match(text, /TURBO_API: \$\{\{ vars\.TURBO_API \}\}$/m, first)
    assert.match(text, /TURBO_TEAM: opos$/m, first)
    assert.match(text, /TURBO_TOKEN: \$\{\{ secrets\.TURBO_TOKEN \}\}$/m, first)
    assert.match(
      text,
      /TURBO_REMOTE_CACHE_SIGNATURE_KEY: \$\{\{ secrets\.TURBO_REMOTE_CACHE_SIGNATURE_KEY \}\}$/m,
      first,
    )
    // turbo reads an empty mode as "no cache at all"
    assert.match(
      text,
      /TURBO_CACHE: \$\{\{ github\.event_name == 'push' && 'local:rw,remote:rw' \|\| 'local:rw,remote:r' \}\}/,
      first,
    )
  }
})

test('each step that reads the remote cache leaves a summary, which its job reports at its end', () => {
  for (const [name, first] of [
    ['check', '- run: pnpm turbo run typecheck lint ${TURBO_ARGS:+"$TURBO_ARGS"}'],
    ['check', '- run: pnpm turbo run test'],
    ['check', '- run: pnpm build'],
    ['frontend', '- run: pnpm turbo run test'],
  ]) {
    assert.match(step(name, first), /TURBO_RUN_SUMMARY: true$/m, first)
  }
  for (const name of ['check', 'frontend']) {
    // Last, and also after a failure, which is when where a result came from matters most
    assert.match(
      job(name),
      /\n {6}- if: always\(\)\n {8}run: node scripts\/turbo-cache-report\.mjs\n*$/,
      name,
    )
  }
})

test('no run step holds a secret', () => {
  for (const [name, workflow] of Object.entries(workflows)) {
    for (const block of runBlocks(workflow)) assert.doesNotMatch(block, /secrets\./, name)
  }
})

test('turbo signs what it stores in the remote cache and verifies what it takes from it', () => {
  assert.equal(JSON.parse(read('../turbo.json')).remoteCache.signature, true)
})

test('the tests get a step of their own, on a runner that also hosts the stack', () => {
  assert.doesNotMatch(ci, /turbo run [^\n]*\btest\b[^\n]*\b(typecheck|lint)\b/)
  assert.doesNotMatch(ci, /turbo run [^\n]*\b(typecheck|lint)\b[^\n]*\btest\b/)
  const steps = job('check')
  assert.ok(
    steps.indexOf('pnpm turbo run typecheck lint') < steps.indexOf('pnpm turbo run test'),
    'the tests run after typecheck and lint',
  )
})

/** The packages a `pnpm turbo run test` step of `name` names in its filters, negated or not. */
const testFilters = (name) => {
  const text = step(name, '- run: pnpm turbo run test')
  const line = text.split('\n')[0]
  return {
    line,
    included: [...line.matchAll(/--filter=(@opos\/[\w-]+)/g)].map((match) => match[1]).sort(),
    excluded: [...line.matchAll(/'--filter=!(@opos\/[\w-]+)'/g)].map((match) => match[1]).sort(),
  }
}

// The frontends' tests need no stack and would take its runner's cores from the API tests
test('the frontends test in a job of their own without the stack, and check tests the rest', () => {
  const frontends = readdirSync(new URL('../apps/', import.meta.url))
    .filter((name) => name !== 'api')
    .map((name) => `@opos/${name}`)
    .sort()
  const frontend = testFilters('frontend')
  assert.deepEqual(frontend.included, frontends)
  assert.deepEqual(frontend.excluded, [])
  assert.match(frontend.line, /\$\{TURBO_ARGS:\+"\$TURBO_ARGS"\}$/)
  const check = testFilters('check')
  assert.deepEqual(check.excluded, frontends)
  assert.deepEqual(check.included, [])
  assert.match(check.line, /\$\{TURBO_ARGS:\+"\$TURBO_ARGS"\}$/)
  assert.doesNotMatch(job('frontend'), /stack:|db:/)
  // turbo --affected diffs against the base branch and needs the history
  assert.match(step('frontend', '- uses: actions/checkout@'), /fetch-depth: 0/)
})

test('the API tests wait for the schema tests, which hold table locks, with the settings of test', () => {
  const { tasks } = JSON.parse(read('../turbo.json'))
  const { dependsOn, ...settings } = tasks['@opos/api#test']
  assert.ok(dependsOn.includes('@opos/db#test'))
  const { dependsOn: shared, ...rest } = tasks.test
  for (const task of shared) assert.ok(dependsOn.includes(task), task)
  // All of them but the worker count of the pre-push hook, which the API's own count replaces
  const workers = rest.passThroughEnv.filter((name) => name !== 'VITEST_MAX_WORKERS')
  assert.deepEqual(settings, { ...rest, passThroughEnv: workers })
})

// The schema tests share one database and clean up after each file, so one file runs at a time;
// VITEST_MAX_WORKERS overrides fileParallelism, and would run them side by side
test('the schema tests run one file at a time, with the settings of test but the worker count', () => {
  const { tasks } = JSON.parse(read('../turbo.json'))
  const { passThroughEnv, ...rest } = tasks.test
  assert.deepEqual(tasks['@opos/db#test'], {
    ...rest,
    passThroughEnv: passThroughEnv.filter((name) => name !== 'VITEST_MAX_WORKERS'),
  })
  assert.match(read('../packages/db/vitest.config.ts'), /fileParallelism: false,/)
})

test("the pre-push hook's worker count reaches every test task but the API's and the schema's", () => {
  const turbo = JSON.parse(read('../turbo.json'))
  assert.ok(!(turbo.globalPassThroughEnv ?? []).includes('VITEST_MAX_WORKERS'))
  assert.ok(turbo.tasks.test.passThroughEnv.includes('VITEST_MAX_WORKERS'))
  for (const task of ['@opos/api#test', '@opos/db#test'])
    assert.ok(!turbo.tasks[task].passThroughEnv.includes('VITEST_MAX_WORKERS'), task)
  assert.match(
    read('../lefthook.yml'),
    /VITEST_MAX_WORKERS="\$\{VITEST_MAX_WORKERS:-4\}" node scripts\/memory-cap\.mjs node scripts\/deploy\.mjs cache:run /,
  )
})

test('the API tests have time for several real sign-ins and for a hook that starts the API', () => {
  const config = read('../apps/api/vitest.config.ts')
  assert.match(config, /testTimeout: 15_000/)
  assert.match(config, /hookTimeout: 30_000/)
})

test('the API tests run on eight workers at most, each a whole API with pools of its own', () => {
  const config = read('../apps/api/vitest.config.ts')
  assert.match(config, /const MAX_WORKERS = 8\n/)
  assert.match(
    config,
    /maxWorkers: Math\.max\(1, Math\.min\(MAX_WORKERS, availableParallelism\(\) - 1\)\),/,
  )
})

test('the test files that write the admin log run one after another, each in a group of its own', () => {
  const config = read('../apps/api/vitest.config.ts')
  const list = /const ADMIN_LOG_TESTS = \[([^\]]*)\]/.exec(config)
  assert.ok(list, 'the config names the files')
  const named = [...list[1].matchAll(/'([^']+)'/g)].map((match) => match[1])
  // An admin of a test is granted the role, which the log records: a file that takes anything
  // from the admin helpers writes the log
  const tests = new URL('../apps/api/test/', import.meta.url)
  const writers = readdirSync(tests)
    .filter((name) => name.endsWith('.test.ts'))
    .filter((name) => readFileSync(new URL(name, tests), 'utf8').includes("from './admins'"))
    .map((name) => `test/${name}`)
  assert.deepEqual(named.sort(), writers.sort())
  assert.match(config, /exclude: \[STORAGE_TESTS, \.\.\.ADMIN_LOG_TESTS, SANDBOX_TESTS\],/)
  assert.match(config, /ADMIN_LOG_TESTS\.map\(\(file, index\) =>/)
  // A group that included nothing would leave its file out of every project, and the run green
  assert.match(config, /include: \[file\],/)
  assert.match(config, /sequence: \{ groupOrder: 2 \+ index \}/)
  // VITEST_MAX_WORKERS, which the pre-push hook sets, overrides a project's fileParallelism
  assert.doesNotMatch(config, /fileParallelism:/)
})

test("the check of Stripe's answers runs alone, never with the API tests", () => {
  const config = read('../apps/api/vitest.config.ts')
  assert.match(config, /^const SANDBOX_TESTS = 'test\/sandbox\/\*\*'$/m)
  assert.match(config, /exclude: \[[^\]]*\bSANDBOX_TESTS\],/)
  const sandbox = read('../apps/api/vitest.sandbox.config.ts')
  assert.match(sandbox, /include: \['test\/sandbox\/\*\*\/\*\.test\.ts'\],/)
  // It needs no stack: neither the .env files nor the setup of the API tests
  assert.doesNotMatch(sandbox, /setupFiles|readEnv|parseEnv/)
  const api = JSON.parse(read('../apps/api/package.json')).scripts
  assert.equal(api['test:sandbox'], 'vitest run --config vitest.sandbox.config.ts')
  assert.equal(api.test, 'vitest run')
})

// A job skipped because static failed passes a required check: static is required itself
test('the ruleset requires static, check, e2e, frontend and secrets', () => {
  assert.deepEqual(requiredChecks(ruleset).sort(), [
    'check',
    'e2e',
    'frontend',
    'secrets',
    'static',
  ])
})

test('the ruleset targets main, forbids deletion and force pushes and requires a pull request', () => {
  assert.equal(ruleset.name, 'protect-main')
  assert.equal(ruleset.target, 'branch')
  assert.deepEqual(ruleset.conditions.ref_name.include, ['refs/heads/main'])
  const types = ruleset.rules.map((rule) => rule.type)
  for (const type of ['deletion', 'non_fast_forward', 'pull_request'])
    assert.ok(types.includes(type))
  const pullRequest = ruleset.rules.find((rule) => rule.type === 'pull_request')
  assert.equal(pullRequest.parameters.required_approving_review_count, 0)
})

// A release keeps develop's commits on main as they are, so the next release pull request shows
// only what is new; develop keeps one commit per pull request
// (docs/adr/0125-merge-a-release-into-main-with-a-merge-commit-and-a-branch-into-develop-by-squash.md)
test('main takes a pull request by merge commit alone, and develop by squash alone', () => {
  const methods = (rules) =>
    rules.rules.find((rule) => rule.type === 'pull_request').parameters.allowed_merge_methods
  assert.deepEqual(methods(ruleset), ['merge'])

  const develop = JSON.parse(read('../.github/rulesets/protect-develop.json'))
  assert.equal(develop.name, 'protect-develop')
  assert.equal(develop.target, 'branch')
  assert.equal(develop.enforcement, 'active')
  assert.deepEqual(develop.conditions.ref_name.include, ['refs/heads/develop'])
  assert.deepEqual(methods(develop), ['squash'])
  assert.equal(
    develop.rules.find((rule) => rule.type === 'pull_request').parameters
      .required_approving_review_count,
    0,
  )
  // On a pull request into develop CI blocks nothing
  assert.deepEqual(requiredChecks(develop), [])
  assert.deepEqual(develop.bypass_actors, [])
})

test('the repository allows the merge commit and the squash that the rulesets ask for', () => {
  const repository = JSON.parse(read('../.github/repository.json'))
  assert.deepEqual(repository, {
    allow_merge_commit: true,
    allow_squash_merge: true,
    allow_rebase_merge: true,
    // Both commits take the pull request's title and description: a squash into develop and a
    // release's merge into main, whose description becomes the release's notes
    // (docs/adr/0175-carry-the-release-pull-requests-notes-into-its-merge-commit-and-release.md)
    merge_commit_title: 'PR_TITLE',
    merge_commit_message: 'PR_BODY',
    squash_merge_commit_title: 'PR_TITLE',
    squash_merge_commit_message: 'PR_BODY',
  })
})

test('check builds both applications against the control address and scans them', () => {
  const steps = job('check')
  const build = steps.indexOf('- run: pnpm build')
  assert.notEqual(build, -1)
  const environment = steps.slice(build, steps.indexOf('- name: start the built api'))
  assert.match(environment, /VITE_API_URL: https:\/\/opos-control\.invalid/)
  assert.match(environment, /VITE_PORTAL_URL: https:\/\/opos-control\.invalid/)
  assert.match(environment, /VITE_PANEL_URL: https:\/\/opos-control\.invalid/)
  assert.match(environment, /SUPABASE_SECRET_KEY: opos-canary-secret-x/)
  assert.ok(build < steps.indexOf('- run: node scripts/bff-boundary.mjs --dist'))
})

test('the build task hashes the control address, the canary and the .env files, so no cache stands in', () => {
  const { tasks } = JSON.parse(read('../turbo.json'))
  assert.ok(tasks.build.env.includes('VITE_API_URL'))
  assert.ok(tasks.build.env.includes('VITE_PORTAL_URL'))
  assert.ok(tasks.build.env.includes('VITE_PANEL_URL'))
  assert.ok(tasks.build.env.includes('SUPABASE_SECRET_KEY'))
  assert.ok(!(tasks.build.passThroughEnv ?? []).includes('SUPABASE_SECRET_KEY'))
  assert.ok(tasks.build.inputs.includes('$TURBO_DEFAULT$'))
  assert.ok(tasks.build.inputs.includes('.env*'))
})

test('the pre-push hook runs its tasks under a memory cap, with the remote cache, and on the local one when signed out', () => {
  const hook = /^ {4}- name: typecheck and test\n {6}run: (.+)$/m.exec(read('../lefthook.yml'))
  assert.ok(hook, 'the typecheck and test job of pre-push')
  assert.match(
    hook[1],
    /^VITEST_MAX_WORKERS="\$\{VITEST_MAX_WORKERS:-4\}" node scripts\/memory-cap\.mjs node scripts\/deploy\.mjs cache:run dev typecheck test --filter=\.\.\.\[origin\/develop\] --concurrency="\$\{TURBO_CONCURRENCY:-2\}" --or-local$/,
  )
})

// A mistake test:scripts finds, such as a decision record's number, stops the push in seconds,
// before the typecheck and the tests of the stack
test('the pre-push hook runs the script tests first and stops at the first failure', () => {
  const lefthook = read('../lefthook.yml')
  const prePush = lefthook.slice(lefthook.search(/^pre-push:$/m))
  assert.match(prePush, /^pre-push:\n(?: {2}#.*\n)* {2}piped: true\n/)
  const jobs = [...prePush.matchAll(/^ {4}- name: (.+)\n {6}run: (.+)$/gm)].map((match) => match[2])
  assert.equal(jobs[0], 'pnpm test:scripts')
  // The migration journal takes a second too; the typecheck and the tests come last
  assert.equal(jobs[1], 'node scripts/check-migrations.mjs --merge-base origin/develop')
  assert.match(jobs.at(-1), /cache:run dev typecheck test/)
})

test('the root typecheck, lint and test run two tasks at a time unless the environment says otherwise', () => {
  const { scripts } = JSON.parse(read('../package.json'))
  const cap = ' --concurrency="${TURBO_CONCURRENCY:-2}"'
  assert.equal(scripts.typecheck, `turbo run typecheck${cap}`)
  assert.equal(scripts.lint, `turbo run lint${cap}`)
  assert.equal(
    scripts.test,
    `VITEST_MAX_WORKERS="\${VITEST_MAX_WORKERS:-4}" node scripts/memory-cap.mjs turbo run test${cap}`,
  )
})

test('the BFF boundary check runs in a Claude Code hook and in lefthook pre-commit', () => {
  const { hooks } = JSON.parse(read('../.claude/settings.json'))
  const commands = (event, matcher) =>
    hooks[event]
      .filter((entry) => entry.matcher === matcher)
      .flatMap((e) => e.hooks.map((h) => h.command))
  const boundary = /scripts\/bff-boundary\.mjs --hook( \|\| exit 2)?$/
  for (const matcher of ['Edit|Write', 'Bash']) {
    assert.ok(
      commands('PostToolUse', matcher).some((command) => boundary.test(command)),
      matcher,
    )
  }
  assert.ok(commands('PostToolUseFailure', 'Bash').some((command) => boundary.test(command)))
  assert.match(read('../lefthook.yml'), /run: node scripts\/bff-boundary\.mjs \{staged_files\}/)
})

// docs/adr/0159-release-dev-as-images-of-ci-that-argo-cd-deploys-from-release-dev.md
test('the Dev release is a workflow only other workflows call, in the environment dev', () => {
  assert.match(devRelease, /^on:\n {2}workflow_call:\n {4}inputs:\n {6}attempt:\n/m)
  assert.doesNotMatch(devRelease, /workflow_dispatch|^ {2}push:|pull_request/m)
  for (const name of ['images', 'pin']) {
    assert.match(job(name, devRelease), /^ {4}environment:\n {6}name: dev$/m, name)
  }
  // Only the head of develop is released; a newer push releases itself
  const images = job('images', devRelease)
  assert.match(images, /git\/ref\/heads\/develop/)
  assert.match(images, /^ {6}release: \$\{\{ steps\.head\.outputs\.release \}\}$/m)
  assert.match(images, /^ {6}COMMIT: \$\{\{ github\.sha \}\}$/m)
  const pin = job('pin', devRelease)
  assert.deepEqual(needs(pin), ['images'])
  assert.match(pin, /^ {4}if: needs\.images\.outputs\.release == 'true'$/m)
  assert.match(pin, /^ {6}COMMIT: \$\{\{ github\.sha \}\}$/m)
})

// The arguments of each frontend's build, which bake the environment and the commit into its bundles
const WEB_BUILD_ARGS =
  /^ {12}push "opos-\$app" --target web --build-arg APP="\$app" --build-arg VITE_API_URL="\$API_URL" \\\n {14}--build-arg VITE_PORTAL_URL="\$PORTAL_URL" --build-arg VITE_PANEL_URL="\$PANEL_URL" \\\n {14}--build-arg VITE_COMMIT="\$COMMIT"\n {10}done\n/m
// Every image is built from the commit with no cache, labelled with it and pushed under it
const BUILD_AND_PUSH =
  /^ {10}push\(\) \{\n {12}local image=\$1\n {12}shift\n {12}docker build --no-cache --pull -f infra\/docker\/Dockerfile "\$@" \\\n {14}--label "org\.opencontainers\.image\.revision=\$COMMIT" -t "\$REGISTRY\/\$image:\$COMMIT" \.\n {12}docker push "\$REGISTRY\/\$image:\$COMMIT"\n {10}\}\n/m
// The portal's head, cut from the image of the portal this job just made and pushed right after it:
// a release that failed between the two would leave a rebuilt commit a portal and a head of two builds
const HEAD_FROM_PORTAL =
  /^ {10}for app in panel admin portal; do\n(?: {12}.*\n)+ {10}done\n(?: {10}#.*\n)+ {10}push opos-portal-head --target head --pull=false \\\n {12}--build-context portal-image="docker-image:\/\/\$REGISTRY\/opos-portal:\$COMMIT"\n/m

// The head serves the portal's document, which names the bundles of the portal's image. A build of
// its own would name them only as long as it comes out the same as the portal's
test("the portal's head is cut from the portal's image and builds nothing", () => {
  const dockerfile = read('../infra/docker/Dockerfile')
  const stage = dockerfile.split(/^(?=FROM )/m).find((text) => /^FROM \S+ AS head\n/.test(text))
  assert.ok(stage, 'the Dockerfile has the stage head')
  assert.deepEqual(
    [...stage.matchAll(/^(?:COPY|ADD|RUN) .*$/gm)].map(([line]) => line),
    ['COPY --from=portal-image /head /srv/index.html ./'],
  )
  // Without the portal's image the build fails: the stage in its place is empty, and no image of
  // that name is looked for elsewhere
  assert.match(dockerfile, /^FROM scratch AS portal-image\n\nFROM /m)
  for (const workflow of [devRelease, productionRelease]) {
    assert.match(workflow, HEAD_FROM_PORTAL)
    assert.equal((workflow.match(/--target head/g) ?? []).length, 1)
  }
})

test('the Dev release signs in to the registry with the key on stdin, never in argv', () => {
  const images = job('images', devRelease)
  assert.match(images, /^ {10}REGISTRY_PASSWORD: \$\{\{ secrets\.REGISTRY_PASSWORD \}\}$/m)
  assert.match(images, /printf '%s' "\$REGISTRY_PASSWORD" \| docker login .* --password-stdin/)
  assert.equal((devRelease.match(/\$REGISTRY_PASSWORD/g) ?? []).length, 2)
})

/** The script of a workflow's step, found by its name. */
const namedStep = (workflow, name) => {
  const found = workflow.split(/^ {6}- /m).find((text) => text.startsWith(`name: ${name}`))
  assert.ok(found, name)
  return found
}

test('the Dev release builds the images as the production release does', () => {
  const build = 'build and push the images of the commit'
  // The same step but for its condition: the frontends bake each environment's own addresses
  const body = (workflow) => namedStep(workflow, build).replace(/^ {8}if: .*\n/m, '')
  assert.equal(body(job('images', devRelease)), body(job('release', productionRelease)))
  assert.match(namedStep(devRelease, build), /^ {10}API_URL: \$\{\{ vars\.API_URL \}\}$/m)
})

test('the Dev release writes release/dev alone, from a job that builds nothing', () => {
  const pin = job('pin', devRelease)
  assert.match(
    pin,
    /ENVIRONMENT=dev node scripts\/release-pin\.mjs > "\$RUNNER_TEMP\/application\.yaml"/,
  )
  const pushes = [...pin.matchAll(/git push (.*)$/gm)].map((match) => match[1])
  assert.deepEqual(pushes, ['--quiet origin "HEAD:refs/heads/$RELEASE_BRANCH"'])
  assert.match(pin, /git switch --quiet --orphan release/)
  assert.match(pin, /^ {10}persist-credentials: false$/m)
  assert.match(pin, /^ {10}GH_TOKEN: \$\{\{ github\.token \}\}$/m)
  // Nothing the pin job runs builds or installs the repository's code
  assert.doesNotMatch(pin, /docker|pnpm|npm |npx|corepack|mise/)
  // The one write runs alone, never cancelled
  assert.match(pin, /^ {4}concurrency:\n {6}group: dev-release\n {6}cancel-in-progress: false$/m)
  // The job that builds holds a token that only reads, and pushes nothing to the repository
  assert.doesNotMatch(job('images', devRelease), /git push|: write$/m)
})

test('the Dev release ends once Dev names the commit, or a newer push takes over', () => {
  const wait = namedStep(job('pin', devRelease), 'wait for dev to run the commit')
  assert.match(wait, /grep -i '\^x-opos-commit:'/)
  // Done once Dev runs the commit, or once a newer push to develop waits for its own
  assert.match(
    wait,
    /^ {12}if \[ "\$running" = "\$COMMIT" \]; then\n {14}echo "Dev runs \$COMMIT"\n {14}exit 0\n {12}fi$/m,
  )
  assert.match(
    wait,
    /head=\$\(gh api "repos\/\$REPOSITORY\/git\/ref\/heads\/develop" --jq \.object\.sha\)/,
  )
  assert.match(
    wait,
    /^ {12}if \[ "\$head" != "\$COMMIT" \]; then\n {14}echo "::notice::.*"\n {14}exit 0\n {12}fi$/m,
  )
  // Failed once the deadline passed with another commit running
  assert.match(
    wait,
    /^ {12}if \[ "\$SECONDS" -ge "\$deadline" \]; then\n {14}echo "::error::Dev's API names .*"\n {14}exit 1\n {12}fi$/m,
  )
  assert.equal((wait.match(/exit 0$/gm) ?? []).length, 2)
})

test("production's release pins production's overlay", () => {
  assert.match(
    job('release', productionRelease),
    /ENVIRONMENT=production node scripts\/release-pin\.mjs > "\$RUNNER_TEMP\/generated\.yaml"/,
  )
})

test('a ruleset refuses a deletion of release/dev and a push that rewrites it', () => {
  const rules = JSON.parse(read('../.github/rulesets/protect-release-dev.json'))
  assert.equal(rules.target, 'branch')
  assert.equal(rules.enforcement, 'active')
  assert.deepEqual(rules.conditions.ref_name.include, ['refs/heads/release/dev'])
  const types = rules.rules.map((rule) => rule.type).sort()
  assert.deepEqual(types, ['deletion', 'non_fast_forward'])
  assert.deepEqual(rules.bypass_actors, [])
})

test('the badges follow a run of ci, of a release or a schedule, never a pull request', () => {
  assert.match(
    badges,
    /^on:\n {2}workflow_run:\n {4}workflows: \[ci, release-dev, release-production\]\n {4}types: \[completed\]\n {2}schedule:\n {4}- cron: '\S+ \S+ \S+ \S+ \S+'\n {2}workflow_dispatch:\n/m,
  )
  const write = job('badges', badges)
  assert.match(
    write,
    /^ {4}if: github\.event_name != 'workflow_run' \|\| github\.event\.workflow_run\.event != 'pull_request'$/m,
  )
  // A workflow it follows that is renamed would stop it silently
  const names = Object.values(workflows).map((workflow) => /^name: (\S+)$/m.exec(workflow)?.[1])
  for (const name of ['ci', 'release-dev', 'release-production'])
    assert.ok(names.includes(name), name)
  // The newest run writes what holds now, so a run waiting gives way to it
  assert.match(write, /^ {4}concurrency:\n {6}group: badges\n {6}cancel-in-progress: true$/m)
})

test('the badges job writes the branch badges alone, with no secret and no environment', () => {
  const write = job('badges', badges)
  assert.doesNotMatch(badges, /secrets\./)
  assert.doesNotMatch(write, /^ {4}environment:/m)
  assert.match(write, /persist-credentials: false/)
  const pushes = [...write.matchAll(/git push .*$/gm)].map((match) => match[0])
  assert.deepEqual(pushes, ['git push --quiet origin HEAD:refs/heads/badges'])
  // It reads the deployments and releases, never the code of the run that woke it
  assert.doesNotMatch(write, /workflow_run\.head/)
  // Dev is named by the pull request merged into develop that made its commit, production by the
  // latest release, which a rollback moves to the one it runs
  assert.match(write, /select\(\.base\.ref == "develop" and \.merged_at != null\)/)
  assert.match(write, /repos\/\$REPOSITORY\/releases\/latest/)
  assert.match(write, /node scripts\/badges\.mjs dev /)
  assert.match(write, /node scripts\/badges\.mjs production /)
})

test("the check of Stripe's answers runs weekly and by hand, never on a pull request or a push", () => {
  assert.match(
    stripeSandbox,
    /^on:\n {2}schedule:\n {4}- cron: '\d+ \d+ \* \* \d'\n {2}workflow_dispatch:\n\n/m,
  )
  assert.doesNotMatch(stripeSandbox, /pull_request|push:|workflow_run/)
  // Its jobs install only Node, from mise.lock, as ci's
  const env = (workflow) =>
    /^env:\n((?: {2}.*\n)+)/m
      .exec(workflow)?.[1]
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('#'))
  assert.deepEqual(env(stripeSandbox), env(ci))
})

test("the check of Stripe's answers takes the sandbox's key through its environment, into its own step alone", () => {
  const check = job('check', stripeSandbox)
  // A run on another branch is refused by the environment, which admits develop alone: it is not
  // started, so it fails nothing and reports nothing. The environment records no deployment.
  assert.match(
    check,
    /^ {4}if: github\.ref == 'refs\/heads\/develop'\n {4}runs-on: ubuntu-latest\n(?: {4}# .*\n)+ {4}environment:\n {6}name: stripe-sandbox\n {6}deployment: false\n/m,
  )
  assert.match(check, /persist-credentials: false/)
  assert.match(
    check,
    /^ {6}- run: pnpm test:stripe-sandbox\n {8}env:\n {10}STRIPE_SANDBOX_KEY: \$\{\{ secrets\.STRIPE_SANDBOX_KEY \}\}\n/m,
  )
  assert.equal([...stripeSandbox.matchAll(/secrets\./g)].length, 1)
  assert.doesNotMatch(check, /^ {4}permissions:/m)
})

test("a failed check of Stripe's answers opens an issue, or comments on the one open, from a job with no code and no secret", () => {
  const report = job('report', stripeSandbox)
  assert.match(report, /^ {4}needs: \[check\]\n {4}if: failure\(\)$/m)
  assert.doesNotMatch(report, /^ {4}environment:/m)
  assert.doesNotMatch(report, /actions\/checkout|secrets\.|pnpm|node /)
  assert.match(report, /gh issue comment "\$number"/)
  assert.match(
    report,
    /gh issue create --repo "\$REPOSITORY" --title "\$title" --label bug --label payments/,
  )
  // An issue is found by its whole title, so another one that names the words is not commented on
  assert.match(report, /select\(\.title == \$title\)/)
})

test('a ruleset refuses a deletion of badges and a push that rewrites it', () => {
  const rules = JSON.parse(read('../.github/rulesets/protect-badges.json'))
  assert.equal(rules.name, 'protect-badges')
  assert.equal(rules.target, 'branch')
  assert.equal(rules.enforcement, 'active')
  assert.deepEqual(rules.conditions.ref_name.include, ['refs/heads/badges'])
  const types = rules.rules.map((rule) => rule.type).sort()
  assert.deepEqual(types, ['deletion', 'non_fast_forward'])
  assert.deepEqual(rules.bypass_actors, [])
})

/** The jobs a job waits for, as written in its `needs: [...]`. */
const needs = (text) => {
  const list = /^ {4}needs: \[([^\]]*)\]$/m.exec(text)
  assert.ok(list, 'the job names what it waits for')
  return list[1].split(',').map((name) => name.trim())
}

// A called workflow gets no secret its caller does not pass, the secrets of the environment its
// jobs name included, and its token no right its caller does not grant: without them the registry's
// key arrives empty and the pin job cannot write release/dev
const CALLS_THE_RELEASE =
  /^ {4}permissions:\n {6}contents: write\n {4}uses: \.\/\.github\/workflows\/_dev-release\.yml\n {4}secrets: inherit$/m

test('ci releases a push to develop once its checks passed, through the Dev release', () => {
  const release = job('release')
  assert.match(
    release,
    /^ {4}if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/develop'$/m,
  )
  assert.deepEqual(needs(release).sort(), [
    'check',
    'e2e',
    'frontend',
    'images',
    'secrets',
    'static',
  ])
  assert.match(release, CALLS_THE_RELEASE)
  assert.doesNotMatch(release, /steps:/)
})

test('release-dev runs only by hand, and only on develop', () => {
  assert.match(releaseDev, /^on:\n {2}workflow_dispatch:\n\n/m)
  assert.doesNotMatch(releaseDev, /^ {2}(push|pull_request|schedule|workflow_call):/m)
  for (const name of ['checks', 'release']) {
    assert.match(job(name, releaseDev), /^ {4}if: github\.ref == 'refs\/heads\/develop'$/m, name)
  }
})

// A release names a commit whose checks passed
test("release-dev releases the head only once ci's checks of its push passed", () => {
  const checks = job('checks', releaseDev)
  // Reading the runs of the repository is the one permission beyond its contents
  assert.match(checks, /^ {4}permissions:\n {6}actions: read\n {6}contents: read\n {4}\S/m)
  assert.match(checks, /^ {10}COMMIT: \$\{\{ github\.sha \}\}$/m)
  assert.match(
    checks,
    /actions\/workflows\/ci\.yml\/runs\?event=push&branch=develop&head_sha=\$COMMIT/,
  )
  assert.match(checks, /jobs\?filter=latest/)
  const required = /^ {10}REQUIRED: (.+)$/m.exec(checks)
  assert.ok(required, 'the checks name the jobs they require')
  assert.deepEqual(required[1].split(' ').sort(), needs(job('release')).sort())
  assert.match(checks, /::error::/)

  const release = job('release', releaseDev)
  assert.deepEqual(needs(release), ['checks'])
  assert.match(release, CALLS_THE_RELEASE)
})

// The release's key to the registry is the shared unit's, which an administrator applies: read
// through its output, so that the unit waits for an apply of it that made the key
const READS_THE_PUSH_KEY_OF_SHARED =
  /^ {6}environment_secrets = \{\n {8}\(local\.release\.environment\) = \{\n {10}REGISTRY_PASSWORD = dependency\.shared\.outputs\.service_secrets\["registry-push"\]\n {8}\}\n {6}\}\n/m

test('OpenTofu gives the Dev release its registry key, its registry and its branch', () => {
  const stack = read('../infra/live/dev/terragrunt.stack.hcl')
  assert.match(stack, /branches = \["develop"\]\n {8}variables = \{\n/)
  assert.match(stack, READS_THE_PUSH_KEY_OF_SHARED)
  assert.doesNotMatch(stack, /REGISTRY_PASSWORD = local\./)
  for (const name of [
    'REGISTRY',
    'API_URL',
    'PORTAL_URL',
    'PANEL_URL',
    'RELEASE_BRANCH',
    'RELEASE_PATH',
  ]) {
    assert.match(stack, new RegExp(`^ {10}${name} += `, 'm'), name)
    assert.match(devRelease, new RegExp(`vars\\.${name}\\b`), name)
  }
  // The panel links the portal of Dev, and the portal its panel.
  assert.match(devRelease, /--build-arg VITE_PORTAL_URL="\$PORTAL_URL"/)
  assert.match(devRelease, /--build-arg VITE_PANEL_URL="\$PANEL_URL"/)
  // A frontend's errors are filed under the commit its bundle was built from.
  assert.match(devRelease, WEB_BUILD_ARGS)
  const env = read('../infra/live/dev/env.yaml')
  assert.match(env, /^release:\n {2}branch: release\/dev\n {2}path: dev\n/m)
  assert.doesNotMatch(env + stack, /COOLIFY|coolify|release-webhook/)
})

test("OpenTofu gives the check of Stripe's answers the sandbox's key, in an environment of develop alone", () => {
  const stack = read('../infra/live/dev/terragrunt.stack.hcl')
  const env = read('../infra/live/dev/env.yaml')
  assert.match(
    env,
    /^stripe_sandbox:\n {2}environment: stripe-sandbox\n {2}key_secret: stripe-sandbox-key\n/m,
  )
  // A person makes the key in Stripe's Dashboard, which has no API for keys, and enters it
  const entered = /^ {2}entered:\n((?: {4}(?:- \S+|#.*)\n)+)/m.exec(env)
  assert.ok(entered, 'secrets.entered in env.yaml')
  assert.match(entered[1], /^ {4}- stripe-sandbox-key$/m)
  // A scheduled run's ref is the default branch: any other branch, a pull request's above all,
  // never enters the environment
  assert.match(
    stack,
    /^ {6}\(local\.stripe\.environment\) = \{\n {8}branches = \["develop"\]\n {8}secrets {2}= \{ STRIPE_SANDBOX_KEY = local\.stripe\.key_secret \}\n {6}\}$/m,
  )
  assert.match(stack, /^ {2}stripe {3}= local\.env\.stripe_sandbox$/m)
})

// The organisation caps an API key's life at a year, so Scaleway gives every key an expiry it was
// not asked for; the provider replaces a key whose expiry differs from the configuration's
test('keeps each API key through the expiry Scaleway gives it, replaced by its version alone', () => {
  const main = read('../infra/modules/shared/main.tf')
  const keys = [...main.matchAll(/^resource "scaleway_iam_api_key" "(\w+)" \{\n([\s\S]*?)^\}$/gm)]
  assert.deepEqual(
    keys.map(([, name]) => name),
    ['smtp', 'files', 'service'],
  )
  for (const [, name, body] of keys) {
    assert.match(body, /^ {4}ignore_changes += \[expires_at\]$/m, name)
    assert.match(
      body,
      /^ {4}replace_triggered_by = \[terraform_data\.\w+_key_version(\[each\.key\])?\]$/m,
      name,
    )
  }
})

// Scaleway hands a policy's projects back sorted, and a list in another order plans an update
test("lists the operators' projects in the order Scaleway hands them back", () => {
  const main = read('../infra/modules/shared/main.tf')
  assert.match(
    main,
    /^ {4}project_ids += sort\(compact\(\[var\.files_project_id, var\.backups_project_id\]\)\)$/m,
  )
})

test('a unit puts off reading a generated secret it reads anew, or whose number rose, until the apply', () => {
  // A plan reads a secret the secrets unit has not written yet, or its version before a rotation,
  // unless a change planned beside the read puts it off
  const stack = read('../infra/live/dev/terragrunt.stack.hcl')
  for (const unit of ['github']) {
    const body = new RegExp(`^unit "${unit}" \\{\\n([\\s\\S]*?)^\\}$`, 'm').exec(stack)?.[1]
    assert.match(body ?? '', /^ {4}generated += local\.generated$/m, unit)
  }
  assert.match(stack, /^ {2}generated += try\(local\.env\.secrets\.generated, \{\}\)$/m)
  for (const module of ['github-actions']) {
    const main = read(`../infra/modules/${module}/main.tf`)
    assert.match(main, /if contains\(keys\(var\.generated\), name\)/, module)
    const data = /^data "scaleway_secret_version" "this" \{\n([\s\S]*?)^\}$/m.exec(main)?.[1]
    assert.match(data ?? '', /depends_on = \[terraform_data\.produced\]/, module)
  }
})

// docs/adr/0120-release-production-as-images-of-ci-that-argo-cd-deploys-from-a-pin-branch.md
const CALLS_THE_PRODUCTION_RELEASE =
  /^ {4}uses: \.\/\.github\/workflows\/_production-release\.yml\n {4}secrets: inherit$/m

test('the production release is a workflow only other workflows call, in the environment production', () => {
  assert.match(productionRelease, /^on:\n {2}workflow_call:\n/m)
  assert.doesNotMatch(productionRelease, /workflow_dispatch|^ {2}push:|pull_request/m)
  const release = job('release', productionRelease)
  assert.match(release, /^ {4}environment:\n {6}name: production$/m)
  // A commit of main alone; a push releases only the head, a newer push releases itself
  assert.match(release, /git merge-base --is-ancestor "\$COMMIT" origin\/main/)
  assert.match(release, /git\/ref\/heads\/main/)
})

// docs/adr/0123-name-each-release-of-production-with-a-tag-of-its-day.md
test('the production releases run one at a time, the one running never cancelled', () => {
  const release = job('release', productionRelease)
  assert.match(
    release,
    /^ {4}concurrency:\n {6}group: production-release\n {6}cancel-in-progress: false$/m,
  )
})

test('the production release signs in to the registry with the key on stdin, never in argv', () => {
  const release = job('release', productionRelease)
  assert.match(release, /^ {10}REGISTRY_PASSWORD: \$\{\{ secrets\.REGISTRY_PASSWORD \}\}$/m)
  assert.match(release, /printf '%s' "\$REGISTRY_PASSWORD" \| docker login .* --password-stdin/)
  assert.equal((release.match(/\$REGISTRY_PASSWORD/g) ?? []).length, 2)
})

test('the production release builds every image of the release from the commit, with no cache', () => {
  const release = job('release', productionRelease)
  for (const target of ['api', 'tools', 'backup', 'head', 'sourcemaps']) {
    assert.match(release, new RegExp(`--target ${target}\\b`), target)
  }
  assert.match(release, /for app in panel admin portal; do/)
  assert.match(release, /--build-arg VITE_API_URL="\$API_URL"/)
  // The panel links an edition's page and its shop in production's portal.
  assert.match(release, /^ {10}PORTAL_URL: \$\{\{ vars\.PORTAL_URL \}\}$/m)
  assert.match(release, /--build-arg VITE_PORTAL_URL="\$PORTAL_URL"/)
  // The portal leads an org to production's panel.
  assert.match(release, /^ {10}PANEL_URL: \$\{\{ vars\.PANEL_URL \}\}$/m)
  assert.match(release, /--build-arg VITE_PANEL_URL="\$PANEL_URL"/)
  // A frontend's errors are filed under the commit its bundle was built from.
  assert.match(release, WEB_BUILD_ARGS)
  assert.match(release, BUILD_AND_PUSH)
  // No image is built past that function, nor by it from a cache
  assert.equal((release.match(/docker build/g) ?? []).length, 1)
  assert.doesNotMatch(release, /--no-cache=|--cache-from/)
})

// Every image the release pins is pushed by both releases
test('the releases push every image the release pins', () => {
  for (const workflow of [devRelease, productionRelease]) {
    const pushed = [...workflow.matchAll(/^ +push "?(opos-[a-z$-]+)"? --target/gm)].flatMap(
      ([, image]) =>
        image === 'opos-$app' ? ['opos-portal', 'opos-panel', 'opos-admin'] : [image],
    )
    assert.deepEqual(pushed.sort(), [...IMAGES].sort())
  }
})

// A rollback finds the images the commit's own manifests run, which an earlier commit may hold
// fewer of than this workflow knows, such as one from before the error tracker's source maps
test("a rollback finds each image the commit's own manifests run, and no other", () => {
  const step = job('release', productionRelease)
    .split(/^ {6}- /m)
    .find((part) => part.startsWith('name: find the images of an earlier commit'))
  const listed = step?.match(/^ {10}(images=\$\(.*\))$/m)?.[1]
  assert.ok(listed, 'the step lists the images into $images')
  assert.match(step, /^ {10}for image in \$images; do\n {12}if ! docker manifest inspect/m)
  const images = (cwd) =>
    execFileSync('bash', ['-c', `set -euo pipefail; ${listed}; echo $images`], { cwd })
      .toString()
      .trim()
      .split(/\s+/)
  const root = fileURLToPath(new URL('..', import.meta.url))
  assert.deepEqual(images(root).sort(), [...IMAGES].sort())
  // A commit whose manifests run no Job of source maps
  const earlier = mkdtempSync(join(tmpdir(), 'opos-rollback-'))
  try {
    const base = join(root, 'infra/k8s/base')
    mkdirSync(join(earlier, 'infra/k8s/base'), { recursive: true })
    for (const name of readdirSync(base).filter((name) => name.endsWith('.yaml'))) {
      if (name !== 'sourcemaps.yaml') {
        copyFileSync(join(base, name), join(earlier, 'infra/k8s/base', name))
      }
    }
    assert.deepEqual(
      images(earlier).sort(),
      IMAGES.filter((image) => image !== 'opos-sourcemaps').sort(),
    )
  } finally {
    rmSync(earlier, { recursive: true, force: true })
  }
})

test('the production release writes release/production alone, with the application of the commit', () => {
  const release = job('release', productionRelease)
  assert.match(release, /node scripts\/release-pin\.mjs > "\$RUNNER_TEMP\/generated\.yaml"/)
  assert.match(
    release,
    /mark < "\$RUNNER_TEMP\/generated\.yaml" > "\$RUNNER_TEMP\/application\.yaml"/,
  )
  const pushes = [...release.matchAll(/git push (.*)$/gm)].map((match) => match[1])
  assert.deepEqual(pushes, ['--quiet origin "HEAD:refs/heads/$RELEASE_BRANCH"'])
  assert.match(release, /git switch --quiet --orphan release/)
})

// docs/adr/0124-write-productions-release-as-a-github-app-of-the-organisation.md
test('the production release writes as the release App, with a token it mints once the images are pushed', () => {
  const release = job('release', productionRelease)
  const steps = release.split(/^ {6}- /m)
  const at = (name) => steps.findIndex((step) => step.startsWith(`name: ${name}`))
  const mints = at('mint the release App')
  assert.ok(mints > at('build and push the images of the commit'), 'no build step sees the token')
  assert.ok(mints > at('find the images of an earlier commit'))
  assert.ok(mints < at('write the release into release/production'))
  const step = steps[mints]
  assert.match(step, /^ {8}id: app$/m)
  assert.match(step, /^ {8}if: env\.SKIP != 'true'$/m)
  assert.match(step, /^ {8}uses: actions\/create-github-app-token@[0-9a-f]{40} # v\S+$/m)
  assert.match(step, /^ {10}client-id: \$\{\{ vars\.RELEASE_APP_CLIENT_ID \}\}$/m)
  assert.match(step, /^ {10}private-key: \$\{\{ secrets\.RELEASE_APP_PRIVATE_KEY \}\}$/m)
  // This repository alone, and its contents alone
  assert.match(step, /^ {10}permission-contents: write$/m)
  assert.doesNotMatch(step, /owner:|repositories:|skip-token-revoke/)
  assert.equal((step.match(/^ {10}permission-/gm) ?? []).length, 1)
  // The checkout keeps no token, so git pushes with the App's alone
  assert.match(release, /^ {10}persist-credentials: false$/m)
  const write = steps[at('write the release into release/production')]
  assert.match(write, /^ {10}GH_TOKEN: \$\{\{ steps\.app\.outputs\.token \}\}$/m)
  assert.match(write, /^ {10}APP_SLUG: \$\{\{ steps\.app\.outputs\.app-slug \}\}$/m)
  assert.match(write, /^ {10}gh auth setup-git$/m)
  assert.match(write, /git config user\.name "\$APP_SLUG\[bot\]"/)
  assert.doesNotMatch(release, /github-actions\[bot\]/)
  // Only the steps after the token is minted hold it
  const holders = steps
    .map((text, index) => (/steps\.app\.outputs\.token/.test(text) ? index : -1))
    .filter((index) => index >= 0)
  assert.deepEqual(holders, [
    at('write the release into release/production'),
    at('name the release on GitHub'),
  ])
})

// docs/adr/0123-name-each-release-of-production-with-a-tag-of-its-day.md
test('the production release names a release on GitHub once production runs it', () => {
  const release = job('release', productionRelease)
  const steps = release.split(/^ {6}- /m)
  const waits = steps.findIndex((step) =>
    step.startsWith('name: wait for production to run the commit'),
  )
  const names = steps.findIndex((step) => step.startsWith('name: name the release on GitHub'))
  assert.ok(waits > 0 && names > waits, 'the release is named after production runs it')
  const step = steps[names]
  assert.match(step, /^ {8}if: env\.SKIP != 'true'$/m)
  assert.match(step, /^ {10}GH_TOKEN: \$\{\{ steps\.app\.outputs\.token \}\}$/m)
  assert.match(step, /^ {10}GH_REPO: \$\{\{ github\.repository \}\}$/m)
  // The write of release/production leaves the checkout on that branch, which holds no script
  assert.match(step, /^ {10}git switch --quiet --detach "\$COMMIT"$/m)
  // A commit released before is that release again; a new one takes the next tag of its day
  assert.match(
    step,
    /git tag --list --points-at "\$COMMIT" \| node scripts\/release-tag\.mjs earlier/,
  )
  assert.match(step, /gh release edit "\$earlier" --latest/)
  assert.match(step, /git tag --list \| node scripts\/release-tag\.mjs next/)
  // GitHub's list of the pull requests comes first, so no Markdown of the merge commit's
  // description, the release pull request's notes, can swallow it; the description follows
  // below a break, when the commit has one
  // (docs/adr/0175-carry-the-release-pull-requests-notes-into-its-merge-commit-and-release.md)
  const list = step.indexOf(
    'gh api "repos/$GH_REPO/releases/generate-notes" -f tag_name="$tag" -f target_commitish="$COMMIT" --jq .body > "$notes"',
  )
  const body = step.indexOf('body=$(git log -1 --format=%b "$COMMIT")')
  const appended = step.indexOf(
    `if [ -n "$body" ]; then printf '\\n\\n---\\n\\n%s\\n' "$body" >> "$notes"; fi`,
  )
  const create = step.indexOf(
    'gh release create "$tag" --target "$COMMIT" --title "$tag" --notes-file "$notes" --latest',
  )
  assert.ok(list > 0 && body > list && appended > body && create > appended)
  assert.doesNotMatch(step, /--generate-notes/)
})

// The release App of production's env.yaml, the one actor the release's rulesets let past them;
// GitHub refuses its own Actions app there, which no organisation installs
// (docs/adr/0124-write-productions-release-as-a-github-app-of-the-organisation.md)
const productionEnv = read('../infra/live/production/env.yaml')
const releaseApp =
  /^github:\n(?: .*\n)*? {2}release_app:\n((?: {4}.*\n)+)/m.exec(productionEnv)?.[1] ?? ''
const releaseAppId = Number(/^ {4}id: (\d+)$/m.exec(releaseApp)?.[1])
const RELEASE_APP_BYPASS = [
  { actor_id: releaseAppId, actor_type: 'Integration', bypass_mode: 'always' },
]

test("production's env.yaml names the release App, its client and the secret of its key", () => {
  assert.ok(Number.isSafeInteger(releaseAppId) && releaseAppId > 0, 'github.release_app.id')
  assert.match(releaseApp, /^ {4}client_id: Iv\w+$/m)
  assert.match(releaseApp, /^ {4}key_secret: release-app-private-key$/m)
  // A person enters the key, which GitHub alone issues
  assert.match(productionEnv, /^ {2}entered:\n(?: {4}- .*\n)*? {4}- release-app-private-key\n/m)
})

test('a ruleset lets the release App alone make, move or delete a tag', () => {
  const rules = JSON.parse(read('../.github/rulesets/protect-release-tags.json'))
  assert.equal(rules.target, 'tag')
  assert.equal(rules.enforcement, 'active')
  assert.deepEqual(rules.conditions.ref_name.include, ['~ALL'])
  const types = rules.rules.map((rule) => rule.type).sort()
  assert.deepEqual(types, ['creation', 'deletion', 'update'])
  assert.deepEqual(rules.bypass_actors, RELEASE_APP_BYPASS)
})

test('ci releases a push to main once its checks passed, through the production release', () => {
  const release = job('release-production')
  // The checks skipped on a tree develop's push checked do not stop it; a failed one does
  assert.match(
    release,
    /^ {4}if: \$\{\{ !cancelled\(\) && !failure\(\) && github\.event_name == 'push' && github\.ref == 'refs\/heads\/main' \}\}$/m,
  )
  assert.deepEqual(needs(release).sort(), [
    'check',
    'e2e',
    'frontend',
    'images',
    'secrets',
    'static',
    'tested',
  ])
  assert.match(release, CALLS_THE_PRODUCTION_RELEASE)
  assert.doesNotMatch(release, /steps:/)
})

test('release-production runs only by hand on main, and rolls back without building', () => {
  assert.match(releaseProduction, /^on:\n {2}workflow_dispatch:\n/m)
  assert.doesNotMatch(releaseProduction, /^ {2}(push|pull_request|schedule|workflow_call):/m)
  for (const name of ['checks', 'release']) {
    assert.match(
      job(name, releaseProduction),
      /^ {4}if: github\.ref == 'refs\/heads\/main'$/m,
      name,
    )
  }
  const checks = job('checks', releaseProduction)
  assert.match(checks, /^ {4}permissions:\n {6}actions: read\n {6}contents: read\n {4}\S/m)
  // The head's own run of main, or develop's run of the tree it holds
  assert.match(checks, /node scripts\/release-checks\.mjs main "\$COMMIT"/)
  assert.match(checks, /^ {10}COMMIT: \$\{\{ github\.sha \}\}$/m)
  const release = job('release', releaseProduction)
  assert.deepEqual(needs(release), ['checks'])
  assert.match(release, CALLS_THE_PRODUCTION_RELEASE)
  assert.match(release, /^ {6}build: \$\{\{ inputs\.commit == '' \}\}$/m)
})

// Argo CD's auto-sync tries a commit whose sync failed again only once the application changes: a
// release started by hand names its run and attempt in the pin (scripts/release-pin.mjs), ci's
// none, so that running it after an apply that fixed the refusal syncs again
test("a release started by hand names its run in the pin, and ci's release none", () => {
  const RUN = /^ {6}attempt: \$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}$/m
  assert.match(job('release', releaseDev), RUN)
  assert.match(job('release', releaseProduction), RUN)
  assert.doesNotMatch(ci, /^ {6}attempt:/m)
  for (const [called, pinner] of [
    [devRelease, 'ENVIRONMENT=dev node scripts/release-pin.mjs'],
    [productionRelease, 'ENVIRONMENT=production node scripts/release-pin.mjs'],
  ]) {
    assert.match(called, /^ {6}attempt:\n {8}description: .+\n {8}type: string\n {8}default: ''$/m)
    const step = called.slice(0, called.indexOf(pinner))
    assert.match(
      step.slice(step.lastIndexOf('- name:')),
      /^ {10}ATTEMPT: \$\{\{ inputs\.attempt \}\}$/m,
    )
    // ci's release of the commit the branch names leaves it, and the mark of a release by hand
    // that Argo CD may not have synced yet with it
    assert.match(
      called,
      /^ {10}if \[ -z "\$ATTEMPT" \] && grep -qxF " {4}targetRevision: \$COMMIT" "\$RELEASE_PATH\/application\.yaml" 2>\/dev\/null; then\n {12}echo "::notice::release\/(dev|production) already names \$COMMIT"\n {12}exit 0\n {10}fi\n {10}cp "\$RUNNER_TEMP\/application\.yaml"/m,
    )
  }
})

// A rollback runs the generator of the commit it returns to, which may predate the mark: the copy
// of release-pin.mjs at the head of main, which runs the release, marks what it printed
test("production's release marks the application with the script of its own commit", () => {
  assert.match(
    productionRelease,
    /^ {10}ENVIRONMENT=production node scripts\/release-pin\.mjs > "\$RUNNER_TEMP\/generated\.yaml"\n(?: {10}#.*\n)+ {10}git show "\$GITHUB_SHA:scripts\/release-pin\.mjs" > "\$RUNNER_TEMP\/release-pin\.mjs"\n {10}node "\$RUNNER_TEMP\/release-pin\.mjs" mark < "\$RUNNER_TEMP\/generated\.yaml" > "\$RUNNER_TEMP\/application\.yaml"$/m,
  )
})

test('OpenTofu gives the production release its keys, its registry and its branch, behind a reviewer', () => {
  const stack = read('../infra/live/production/terragrunt.stack.hcl')
  assert.match(
    stack,
    /branches = \["main"\]\n {8}reviewed = true\n {8}secrets = \{\n {10}RELEASE_APP_PRIVATE_KEY = local\.env\.github\.release_app\.key_secret\n {8}\}\n {8}variables = \{ RELEASE_APP_CLIENT_ID = local\.env\.github\.release_app\.client_id \}\n/,
  )
  assert.match(stack, READS_THE_PUSH_KEY_OF_SHARED)
  assert.doesNotMatch(stack, /REGISTRY_PASSWORD += local\./)
  for (const name of [
    'REGISTRY',
    'API_URL',
    'PORTAL_URL',
    'PANEL_URL',
    'RELEASE_BRANCH',
    'RELEASE_PATH',
  ]) {
    assert.match(stack, new RegExp(`^ {10}${name} += `, 'm'), name)
  }
  for (const name of [
    'REGISTRY',
    'API_URL',
    'PORTAL_URL',
    'PANEL_URL',
    'RELEASE_BRANCH',
    'RELEASE_PATH',
    'RELEASE_APP_CLIENT_ID',
  ]) {
    assert.match(productionRelease, new RegExp(`vars\\.${name}\\b`), name)
  }
})

test('a ruleset lets the release App alone update release/production, by fast-forward', () => {
  const rules = JSON.parse(read('../.github/rulesets/protect-release-production.json'))
  assert.deepEqual(rules.conditions.ref_name.include, ['refs/heads/release/production'])
  const types = rules.rules.map((rule) => rule.type).sort()
  assert.deepEqual(types, ['creation', 'deletion', 'non_fast_forward', 'update'])
  assert.deepEqual(rules.bypass_actors, RELEASE_APP_BYPASS)
})

test("the shared unit names each service key's secret, which the github unit gives an environment", () => {
  assert.match(
    read('../infra/modules/shared/outputs.tf'),
    /^output "service_secrets" \{\n[^}]*value += \{ for name, secret in scaleway_secret\.service : name => secret\.name \}\n\}/m,
  )
  const github = read('../infra/modules/github-actions/main.tf')
  assert.match(
    github,
    /for name, secret in merge\(settings\.secrets, lookup\(var\.environment_secrets, environment, \{\}\)\)/,
  )
  assert.match(
    read('../infra/modules/github-actions/variables.tf'),
    /^variable "environment_secrets" \{$/m,
  )
})
