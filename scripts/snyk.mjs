#!/usr/bin/env node
// Snyk on a release pull request: Snyk Code over the whole tree, and Snyk IaC over the IaC files
// changed since a ref, each file a test of the free plan's monthly allowance. The findings go to
// Snyk's web UI through --report; the log of this public repository holds only their counts, since
// an unfixed weakness is not published (docs/adr/0169-scan-the-release-pull-request-with-snyk.md).
//
//   --since <ref>  the IaC files changed since HEAD left <ref>: the previous head of the pull request
//   --base <ref>   the ref to diff against when <since> cannot be diffed: the base branch
//
// Exits 1 on a high or critical finding, 2 when a scan could not finish.

import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

// The project and the target the findings are filed under in Snyk
const PROJECT = 'opos'

/** The Terraform modules and the Kubernetes manifests of infra/, the files Snyk IaC reads. */
export function iacPaths(paths) {
  return paths.filter(
    (path) => /^infra\/.*\.tf$/.test(path) || /^infra\/k8s\/.*\.ya?ml$/.test(path),
  )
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

/** The paths changed since HEAD left `ref`, a rename as its new path, deleted ones left out. */
export function changedPaths(ref, root = repositoryRoot) {
  return execFileSync(
    'git',
    ['diff', '--name-only', '--no-renames', '--diff-filter=d', `${ref}...HEAD`],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  )
    .split('\n')
    .filter(Boolean)
}

const summary = (counts) =>
  Object.entries(counts)
    .map(([severity, count]) => `${count} ${severity}`)
    .join(', ')

/** `env`, `log(line)`, `snyk(args, format)` and `diff(ref)` are injected by the tests. */
export function main(
  argv,
  { env = process.env, log = console.log, snyk = runSnyk, diff = changedPaths } = {},
) {
  const options = {}
  for (let idx = 0; idx < argv.length; idx += 2) options[argv[idx]] = argv[idx + 1]
  const since = options['--since']
  if (!since) {
    log('Usage: snyk.mjs --since <ref> [--base <ref>]')
    return 64
  }
  if (!env.SNYK_TOKEN) {
    log('SNYK_TOKEN is not set: OpenTofu writes it from the secret snyk-token of Dev')
    return 2
  }

  let changed
  for (const ref of [since, options['--base']].filter(Boolean)) {
    try {
      changed = diff(ref)
      break
    } catch {
      const next = ref === since ? options['--base'] : undefined
      log(`Cannot diff against ${ref}${next ? `; diffing against ${next}` : ''}`)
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

  const files = iacPaths(changed)
  if (files.length === 0) {
    log('Snyk IaC: no IaC file changed')
  } else {
    const iacFound = { critical: 0, high: 0, medium: 0, low: 0 }
    let scanned = 0
    for (const file of files) {
      const result = snyk(['iac', 'test', file, '--report', `--target-name=${PROJECT}`], 'json')
      // A file Snyk does not read as IaC, such as a kustomization or a patch
      if (result.status === 3) continue
      if (![0, 1].includes(result.status) || !result.json) {
        log(`Snyk IaC could not finish on ${file} (exit ${result.status})`)
        return 2
      }
      scanned++
      for (const [severity, count] of Object.entries(iacCounts(result.json))) {
        iacFound[severity] += count
      }
    }
    log(`Snyk IaC: ${scanned} of ${files.length} changed files, ${summary(iacFound)}`)
    failed ||= iacFound.critical + iacFound.high > 0
  }

  if (failed) log('A high or critical finding: read it in Snyk, under the project opos')
  return failed ? 1 : 0
}

/* node:coverage ignore next 3 */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
