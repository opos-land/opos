import { timingSafeEqual } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import {
  type OrderResult,
  type PaymentProvider,
  RESULT_TOKEN_HOURS,
  type StartedAttempt,
} from '@opos/contract'
import { parseAcceptLanguage } from '@opos/i18n'
import { type ProviderAccountMode } from '@opos/db'
import { TenantContextService, type TenantInContext } from '../../common/als/tenant-context.service'
import { inOrder } from '../../common/database/in-order'
import { notFound } from '../../common/errors/api-error'
import { RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { isUuid } from '../../common/uuid'
import { ENV, type Env } from '../../config/env'
import { CredentialsVault, PaymentProviders } from '../payments/payment-providers'
import { type Credentials } from '../payments/provider'
import { providerUnavailable } from '../shop/shop.errors'
import { alreadyPaid, holdEnded } from './checkout.errors'
import { hashOf } from './codes'
import { withinHold } from './hold'
import { OrderSellers } from './order-sellers.service'
import { attemptOf, PaymentConfirmations } from './payment-confirmations.service'
import { paymentUnderReview } from './payment-under-review'
import { theOrder } from './orders.repository'
import { modeOf, type PayableOrder, PaymentsRepository } from './payments.repository'

const HOUR = 3_600_000

/**
 * Who opens an order: a visitor's tab by the order's result token, or a signed-in account by its
 * own order of the edition the address names. An account's tab may send the token too, for the
 * address the buyer returns to.
 */
export type Opener = { token: string } | { accountId: string; editionId: string; token?: string }

/**
 * The payment attempts of an order and what its result page shows
 * (docs/specs/0004-checkout-and-orders.md, Y1-Y4, R1-R5). Every method runs outside every
 * transaction and opens the tenant's own: a provider is never asked inside one.
 */
@Injectable()
export class PaymentAttempts {
  private readonly apiUrl: string
  private readonly portalUrl: string

  constructor(
    private readonly payments: PaymentsRepository,
    private readonly confirmations: PaymentConfirmations,
    private readonly providers: PaymentProviders,
    private readonly vault: CredentialsVault,
    private readonly context: TenantContextService,
    private readonly limiter: RouteRateLimiter,
    private readonly sellers: OrderSellers,
    @Inject(ENV) env: Pick<Env, 'API_URL' | 'PORTAL_URL'>,
  ) {
    this.apiUrl = env.API_URL.replace(/\/+$/, '')
    this.portalUrl = env.PORTAL_URL.replace(/\/+$/, '')
  }

  /**
   * Starts a payment attempt for the order and answers where to send the buyer. The module is
   * asked about the earlier attempts first: when one was paid, that payment is confirmed instead
   * and no new one starts. `language` is the request's Accept-Language: the provider's pages
   * speak the language of the buyer's interface, or the convention's.
   */
  async start(
    tenant: TenantInContext,
    orderId: string,
    opener: Opener,
    language?: string,
  ): Promise<StartedAttempt> {
    const first = await this.context.withTenant(tenant.id, async () => {
      // The order, the account it is paid into and its attempts are sent together, each by the
      // order's identifier, and judged in this order: nothing of the account or the attempts
      // counts for an order its opener may not open.
      const [order, stored, attempts] = await inOrder(
        this.opened(tenant.id, orderId, opener, new Date()),
        isUuid(orderId) ? this.payments.providerAccountOf(tenant.id, theOrder(orderId)) : undefined,
        isUuid(orderId) ? this.payments.attempts(tenant.id, orderId) : [],
      )
      this.payable(order, new Date())
      // Counted for the order once its opener may open it, so nobody else spends its starts, and
      // before the provider is asked: each start asks about every attempt before it.
      await this.limiter.consume('paymentAttemptsOfOrder', `order:${order.id}`)
      const account = this.account(tenant.id, modeOf(order), stored)
      const earlier = attempts.filter(
        (attempt) => attempt.status === 'started' || attempt.status === 'failed',
      )
      return { order, ...account, earlier }
    })

    for (const attempt of first.earlier) {
      const of = attemptOf(first.order, attempt)
      const answer = await this.providers.state(attempt.provider, first.credentials, of)
      // Unknown whether it was paid: starting another could take the buyer's money twice.
      if (answer.state === 'unavailable') throw providerUnavailable(answer.reason)
      if (answer.state === 'paid') {
        await this.confirmations.take(tenant.id, attempt.id, answer.payment)
        throw alreadyPaid()
      }
    }

    const { attemptId, startedAt } = await this.context.withTenant(tenant.id, async () => {
      // The order as it is now, alone, and its opener judged again: it may have been paid or
      // expired, its edition taken back or its token run out while the provider was asked.
      const order = await this.opened(tenant.id, orderId, opener, new Date(), true)
      // The moment the attempt is found to start within the hold of its order.
      const startedAt = new Date()
      this.payable(order, startedAt)
      return { attemptId: await this.payments.addAttempt(order, first.provider), startedAt }
    })
    const { order } = first
    const token = 'token' in opener ? opener.token : undefined
    const answer = await this.providers.start(first.provider, first.credentials, {
      id: attemptId,
      amountMinor: order.totalMinor,
      currency: order.currency,
      reference: order.number,
      // The convention and the order's number: nothing of the buyer or the ticket holder.
      description: `${tenant.name} ${order.number}`,
      email: order.email ?? '',
      locale: parseAcceptLanguage(language)[0] ?? tenant.defaultLocale,
      // The result page opens with the result token, after the hash, which the browser never
      // sends: no access log holds it. An account that pays from the list of its orders holds
      // none: it returns to the convention's page, where those orders are.
      returnUrl: token
        ? `${this.portalUrl}/${tenant.slug}/${order.editionSlug}/shop/result/${order.id}#token=${encodeURIComponent(token)}`
        : `${this.portalUrl}/${tenant.slug}`,
      // Judged payable a moment ago, so its hold has an end.
      payableUntil: order.holdEndsAt ?? new Date(),
      notificationUrl: `${this.apiUrl}/payments/${first.provider}/notifications/${attemptId}`,
      additionalNotificationUrl: `${this.apiUrl}/payments/${first.provider}/notifications/${attemptId}/additional`,
    })
    if (answer.outcome !== 'started') {
      // Kept as an attempt that ended with no payment. A provider that answered it registered
      // nothing gave its last word of the attempt: marked, it is not asked about again and keeps
      // no account in place once its order expires. One that did not answer may know it. The
      // mark is the moment the attempt started, which is within the hold whenever the provider
      // answers: a mark not after the end of the hold is what tells a refused attempt from one
      // asked about again (ProviderAccountRepository.paymentsUnderWay).
      const refused = answer.outcome === 'refused'
      await this.context.withTenant(tenant.id, () =>
        this.payments.changeAttempt(attemptId, {
          status: 'ended',
          ...(refused && { recheckedAt: startedAt }),
        }),
      )
      throw providerUnavailable(answer.reason)
    }
    // Kept before the buyer is sent there: a provider that finds the attempt by its own
    // identifier alone is asked with it from then on.
    if (answer.providerReference) {
      const providerReference = answer.providerReference
      await this.context.withTenant(tenant.id, () =>
        this.payments.changeAttempt(attemptId, { providerReference }),
      )
    }
    return { redirectUrl: answer.redirectUrl }
  }

  /** What the result page shows of the order: its status and number alone, and its seller. */
  result(tenant: TenantInContext, orderId: string, token: string): Promise<OrderResult> {
    return this.context.withTenant(tenant.id, async () => {
      const at = new Date()
      // The attempts and the seller are sent with the order, and thrown away when its opener may
      // not open it.
      const [order, attempts, sellerOf] = await inOrder(
        this.opened(tenant.id, orderId, { token }, at),
        isUuid(orderId) ? this.payments.attempts(tenant.id, orderId) : [],
        isUuid(orderId) ? this.sellers.ofOrders(tenant.id, theOrder(orderId)) : () => null,
      )
      const last = attempts.at(-1)
      const reviewed = paymentUnderReview(attempts)
      return {
        number: order.number,
        status: order.status,
        test: order.test,
        holdEndsAt:
          order.status === 'awaiting-payment' ? (order.holdEndsAt?.toISOString() ?? null) : null,
        // What starting an attempt would answer, so the page offers a try only while one starts.
        payable: withinHold(order, at),
        // Why the last try failed, for as long as nothing came after it.
        failureReason:
          order.status === 'awaiting-payment' && last?.status === 'failed'
            ? last.failureReason
            : null,
        // Of the payment that sent the order to review, not of one that came after it.
        moneyWith:
          order.status === 'needs-review' && reviewed?.moneyWith
            ? (this.providers.moneyWith(reviewed.provider, reviewed.moneyWith) ?? null)
            : null,
        editionSlug: order.editionSlug,
        seller: sellerOf(order),
      }
    })
  }

  /**
   * The order of the tenant its opener may open, or `404`: a published edition's, or a test
   * order of an edition published or not (docs/specs/0023-test-a-shop-with-a-test-account.md,
   * O1), by its result token for 24 hours from its placing, or the account's own of the edition
   * named. `lock` holds its row until the transaction ends.
   */
  private async opened(
    tenantId: string,
    orderId: string,
    opener: Opener,
    at: Date,
    lock = false,
  ): Promise<PayableOrder> {
    // An account's tie to the order is read behind the order, and behind its lock.
    const [order, tied] = await inOrder(
      this.payments.order(tenantId, orderId, lock),
      'accountId' in opener && isUuid(orderId)
        ? this.payments.isOf(tenantId, orderId, opener.accountId)
        : false,
    )
    if (!order || (!order.editionPublished && !order.test)) throw notFound('order')
    if ('accountId' in opener) {
      if (order.editionId !== opener.editionId || !tied) throw notFound('order')
      return order
    }
    const given = Buffer.from(hashOf(opener.token))
    const stored = Buffer.from(order.resultTokenHash)
    const fresh = at.getTime() - order.placedAt.getTime() <= RESULT_TOKEN_HOURS * HOUR
    if (given.length !== stored.length || !timingSafeEqual(given, stored) || !fresh) {
      throw notFound('order')
    }
    return order
  }

  /** A payment attempt starts only within the hold of an order that awaits payment. */
  private payable(order: PayableOrder, at: Date) {
    if (order.status === 'expired') throw holdEnded()
    if (order.status !== 'awaiting-payment') throw alreadyPaid()
    if (!withinHold(order, at)) throw holdEnded()
  }

  /** The account the order is paid into, as it was read, with its credentials opened. */
  private account(
    tenantId: string,
    mode: ProviderAccountMode,
    account: { provider: PaymentProvider; credentials: string } | undefined,
  ) {
    if (!account || !this.providers.loaded(account.provider, mode)) {
      throw providerUnavailable('the convention has no account of a provider loaded here')
    }
    let credentials: Credentials
    try {
      credentials = this.vault.open(
        { tenantId, provider: account.provider, mode },
        account.credentials,
      )
    } catch {
      // Credentials this API can no longer open, as after its key was replaced.
      throw providerUnavailable('the credentials of the account cannot be opened')
    }
    return { provider: account.provider, credentials }
  }
}
