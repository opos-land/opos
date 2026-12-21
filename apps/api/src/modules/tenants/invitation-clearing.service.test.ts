import { Logger } from '@nestjs/common'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type TenantContextService } from '../../common/als/tenant-context.service'
import { type GlobalDbService } from '../../common/database/global-db.service'
import { InvitationClearing } from './invitation-clearing.service'
import { type InvitationsRepository } from './invitations.repository'

// When the job runs by itself. What a run deletes is in test/pending-invitations.test.ts, against
// the database.

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

describe('the clock of the clearing', () => {
  const clearing = () =>
    new InvitationClearing(
      {} as GlobalDbService,
      {} as TenantContextService,
      {} as InvitationsRepository,
    )

  beforeEach(() => {
    vi.useFakeTimers()
    // The job as a process outside the tests starts it.
    vi.stubEnv('NODE_ENV', 'production')
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('runs ten minutes after the start, then daily, until the process stops', async () => {
    const job = clearing()
    const run = vi.spyOn(job, 'run').mockResolvedValue(0)
    job.onApplicationBootstrap()

    await vi.advanceTimersByTimeAsync(10 * MINUTE - 1)
    expect(run).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2 * DAY)
    expect(run).toHaveBeenCalledTimes(3)

    job.onApplicationShutdown()
    await vi.advanceTimersByTimeAsync(2 * DAY)
    expect(run).toHaveBeenCalledTimes(3)
  })

  it('runs again a day after a run that failed', async () => {
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    const job = clearing()
    const run = vi.spyOn(job, 'run').mockRejectedValueOnce(new Error('down')).mockResolvedValue(0)
    job.onApplicationBootstrap()

    await vi.advanceTimersByTimeAsync(10 * MINUTE + DAY)

    expect(logged).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledTimes(2)
  })
})
