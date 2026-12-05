import { type ExecutionContext } from '@nestjs/common'
import { type Reflector } from '@nestjs/core'
import { ThrottlerStorageService } from '@nestjs/throttler'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type TenantContextService } from '../../common/als/tenant-context.service'
import { type GlobalDbService } from '../../common/database/global-db.service'
import { ROUTE_RATE_LIMITS, RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { hashOf } from '../checkout/codes'
import { ScannerGuard } from './scanner.guard'

const ADDRESS = '203.0.113.7'
type Found = { id: string; tenantId: string } | undefined

const storages: ThrottlerStorageService[] = []
afterEach(() => {
  for (const storage of storages.splice(0)) storage.onApplicationShutdown()
})

/** Lets every promise chain that can move on do so. */
const settled = () => new Promise((resolve) => setImmediate(resolve))

/** A guard for requests of one client address, whose lookups of a token wait to be answered. */
function guard() {
  const storage = new ThrottlerStorageService()
  storages.push(storage)
  const limiter = new RouteRateLimiter(storage)
  const lookups: ((found: Found) => void)[] = []
  const global = {
    scannerByToken: vi.fn(() => new Promise<Found>((resolve) => lookups.push(resolve))),
  }
  const context = { clientAddress: () => ADDRESS, setScanner: vi.fn() }
  const reflector = { get: () => 'scannerScans' }
  const scannerGuard = new ScannerGuard(
    global as unknown as GlobalDbService,
    context as unknown as TenantContextService,
    limiter,
    reflector as unknown as Reflector,
  )
  const ask = (token?: string) =>
    scannerGuard.canActivate({
      switchToHttp: () => ({
        getRequest: () => ({ headers: token ? { authorization: `Bearer ${token}` } : {} }),
      }),
      getHandler: () => undefined,
    } as unknown as ExecutionContext)
  const spendRefusals = async () => {
    for (let spent = 0; spent < ROUTE_RATE_LIMITS.scannerRefusals.limit; spent += 1) {
      await limiter.spend('scannerRefusals', `ip:${ADDRESS}`)
    }
  }
  return { ask, global, lookups, context, spendRefusals }
}

const rateLimited = { code: 'request.rate-limited' }

describe('ScannerGuard', () => {
  it('lets a token that names a scanner pass from an address out of refusals', async () => {
    const g = guard()
    await g.spendRefusals()

    const asked = g.ask('of-a-scanner')
    await settled()
    g.lookups[0]!({ id: 'scanner-1', tenantId: 'tenant-1' })

    await expect(asked).resolves.toBe(true)
    expect(g.context.setScanner).toHaveBeenCalledWith({
      id: 'scanner-1',
      tenantId: 'tenant-1',
      tokenHash: hashOf('of-a-scanner'),
    })
  })

  it('refuses an address out of refusals a request with no token, unlooked, or with a token of no scanner', async () => {
    const g = guard()
    await g.spendRefusals()

    await expect(g.ask()).rejects.toMatchObject(rateLimited)
    expect(g.global.scannerByToken).not.toHaveBeenCalled()

    const madeUp = g.ask('made-up')
    await settled()
    g.lookups[0]!(undefined)
    await expect(madeUp).rejects.toMatchObject(rateLimited)
  })

  it('looks up two tokens of an address out of refusals at once', async () => {
    const g = guard()
    await g.spendRefusals()

    const asked = ['a', 'b', 'c'].map((token) => g.ask(token))
    const answered = Promise.allSettled(asked)
    await settled()
    expect(g.global.scannerByToken).toHaveBeenCalledTimes(2)

    g.lookups[0]!(undefined)
    await settled()
    expect(g.global.scannerByToken).toHaveBeenCalledTimes(3)
    g.lookups[1]!(undefined)
    g.lookups[2]!(undefined)
    await answered
  })

  it('looks up at once every token of an address with refusals left', async () => {
    const g = guard()

    const asked = ['a', 'b', 'c'].map((token) => g.ask(token))
    const answered = Promise.allSettled(asked)
    await settled()
    expect(g.global.scannerByToken).toHaveBeenCalledTimes(3)

    for (const lookup of g.lookups) lookup(undefined)
    for (const outcome of await answered) {
      expect(outcome).toMatchObject({ status: 'rejected', reason: { code: 'scanner.revoked' } })
    }
  })
})
