import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { exportsOf, listing } from './exports.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), 'exports.mjs')
const repository = join(dirname(fileURLToPath(import.meta.url)), '../../../..')

test('declarations exported inline are named', () => {
  const text = [
    'export function LinkRow() {}',
    'export async function load() {}',
    'export const linkClass = "a"',
    'export class Store {}',
    'function hidden() {}',
  ].join('\n')
  assert.deepEqual(exportsOf(text), ['LinkRow', 'load', 'linkClass', 'Store'])
})

test('an export list, over several lines, gives its public names without types', () => {
  const text = [
    'function Button() {}',
    'export {',
    '  Button,',
    '  buttonVariants as variants,',
    '  type ButtonProps,',
    '}',
  ].join('\n')
  assert.deepEqual(exportsOf(text), ['Button', 'variants'])
})

test('type exports and re-exports of whole modules are left out', () => {
  const text = [
    'export type Size = "sm"',
    'export interface Props {}',
    "export * from './button'",
  ].join('\n')
  assert.deepEqual(exportsOf(text), [])
})

test('the listing names each application, then each file with its exports, tests aside', () => {
  const root = mkdtempSync(join(tmpdir(), 'opos-ui-exports-'))
  try {
    for (const app of ['panel', 'portal', 'admin']) {
      mkdirSync(join(root, 'apps', app, 'src/shared/ui'), { recursive: true })
    }
    const ui = join(root, 'apps/panel/src/shared/ui')
    writeFileSync(join(ui, 'link-row.tsx'), 'export function LinkRow() {}\nexport function RowLink() {}\n')
    writeFileSync(join(ui, 'link-row.test.tsx'), 'export const nothing = 1\n')
    writeFileSync(join(ui, 'index.ts'), "export * from './link-row'\n")
    writeFileSync(join(ui, 'styles.css'), '')
    assert.equal(
      listing(root),
      ['panel', '  link-row.tsx: LinkRow, RowLink', 'portal', 'admin'].join('\n'),
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('run as a script, it lists the compositions of this repository', () => {
  const result = spawnSync('node', [script], { cwd: repository, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /^panel\n/)
  assert.match(result.stdout, /link-row\.tsx: .*LinkRow/)
  assert.match(result.stdout, /irreversible-action\.tsx: IrreversibleAction/)
  assert.match(result.stdout, /\nportal\n/)
  assert.match(result.stdout, /\nadmin\n/)
})
