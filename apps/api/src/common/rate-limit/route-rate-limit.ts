import { Inject, Injectable } from '@nestjs/common'
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler'
import { ApiError } from '../errors/api-error'
import { type RateLimit } from './rate-limit'

/**
 * The endpoints with a limit of their own, on top of the default. Each one counts in
 * its handler, once the route's guards and permission check have passed, against the tracker it
 * names. A scanner's routes skip the default and count in their guard instead, before anything
 * of the request is read; a provider's notifications skip it too, for a limit of their own. A
 * limit counts against what the request proves, and against the client address only where it
 * proves nothing or guesses (docs/ARCHITECTURE.md, API conventions).
 */
export const ROUTE_RATE_LIMITS = {
  /** Sign-up, resend, sign-in, verify, forgot and Google: one counter, per client address. */
  authentication: { limit: 300, ttl: 300_000 },
  /**
   * A sign-in with a wrong password, per email address, from any client address: the guesses at
   * one account's password, which a guesser's many addresses would otherwise multiply.
   */
  signInFailures: { limit: 20, ttl: 900_000 },
  /**
   * Sign-up, resend and a password reset, per email address, from any client address: each one may
   * be an email to an address that need not be the caller's own.
   */
  authMails: { limit: 5, ttl: 3_600_000 },
  /** `POST /tenants/current/members`, per tenant. */
  invitations: { limit: 20, ttl: 3_600_000 },
  /** `POST /invitations/preview`, per client address. */
  invitationPreview: { limit: 30, ttl: 3_600_000 },
  /** `PUT .../speakers`, per tenant, one for each address not yet a speaker in the edition. */
  speakers: { limit: 100, ttl: 3_600_000 },
  /** `POST /auth/mfa/verify`, `/recover` and `/enable`: one counter, per account. */
  mfa: { limit: 10, ttl: 900_000 },
  /** Every admin route that changes anything: one counter, per admin. */
  adminWrites: { limit: 60, ttl: 3_600_000 },
  /** Every route that takes a file, spent when its body is admitted: one counter, per account. */
  uploads: { limit: 120, ttl: 3_600_000 },
  /**
   * Every route that takes a file of an account's own, per account, a day: a file it replaces stays
   * recoverable in the bucket for months, counted against no limit (modules/files).
   */
  accountUploads: { limit: 10, ttl: 86_400_000 },
  /** `PUT /shop/provider-account`, per tenant: each one asks the payment provider from OPOS. */
  providerConnects: { limit: 20, ttl: 3_600_000 },
  /** `POST .../shop/quote`, per client address: a cart is priced on every change of it. */
  shopQuotes: { limit: 600, ttl: 3_600_000 },
  /** Placing an order, by a visitor or by an account: one counter, per client address. */
  orderPlacements: { limit: 300, ttl: 3_600_000 },
  /** Starting a payment attempt, by a visitor or by an account: one counter, per client address. */
  paymentAttempts: { limit: 300, ttl: 3_600_000 },
  /**
   * Starting a payment attempt for one order, per order, once its opener may open it: each start
   * asks the provider about every earlier attempt of the order, from the address OPOS shares.
   */
  paymentAttemptsOfOrder: { limit: 20, ttl: 3_600_000 },
  /**
   * What a payment provider tells of an attempt, per client address, in place of the default
   * limit: a provider tells of every convention's payments from a few addresses of its own, and
   * of many at once when a sale opens.
   */
  providerNotifications: { limit: 1200, ttl: 60_000 },
  /** Resending an order's confirmation, per order: each one is an email to its buyer. */
  confirmationResends: { limit: 5, ttl: 3_600_000 },
  /**
   * A correction of an order's holder, email or variant that tells its buyer, per order: each is
   * an email, two when the email changes.
   */
  orderCorrections: { limit: 10, ttl: 3_600_000 },
  /** The same, per tenant: their emails go out through the outbox every tenant shares. */
  tenantCorrections: { limit: 200, ttl: 3_600_000 },
  /**
   * A quote and an order whose discount code cannot be used: one counter, per client address. A
   * code is guessed by nobody, and a quote or an order that uses its code spends nothing.
   */
  discountCodeTries: { limit: 30, ttl: 3_600_000 },
  /** The files of an edition's sales, per account: they hold names and email addresses. */
  salesExports: { limit: 30, ttl: 3_600_000 },
  /**
   * `POST /public/order-links/open` with a token that opens nothing, per client address: a token
   * is guessed by nobody. A token that opens its order spends nothing of its address.
   */
  orderLinkOpens: { limit: 60, ttl: 3_600_000 },
  /**
   * `POST /public/order-links/open` with a token that opens its order, per link, by the hash of
   * its token: the attendees behind a venue's address each open their own.
   */
  orderLinkOpensOfLink: { limit: 120, ttl: 3_600_000 },
  /** `POST /public/order-links/renew`, per client address. */
  orderLinkRenewals: { limit: 10, ttl: 3_600_000 },
  /**
   * `POST /public/shop-verification/open` and the picture routes beside it with a token that
   * opens nothing, per client address: a token is guessed by nobody. A token that opens spends
   * nothing of its address (docs/specs/0030-shop-verification-link.md, E5).
   */
  shopVerificationOpens: { limit: 60, ttl: 3_600_000 },
  /**
   * `POST /public/shop-verification/open` with a token that opens, per link, by the hash of its
   * token: whoever holds the link opens it from whatever address.
   */
  shopVerificationOpensOfLink: { limit: 120, ttl: 3_600_000 },
  /** The picture routes of a link, per link: a page asks for each of its pictures. */
  shopVerificationFilesOfLink: { limit: 2000, ttl: 3_600_000 },
  /** `POST /scanner/pair`, per client address: a pairing code is guessed by nobody. */
  scannerPairings: { limit: 30, ttl: 3_600_000 },
  /** `POST /scanner/scans`, per scanner: a busy gate reads a code every few seconds. */
  scannerScans: { limit: 6000, ttl: 3_600_000 },
  /** `POST /scanner/hand-outs`, per scanner. */
  scannerHandOuts: { limit: 6000, ttl: 3_600_000 },
  /**
   * A request of a scanner's route whose token names no scanner, per client address: a token is
   * guessed by nobody. A scanner's routes skip the default limit, which the scanners of a venue
   * would share with each other and with every visitor behind its address.
   */
  scannerRefusals: { limit: 300, ttl: 3_600_000 },
  /** A report of a profile, per client address: each one may be an email to an address it names. */
  profileReports: { limit: 10, ttl: 3_600_000 },
  /**
   * `POST /errors/{app}`, the frontends' tunnel to the error tracker, per client address, in place
   * of the default limit: a page that fails in a loop sends as fast as it fails.
   */
  errorReports: { limit: 60, ttl: 60_000 },
} satisfies Record<string, RateLimit>

export type RouteRateLimitName = keyof typeof ROUTE_RATE_LIMITS

const rateLimited = (retryAfterSeconds: number) =>
  new ApiError(429, 'request.rate-limited', 'Too many requests', undefined, {
    'Retry-After': String(retryAfterSeconds),
  })

/** Counts the endpoint limits in the default limit's in-memory storage, under their own keys. */
@Injectable()
export class RouteRateLimiter {
  /** How many requests of a key `counting` is running now: each may yet be spent. */
  private readonly held = new Map<string, number>()

  constructor(@Inject(ThrottlerStorage) private readonly storage: ThrottlerStorageService) {}

  /** Spends one request of `tracker`; above the limit, 429 with Retry-After in seconds. */
  async consume(name: RouteRateLimitName, tracker: string) {
    const { limit, ttl } = ROUTE_RATE_LIMITS[name]
    const { isBlocked, timeToBlockExpire } = await this.storage.increment(
      `${name}:${tracker}`,
      ttl,
      limit,
      ttl,
      name,
    )
    if (isBlocked) throw rateLimited(timeToBlockExpire)
  }

  /**
   * Refuses a blocked `tracker` with the 429 `consume` answers it, and spends nothing: for a
   * route that counts only its requests that fail, each with `spend` once it is answered.
   */
  check(name: RouteRateLimitName, tracker: string) {
    const record = this.storage.storage.get(`${name}:${tracker}`)
    if (!record?.isBlocked) return
    const retryAfter = Math.ceil((record.blockExpiresAt - Date.now()) / 1000)
    if (retryAfter > 0) throw rateLimited(retryAfter)
  }

  /**
   * Spends one request of `tracker` for a request already answered, and refuses nothing. The
   * tracker that spends the last request of its limit is blocked at once, where `consume` blocks
   * the one that asks for one more: the next `check` or `consume` refuses it.
   */
  async spend(name: RouteRateLimitName, tracker: string) {
    const { limit, ttl } = ROUTE_RATE_LIMITS[name]
    await this.storage.increment(`${name}:${tracker}`, ttl, limit - 1, ttl, name)
  }

  /**
   * Runs `request` for a route that counts only its requests that fail: a blocked `tracker` is
   * refused as by `check`, and a request that fails as `failed` tells is spent once it is
   * answered. No more of a tracker's requests run at once than it has left, and one where none
   * is left: sent together, they are not all answered before the first of them is counted.
   */
  async counting<T>(
    name: RouteRateLimitName,
    tracker: string,
    request: () => Promise<T>,
    failed: (error: unknown) => boolean,
  ): Promise<T> {
    this.check(name, tracker)
    const key = `${name}:${tracker}`
    const counted = this.storage.storage.get(key)?.totalHits.get(name) ?? 0
    const held = this.held.get(key) ?? 0
    // The ones running end soon, whatever they are answered.
    if (held >= Math.max(1, ROUTE_RATE_LIMITS[name].limit - counted)) throw rateLimited(1)
    this.held.set(key, held + 1)
    try {
      return await request()
    } catch (error) {
      if (failed(error)) await this.spend(name, tracker)
      throw error
    } finally {
      const left = (this.held.get(key) ?? 1) - 1
      if (left > 0) this.held.set(key, left)
      else this.held.delete(key)
    }
  }
}
