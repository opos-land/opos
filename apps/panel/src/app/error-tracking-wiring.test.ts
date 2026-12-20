import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RouteError } from './route-error'
import { router } from './router'

// The error view and the tracker are wired where no screen's test reaches them: the root route's
// error element and the entry point.

const main = readFileSync(join(import.meta.dirname, '../main.tsx'), 'utf8')

describe('the wiring of the error tracking', () => {
  it('shows the error view for what the root route throws', () => {
    const root = router.routes[0]
    expect(root?.errorElement).toMatchObject({ type: RouteError })
  })

  it('starts the tracker and gives React its handler of uncaught errors', () => {
    expect(main).toMatch(/^startErrorTracking\(\)$/m)
    expect(main).toMatch(/createRoot\(.*, \{ onUncaughtError \}\)/)
  })
})
