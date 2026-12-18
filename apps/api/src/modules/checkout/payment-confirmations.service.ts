import { Injectable } from '@nestjs/common'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { inOrder } from '../../common/database/in-order'
import { isUuid } from '../../common/uuid'
import { CredentialsVault, PaymentProviders } from '../payments/payment-providers'
import { type AttemptOf, type Credentials, type ReportedPayment } from '../payments/provider'
import { providerUnavailable } from '../shop/shop.errors'
import { OrderSettlement } from './order-settlement.service'
import { OrdersRepository } from './orders.repository'
import {
  modeOf,
  type PayableOrder,
  PaymentsRepository,
  type StoredAttempt,
} from './payments.repository'

/**
 * What a payment does of its order: it pays it, sends it to review, or is one the order no
 * longer needs. A repeat is a payment already taken, which changes nothing.
 */
export type Confirmation = 'paid' | 'review' | 'not-needed' | 'repeat'

type Decision = Exclude<Confirmation, 'repeat'>

interface Found {
  order: PayableOrder
  attempt: StoredAttempt
  credentials: Credentials
}

/** An attempt as the provider's module is asked about it. */
export const attemptOf = (order: PayableOrder, attempt: StoredAttempt): AttemptOf => ({
  id: attempt.id,
  amountMinor: attempt.amountMinor,
  currency: order.currency,
  reference: order.number,
  providerReference: attempt.providerReference,
})

/**
 * Takes a payment a provider's module reports of an attempt
 * (docs/specs/0004-checkout-and-orders.md, Y5-Y11), in three steps: a transaction that locks the
 * order with its limits and decides what the payment does; the module's `settle` or `refuse`,
 * outside every transaction; a transaction that writes the outcome. The order becomes "Paid" only
 * in the last one, so a `settle` that did not answer leaves the order as it was, and the payment
 * is taken again when the provider repeats its notification.
 */
@Injectable()
export class PaymentConfirmations {
  constructor(
    private readonly payments: PaymentsRepository,
    private readonly orders: OrdersRepository,
    private readonly settlement: OrderSettlement,
    private readonly providers: PaymentProviders,
    private readonly vault: CredentialsVault,
    private readonly context: TenantContextService,
  ) {}

  /** Runs outside every transaction: it opens the tenant's own. */
  async take(
    tenantId: string,
    attemptId: string,
    reported: ReportedPayment,
    at = new Date(),
  ): Promise<Confirmation> {
    let payment = reported
    const first = await this.context.withTenant(tenantId, async () => {
      const found = await this.locked(tenantId, attemptId)
      if (!found) return undefined
      return { ...found, decision: await this.decide(found.order, payment) }
    })
    // An attempt already confirmed, or one whose account is gone: nothing is asked of a provider.
    if (!first || first.attempt.confirmedAt) return 'repeat'

    const { provider } = first.attempt
    const of = attemptOf(first.order, first.attempt)
    let refused = false
    if (first.decision === 'not-needed') {
      // Refused where the provider can: the money then stays with the buyer. One the provider
      // did not say it refused or kept is taken again when the notification repeats.
      const answer = await this.providers.refuse(provider, first.credentials, of, payment)
      if ('unavailable' in answer) throw providerUnavailable(answer.unavailable)
      refused = answer.refused
      // Kept at what the provider took, when it says.
      if (!answer.refused && answer.paidAmountMinor !== undefined) {
        payment = { ...payment, paidAmountMinor: answer.paidAmountMinor }
      }
    } else {
      // Also for a payment that sends its order to review: the money is then with the
      // convention, for an org to settle.
      const answer = await this.providers.settle(provider, first.credentials, of, payment)
      if (answer.outcome !== 'settled') throw providerUnavailable(answer.reason)
      // What the provider took, when it says: the order is decided on it again below.
      if (answer.paidAmountMinor !== undefined) {
        payment = { ...payment, paidAmountMinor: answer.paidAmountMinor }
      }
    }
    const taken = first.decision !== 'not-needed' || !refused
    const information = taken
      ? await this.providers.information(provider, first.credentials, of, payment)
      : {}

    return this.context.withTenant(tenantId, async () => {
      const found = await this.locked(tenantId, attemptId)
      // Taken meanwhile by another request for the same notification.
      if (!found || found.attempt.confirmedAt) return 'repeat'
      const { order, attempt } = found
      // The attempt's change is sent at once, and waited for with what follows it: nothing
      // after it needs its answer.
      const changed = this.payments.changeAttempt(attempt.id, {
        status: taken ? 'paid' : 'refused',
        paidAmountMinor: payment.paidAmountMinor,
        paidAt: payment.paidAt,
        confirmedAt: at,
        moneyWith: taken ? 'convention' : 'buyer',
        providerReference: payment.providerReference,
        information,
      })
      // Its failure is handled where it is waited for; until then it is no unhandled one.
      changed.catch(() => undefined)
      // The order as it is now: it may have been paid or expired since the first step decided.
      // A failure of the change ended the transaction first, and is the one told.
      const decision =
        first.decision === 'not-needed'
          ? 'not-needed'
          : await this.decide(order, payment).catch(async (error: unknown) => {
              await inOrder(changed)
              throw error
            })
      const of = { tenantId, editionId: order.editionId, orderId: order.id }
      // The emails of this payment tell of it, whatever the order takes after it.
      const told = attempt.id
      if (decision === 'paid') {
        // An expired order takes again what it held; one awaiting payment holds it already.
        await inOrder(
          changed,
          this.payments.changeOrder(order.id, {
            status: 'paid',
            holds: true,
            holdEndsAt: null,
            paidAt: at,
          }),
          order.email
            ? this.settlement.paid({ ...of, email: order.email, freeTicket: order.freeTicket })
            : undefined,
        )
        return 'paid'
      }
      const [, orgs] = await inOrder(
        changed,
        this.payments.orgs(tenantId, order.editionId),
        decision === 'review'
          ? // It keeps what it still holds until an org settles it, and takes nothing it let go.
            this.payments.changeOrder(order.id, {
              status: 'needs-review',
              // Another amount than the total, or the right one for what is no longer there.
              reviewCause: payment.paidAmountMinor === order.totalMinor ? 'unavailable' : 'amount',
            })
          : undefined,
        // The payment an org settles and the decline tells of: this one, whose transaction sent
        // the order to review, not one whose confirmation began earlier and ends after it.
        decision === 'review'
          ? this.payments.changeAttempt(attempt.id, { sentToReview: true })
          : undefined,
      )
      if (decision === 'review') {
        await inOrder(
          order.email
            ? this.orders.queueEmail(of, 'payment-under-review', order.email, told)
            : undefined,
          ...orgs.map((org) => this.orders.queueEmail(of, 'needs-review', org, told)),
        )
        return 'review'
      }
      // A payment the order does not need changes nothing of it. The buyer is told where the
      // money is; the orgs are alerted when it is with the convention, for them to return.
      await inOrder(
        order.email
          ? this.orders.queueEmail(of, 'payment-not-needed', order.email, told)
          : undefined,
        ...(taken
          ? orgs.map((org) => this.orders.queueEmail(of, 'payment-not-needed-orgs', org, told))
          : []),
      )
      return 'not-needed'
    })
  }

  /**
   * The attempt with its order locked, and the credentials of the account it is paid into, opened.
   * Undefined when the attempt, or an account of its provider, is not there.
   */
  private async locked(tenantId: string, attemptId: string): Promise<Found | undefined> {
    if (!isUuid(attemptId)) return undefined
    // All of it by the attempt's identifier, sent together, in the order the server takes the
    // locks: the order's row, then the order a "Buy more" order adds to, before any limit, since
    // a payment joins its QR code. The attempt is read under the order's lock: another request
    // may have confirmed it meanwhile.
    const named = this.payments.ofAttempt(tenantId, attemptId)
    const [order, , account, attempt] = await inOrder(
      this.payments.orderOf(tenantId, named, true),
      this.orders.lockExtendedOf(tenantId, named),
      this.payments.providerAccountOf(tenantId, named),
      this.payments.attempt(tenantId, attemptId),
    )
    if (!attempt || !order) return undefined
    if (account?.provider !== attempt.provider) return undefined
    const credentials = this.vault.open(
      { tenantId, provider: account.provider, mode: modeOf(order) },
      account.credentials,
    )
    return { order, attempt, credentials }
  }

  /**
   * What a payment does of the order as it stands. For an expired one it locks the limits the
   * order's lines touch before it counts, as placing an order does. An expired order of a free
   * ticket goes to review, holding nothing, once its account took another free ticket meanwhile:
   * an account holds one an edition, and a test order counts in no limit (docs/PRODUCT.md,
   * Checkout and orders).
   */
  private async decide(order: PayableOrder, payment: ReportedPayment): Promise<Decision> {
    if (order.status !== 'awaiting-payment' && order.status !== 'expired') return 'not-needed'
    // An amount that differs from the total never pays the order.
    if (payment.paidAmountMinor !== order.totalMinor) return 'review'
    if (order.status === 'awaiting-payment') return 'paid'
    const cart = await this.payments.cart(order.id)
    await this.orders.lockLimits(order.editionId, cart)
    if (!(await this.payments.stillThere(order.editionId, cart, order.discountCodeId))) {
      return 'review'
    }
    if (order.freeTicket && !order.test && (await this.orders.anotherFreeTicket(order))) {
      return 'review'
    }
    return 'paid'
  }
}
