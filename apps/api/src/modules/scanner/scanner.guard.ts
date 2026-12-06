import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { SkipThrottle } from '@nestjs/throttler'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { ApiError } from '../../common/errors/api-error'
import { Slots } from '../../common/http/slots'
import { RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { hashOf } from '../checkout/codes'
import { scannerRevoked } from './scanner.errors'

const SCANNER_LIMIT = 'scannerLimit'

/** The limit of a scanner's route, counted against the scanner. */
type ScannerLimit = 'scannerScans' | 'scannerHandOuts'

/**
 * How many tokens of client addresses out of refusals one process looks up at once, in all and of
 * one address.
 */
export const OUT_OF_REFUSALS_LOOKUPS = 8
export const OUT_OF_REFUSALS_LOOKUPS_PER_ADDRESS = 2
/** How long such a lookup waits for its turn before it is answered 503. */
export const OUT_OF_REFUSALS_WAIT_MS = 5_000

const refusedAsNoScanner = (error: unknown) =>
  error instanceof ApiError && error.code === 'scanner.revoked'

const rateLimited = (error: unknown) =>
  error instanceof ApiError && error.code === 'request.rate-limited'

/**
 * Names the scanner of a request by the device's token in `Authorization: Bearer`, before
 * anything of the request is read: no token and an unknown one answer alike, and tell nothing
 * of the body. The token is looked up across tenants by its hash, which answers the scanner and
 * its tenant alone; whether the device still stands, and still holds that token, is judged in
 * that tenant's transaction.
 *
 * It counts the request too, in place of the default rate limit: against the scanner the token
 * names, under the limit of the route, or against the client address when the token names none.
 * An address out of those is refused, unless its token names a scanner: the scanners of a venue
 * go on whatever another device behind its address sent. Its tokens are still looked up, a few
 * at once, so that a token made up costs a lookup in turn and no more.
 */
@Injectable()
export class ScannerGuard implements CanActivate {
  private readonly outOfRefusals = new Slots(
    OUT_OF_REFUSALS_LOOKUPS,
    OUT_OF_REFUSALS_LOOKUPS_PER_ADDRESS,
    OUT_OF_REFUSALS_WAIT_MS,
    'lookups of scanners’ tokens',
  )

  constructor(
    private readonly global: GlobalDbService,
    private readonly context: TenantContextService,
    private readonly rateLimiter: RouteRateLimiter,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const { headers } = ctx
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | string[] | undefined> }>()
    const authorization = typeof headers.authorization === 'string' ? headers.authorization : ''
    const token = /^Bearer (\S+)$/.exec(authorization)?.[1]
    const address = `ip:${this.context.clientAddress()}`
    const scanner = await this.rateLimiter
      .counting(
        'scannerRefusals',
        address,
        async () => {
          const found = token && (await this.named(token))
          if (!found) throw scannerRevoked()
          return found
        },
        refusedAsNoScanner,
      )
      .catch((error: unknown) => {
        if (!token || !rateLimited(error)) throw error
        return this.namedOutOfRefusals(token, address, error)
      })
    const limit = this.reflector.get<ScannerLimit>(SCANNER_LIMIT, ctx.getHandler())
    await this.rateLimiter.consume(limit, `scanner:${scanner.id}`)
    this.context.setScanner(scanner)
    return true
  }

  /** The scanner the token names, by its hash, or none. */
  private async named(token: string) {
    const tokenHash = hashOf(token)
    const found = await this.global.scannerByToken(tokenHash)
    return found && { ...found, tokenHash }
  }

  /**
   * The scanner a token of an address out of refusals names, looked up in a turn of that
   * address; a token that names none is answered as the address was, and spends nothing more.
   */
  private async namedOutOfRefusals(token: string, address: string, refusal: unknown) {
    const release = await this.outOfRefusals.take(address)
    try {
      const found = await this.named(token)
      if (!found) throw refusal
      return found
    } finally {
      release()
    }
  }
}

/**
 * A route a scanner calls: ScannerGuard names the scanner and counts the request against
 * `limit`, the scanner's own, and the default rate limit is skipped. That one counts by the
 * client address, which the scanners of a venue share with each other and with its visitors.
 */
export const AsScanner = (limit: ScannerLimit): MethodDecorator =>
  applyDecorators(SkipThrottle(), SetMetadata(SCANNER_LIMIT, limit), UseGuards(ScannerGuard))
