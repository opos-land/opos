import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = join(dirname(fileURLToPath(import.meta.url)), 'lint-changed.mjs')

let root
let state

const git = (...args) => {
  const result = spawnSync(
    'git',
    ['-c', 'user.email=test@example.com', '-c', 'user.name=test', ...args],
    { cwd: root, encoding: 'utf8' },
  )
  assert.equal(result.status, 0, result.stderr)
}

const write = (path, text = 'export {}\n') => {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), text)
}

/** An ESLint of an application that prints its arguments and exits with `code`. */
const eslint = (app, code) => {
  const bin = join(root, 'apps', app, 'node_modules/.bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'eslint'), `#!/bin/sh\necho "${app}: $*"\nexit ${code}\n`, {
    mode: 0o755,
  })
}

const run = (event = {}, input = JSON.stringify({ cwd: root, session_id: 's1', ...event })) => {
  const result = spawnSync('node', [script], {
    input,
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: state },
  })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout === '' ? null : JSON.parse(result.stdout)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lint-changed-repo-'))
  state = mkdtempSync(join(tmpdir(), 'lint-changed-state-'))
  git('init', '-q')
  write('.gitignore', 'node_modules/\n')
  git('add', '.')
  git('commit', '-q', '-m', 'init')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
  rmSync(state, { recursive: true, force: true })
})

test('a changed screen that fails ESLint blocks the stop with the output', () => {
  eslint('portal', 1)
  write('apps/portal/src/features/shop/pages/shop-page.tsx')
  const output = run()
  assert.equal(output.decision, 'block')
  assert.match(output.reason, /portal: --max-warnings 0 src\/features\/shop\/pages\/shop-page\.tsx/)
})

test('a changed file that passes ESLint lets the agent stop', () => {
  eslint('panel', 0)
  write('apps/panel/src/app/router.tsx')
  assert.equal(run(), null)
})

test('each application is linted in its own directory', () => {
  eslint('panel', 1)
  eslint('admin', 1)
  write('apps/panel/src/a.ts')
  write('apps/admin/src/b.tsx')
  const { reason } = run()
  assert.match(reason, /panel: --max-warnings 0 src\/a\.ts/)
  assert.match(reason, /admin: --max-warnings 0 src\/b\.tsx/)
})

test('a file that passed is not linted again until it changes', () => {
  eslint('portal', 0)
  write('apps/portal/src/a.tsx')
  assert.equal(run(), null)
  eslint('portal', 1)
  assert.equal(run(), null)
  utimesSync(join(root, 'apps/portal/src/a.tsx'), new Date(), new Date(Date.now() + 5_000))
  assert.equal(run().decision, 'block')
})

test('a file that failed is linted again on the next stop', () => {
  eslint('portal', 1)
  write('apps/portal/src/a.tsx')
  assert.equal(run().decision, 'block')
  assert.equal(run().decision, 'block')
})

test('the passes of one session do not count for another', () => {
  eslint('portal', 0)
  write('apps/portal/src/a.tsx')
  assert.equal(run(), null)
  eslint('portal', 1)
  assert.equal(run({ session_id: 's2' }).decision, 'block')
})

test('a stop that a stop hook already continued is never blocked again', () => {
  eslint('portal', 1)
  write('apps/portal/src/a.tsx')
  assert.equal(run({ stop_hook_active: true }), null)
})

test('a modified tracked file counts, a deleted one does not', () => {
  write('apps/portal/src/kept.tsx')
  write('apps/portal/src/gone.tsx')
  git('add', '.')
  git('commit', '-q', '-m', 'files')
  eslint('portal', 1)
  write('apps/portal/src/kept.tsx', 'export const a = 1\n')
  rmSync(join(root, 'apps/portal/src/gone.tsx'))
  const { reason } = run()
  assert.match(reason, /src\/kept\.tsx/)
  assert.doesNotMatch(reason, /gone/)
})

test('a renamed file is linted under its new name', () => {
  write('apps/portal/src/old.tsx')
  git('add', '.')
  git('commit', '-q', '-m', 'old')
  git('mv', 'apps/portal/src/old.tsx', 'apps/portal/src/new.tsx')
  eslint('portal', 1)
  const { reason } = run()
  assert.match(reason, /src\/new\.tsx/)
  assert.doesNotMatch(reason, /old\.tsx/)
})

test('files outside the sources of the three applications are not linted', () => {
  eslint('portal', 1)
  write('packages/db/src/a.ts')
  write('apps/api/src/a.ts')
  write('apps/portal/vite.config.ts')
  write('apps/portal/src/styles.css', '')
  assert.equal(run(), null)
})

test('an application without its ESLint installed is skipped', () => {
  write('apps/portal/src/a.tsx')
  assert.equal(run(), null)
})

test('input that is not JSON, or a directory that is no repository, blocks nothing', () => {
  assert.equal(run({}, 'not json'), null)
  assert.equal(run({ cwd: state }), null)
})
