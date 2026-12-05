import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SOURCE = join(import.meta.dirname, '..')

/** Every module of the panel but its tests. */
const modules = (dir: string): { file: string; source: string }[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return modules(path)
    if (!/\.tsx?$/.test(entry.name) || entry.name.includes('.test.')) return []
    return [{ file: relative(SOURCE, path), source: readFileSync(path, 'utf8') }]
  })

const all = modules(SOURCE)

// A date, a time or both are typed as text or picked from a calendar and a list, in `DateField`
// and `DateTimeField` of shared/ui (docs/ARCHITECTURE.md, Frontends): never in the browser's own
// field, which takes no pasted value and wraps its hours around.
describe('date fields', () => {
  it('are found', () => {
    expect(all.some(({ source }) => source.includes('<DateTimeField'))).toBe(true)
    expect(all.some(({ source }) => source.includes('<DateField'))).toBe(true)
  })

  it('are never the native ones', () => {
    const native = all
      .filter(({ source }) => /type=["'{`]*(date|datetime-local|time|month|week)\b/.test(source))
      .map(({ file }) => file)

    expect(native).toEqual([])
  })
})
