#!/usr/bin/env node
// Claude Code Stop hook: before the agent ends its turn, lints the TypeScript sources of the panel,
// the portal and the admin application that the working tree changed, so that a rule of the
// screens the `react` ESLint preset holds is met while the agent still works on them rather than
// at the commit. A file that passed is linted again only once it changes, per session. A finding
// blocks the stop and hands ESLint's output back; a stop a stop hook already continued is never
// blocked again. It fails open: lefthook and CI are the gates.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const source = /^apps\/(panel|portal|admin)\/(src\/.+\.tsx?)$/

const run = (command, args, cwd) =>
  spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 300_000 })

/** The paths `git status` reports as added, modified, renamed or untracked, deleted ones aside. */
function changed(root) {
  const status = run('git', ['status', '--porcelain', '-z', '--untracked-files=all'], root)
  if (status.status !== 0) return []
  const entries = status.stdout.split('\0')
  const paths = []
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    if (entry.length < 4) continue
    const code = entry.slice(0, 2)
    // A rename or a copy is followed by the path it came from.
    if (/[RC]/.test(code[0])) index += 1
    if (!code.includes('D')) paths.push(entry.slice(3))
  }
  return paths
}

try {
  const event = JSON.parse(readFileSync(0, 'utf8'))
  if (event.stop_hook_active) process.exit(0)

  const top = run('git', ['rev-parse', '--show-toplevel'], event.cwd ?? process.cwd())
  if (top.status !== 0) process.exit(0)
  const root = top.stdout.trim()

  const stateFile = join(tmpdir(), 'opos-lint-changed', `${event.session_id ?? 'session'}.json`)
  const passed = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {}

  /** The files to lint, by application, with the time each was last changed. */
  const byApp = new Map()
  for (const path of changed(root)) {
    const match = source.exec(path)
    if (!match) continue
    const changedAt = statSync(join(root, path)).mtimeMs
    if (passed[path] === changedAt) continue
    const [, app, file] = match
    if (!byApp.has(app)) byApp.set(app, [])
    byApp.get(app).push({ path, file, changedAt })
  }

  const findings = []
  for (const [app, files] of byApp) {
    const dir = join(root, 'apps', app)
    const eslint = join(dir, 'node_modules/.bin/eslint')
    if (!existsSync(eslint)) continue
    const result = run(eslint, ['--max-warnings', '0', ...files.map(({ file }) => file)], dir)
    if (result.status === 0) {
      for (const { path, changedAt } of files) passed[path] = changedAt
    } else if (result.status !== null) {
      findings.push(`apps/${app}:\n${`${result.stdout}${result.stderr}`.trim()}`)
    }
  }

  mkdirSync(join(tmpdir(), 'opos-lint-changed'), { recursive: true })
  writeFileSync(stateFile, JSON.stringify(passed))

  if (findings.length > 0) {
    process.stdout.write(
      JSON.stringify({
        decision: 'block',
        reason: [
          'ESLint refuses files this working tree changed. Fix them before you finish, or say why they stay:',
          ...findings,
        ].join('\n\n'),
      }),
    )
  }
} catch {
  // Lint is no gate here: any failure of the hook lets the agent stop.
}
