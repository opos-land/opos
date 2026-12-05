import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { forgetGit } from './test-git-env.mjs'

const root = new URL('..', import.meta.url)

test('forgets every variable of git and keeps the rest', () => {
  const env = {
    GIT_DIR: '/repo/.git',
    GIT_INDEX_FILE: 'index',
    GIT_WORK_TREE: '/repo',
    PATH: '/bin',
  }
  forgetGit(env)
  assert.deepEqual(env, { PATH: '/bin' })
})

// A git hook exports GIT_DIR and its kin; a test's git command that inherits them commits, moves
// branches and writes the config of the checkout the hook runs in
test('a process that loads it first, and what it starts, sees no variable of git', () => {
  const seen = execFileSync(
    process.execPath,
    [
      '--import',
      './scripts/test-git-env.mjs',
      '-e',
      `process.stdout.write(require('node:child_process').execFileSync('sh', ['-c', 'echo "\${GIT_DIR:-none} \${GIT_WORK_TREE:-none}"']).toString())`,
    ],
    { cwd: root, env: { ...process.env, GIT_DIR: '/repo/.git', GIT_WORK_TREE: '/repo' } },
  )
  assert.equal(seen.toString().trim(), 'none none')
})

test('pnpm test:scripts loads it in every test process', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  assert.match(scripts['test:scripts'], /^node --import \.\/scripts\/test-git-env\.mjs --test /)
})
