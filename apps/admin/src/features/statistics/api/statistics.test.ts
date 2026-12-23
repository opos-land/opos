import { describe, expect, it } from 'vitest'
import { statisticsOptions } from './statistics'

// The conventions and the accounts change outside the admin application, and the screen shows the
// numbers of the moment it is opened (docs/specs/0035-platform-statistics.md, S2).
describe('the read of the statistics', () => {
  it('is never counted as fresh, and leaves nothing for the next visit to show first', () => {
    expect(statisticsOptions().staleTime).toBe(0)
    expect(statisticsOptions().gcTime).toBe(0)
  })
})
