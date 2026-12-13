#!/usr/bin/env node
// Snyk on a release pull request: Snyk Code over the whole tree, and Snyk IaC over what changed in
// infra/ since the head of the last run whose snyk job passed, each file a test of the free plan's
// monthly allowance. A change a cancelled or failed run held is so scanned again until a run
// passes. A change under infra/k8s scans what every overlay renders, since an overlay changes
// resources its base files do not show. The findings go to Snyk's web UI through --report; the
// log of this public repository holds only their counts, since an unfixed weakness is not
// published (docs/adr/0169-scan-the-release-pull-request-with-snyk.md).
//
//   --base <ref>  what to diff against when no run of the snyk job passed: the pull request's base
//                 commit, which a rerun keeps where main may have moved past the change
//
// Reads SNYK_TOKEN, and GITHUB_REPOSITORY and GITHUB_RUN_ID as a workflow sets them. Exits 1 on a
// high or critical finding, 2 when a scan could not finish.

import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

// The project and the target the findings are filed under in Snyk
const PROJECT = 'opos'

const OVERLAYS = 'infra/k8s/overlays'

/** The Terraform files of infra/, which Snyk IaC reads one by one. */
export function terraformPaths(paths) {
  return paths.filter((path) => /^infra\/.*\.tf$/.test(path))
}

/** Snyk Code's SARIF results by level, without those ignored in Snyk. */
export function codeCounts(sarif) {
  const counts = { high: 0, medium: 0, low: 0 }
  const level = { error: 'high', warning: 'medium', note: 'low' }
  for (const run of sarif.runs ?? []) {
    for (const result of run.results ?? []) {
      if (result.suppressions?.length) continue
      counts[level[result.level] ?? 'low']++
    }
  }
  return counts
}

/** Snyk IaC's issues by severity: its JSON is an object for one file, an array for several. */
export function iacCounts(json) {
  const counts = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const file of [json].flat()) {
    for (const issue of file.infrastructureAsCodeIssues ?? []) {
      if (issue.severity in counts) counts[issue.severity]++
    }
  }
  return counts
}

/**
 * The head of the newest run of ci.yml on a pull request from develop, started before the run
 * `runId`, whose snyk job passed in its latest attempt; undefined when none of the last 30 did. A
 * later run never counts: a rerun of an earlier one would take it as its start, and leave out the
 * change the earlier run failed on. Outside a workflow every run counts.
 */
export async function lastPassedHead(api, repository, runId) {
  const { workflow_runs: runs } = await api(
    `repos/${repository}/actions/workflows/ci.yml/runs?event=pull_request&branch=develop&per_page=30`,
  )
  for (const run of runs) {
    if (runId && run.id >= Number(runId)) continue
    const { jobs } = await api(
      `repos/${repository}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`,
    )
    if (jobs.some((job) => job.name === 'snyk' && job.conclusion === 'success')) {
      return run.head_sha
    }
  }
  return undefined
}

/**
 * Runs the Snyk CLI with its findings written to a file alone, in `format` (sarif or json), and
 * nothing of its own output in the log: its exit status and that file's JSON, if it wrote one.
 */
export function runSnyk(args, format, { bin = 'snyk', cwd = repositoryRoot } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'snyk-'))
  const file = join(dir, 'out.json')
  try {
    const { status } = spawnSync(bin, [...args, `--${format}-file-output=${file}`], {
      cwd,
      stdio: 'ignore',
    })
    let json
    try {
      json = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      json = undefined
    }
    return { status, json }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * The paths changed since HEAD left `ref`, a rename as both its paths, a deletion too: a file
 * deleted under infra/k8s changes what the overlays render. Separated by NUL, which Git leaves
 * unquoted whatever the path holds.
 */
export function changedPaths(ref, root = repositoryRoot) {
  return execFileSync('git', ['diff', '-z', '--name-only', '--no-renames', `${ref}...HEAD`], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
    .split('\0')
    .filter(Boolean)
}

/** The overlays of infra/k8s, each a directory. */
export function overlayNames(root = repositoryRoot) {
  return readdirSync(join(root, OVERLAYS), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
}

/**
 * Renders the overlay with kustomize into `k8s-<overlay>.yaml` of `dir`, and returns that name:
 * Snyk files it under the same name on every run. kustomize's errors stay out of the log.
 */
export function renderOverlay(overlay, dir, { bin = 'kustomize', root = repositoryRoot } = {}) {
  const manifests = execFileSync(bin, ['build', `${OVERLAYS}/${overlay}`], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const name = `k8s-${overlay}.yaml`
  writeFileSync(join(dir, name), manifests)
  return name
}

/* node:coverage ignore next 3 */
function githubApi(path) {
  return Promise.resolve(JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8' })))
}

const summary = (counts) =>
  Object.entries(counts)
    .map(([severity, count]) => `${count} ${severity}`)
    .join(', ')

/** Whether the path of the repository holds a file: a deleted one is not scanned. */
export function inTree(path, root = repositoryRoot) {
  return existsSync(join(root, path))
}

/**
 * `env`, `log`, `api`, `diff`, `exists`, `overlays`, `render` and `snyk` are injected by the
 * tests.
 */
export async function main(
  argv,
  {
    env = process.env,
    log = console.log,
    api = githubApi,
    diff = changedPaths,
    exists = inTree,
    overlays = overlayNames,
    render = renderOverlay,
    snyk = runSnyk,
  } = {},
) {
  const base = argv[0] === '--base' ? argv[1] : undefined
  if (!base) {
    log('Usage: snyk.mjs --base <ref>')
    return 64
  }
  if (!env.SNYK_TOKEN) {
    log('SNYK_TOKEN is not set: OpenTofu writes it from the secret snyk-token of Dev')
    return 2
  }
  if (!env.GITHUB_REPOSITORY) {
    log('GITHUB_REPOSITORY is not set: it names the repository, as in a workflow')
    return 64
  }

  let since
  try {
    since = await lastPassedHead(api, env.GITHUB_REPOSITORY, env.GITHUB_RUN_ID)
  } catch (failure) {
    log(`::warning::Cannot read the earlier runs of the snyk job: ${failure.message}`)
  }
  let changed
  for (const ref of since ? [since, base] : [base]) {
    try {
      changed = diff(ref)
      log(
        ref === since
          ? `IaC changed since ${ref}, the head of the last run whose snyk job passed`
          : `IaC changed since ${ref}: no run of the snyk job passed`,
      )
      break
    } catch {
      log(`Cannot diff against ${ref}${ref === since ? `; diffing against ${base}` : ''}`)
    }
  }
  if (!changed) return 2

  let failed = false
  const code = snyk(['code', 'test', '.', '--report', `--project-name=${PROJECT}`], 'sarif')
  if (![0, 1].includes(code.status) || !code.json) {
    log(`Snyk Code could not finish (exit ${code.status})`)
    return 2
  }
  const codeFound = codeCounts(code.json)
  log(`Snyk Code: ${summary(codeFound)}`)
  failed ||= codeFound.high > 0

  const scans = terraformPaths(changed)
    .filter((file) => exists(file))
    .map((file) => ({ file }))
  const rendered = mkdtempSync(join(tmpdir(), 'snyk-k8s-'))
  try {
    if (changed.some((path) => path.startsWith('infra/k8s/'))) {
      for (const overlay of overlays()) {
        try {
          scans.push({ file: render(overlay, rendered), cwd: rendered })
        } catch {
          log(`kustomize could not render the overlay ${overlay}`)
          return 2
        }
      }
    }
    if (scans.length === 0) {
      log('Snyk IaC: no IaC file changed')
    } else {
      const iacFound = { critical: 0, high: 0, medium: 0, low: 0 }
      for (const { file, cwd } of scans) {
        const args = ['iac', 'test', file, '--report', `--target-name=${PROJECT}`]
        const result = snyk(args, 'json', cwd ? { cwd } : undefined)
        // A file Snyk declines (exit 3) is unscanned too: the job fails, and no later run starts
        // after it
        if (![0, 1].includes(result.status) || !result.json) {
          log(`Snyk IaC could not finish on ${file} (exit ${result.status})`)
          return 2
        }
        for (const [severity, count] of Object.entries(iacCounts(result.json))) {
          iacFound[severity] += count
        }
      }
      log(`Snyk IaC: ${scans.length} files, ${summary(iacFound)}`)
      failed ||= iacFound.critical + iacFound.high > 0
    }
  } finally {
    rmSync(rendered, { recursive: true, force: true })
  }

  if (failed) log('A high or critical finding: read it in Snyk, under the project opos')
  return failed ? 1 : 0
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2))
}
