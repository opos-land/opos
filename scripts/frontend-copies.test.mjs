// The panel, the admin application and the portal each hold the waiting core, kept identical so
// that it can move into one shared package (docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md,
// Consequences): a fix made to one copy is made to the three.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const APPLICATIONS = ['panel', 'admin', 'portal']
const COPIES = ['loading.tsx', 'loading.test.tsx', 'skeleton.tsx']

/** The copies of a file that differ from the content most of the copies share. */
function drifted(copies) {
  const counts = new Map()
  for (const { content } of copies) counts.set(content, (counts.get(content) ?? 0) + 1)
  const shared = [...counts].sort((a, b) => b[1] - a[1])[0][0]
  return copies.filter(({ content }) => content !== shared).map(({ path }) => path)
}

describe('the waiting core of the frontends', () => {
  for (const file of COPIES) {
    it(`keeps ${file} the same, byte for byte, in the three applications`, () => {
      const copies = APPLICATIONS.map((application) => {
        const path = `apps/${application}/src/shared/ui/${file}`
        return { path, content: readFileSync(new URL(`../${path}`, import.meta.url), 'latin1') }
      })
      assert.deepEqual(drifted(copies), [], `drifted from the other copies of ${file}`)
    })
  }
})
