import { Injectable } from '@nestjs/common'
import {
  type Cart,
  type FailureReason,
  type OrderStatus,
  type PaymentProvider,
} from '@opos/contract'
import {
  accounts,
  addOns,
  editionMemberships,
  editions,
  merchandiseVariants,
  orderAccounts,
  orderLines,
  orders,
  paymentAttempts,
  paymentProviderAccounts,
  type ProviderAccountMode,
  tenantMemberships,
  ticketTypes,
} from '@opos/db'
import { and, asc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { isUuid } from '../../common/uuid'
import { DiscountsRepository } from './discounts.repository'
import { OfferRepository } from './offer.repository'
import { type OrdersNamed, theOrder } from './orders.repository'

/** The states of an attempt a failure is recorded in: one not confirmed, and not ended. */
export const FAILABLE = ['started', 'failed'] as const

/** An order, as paying for it reads it. */
export interface PayableOrder {
  id: string
  tenantId: string
  editionId: string
  number: string
  status: OrderStatus
  /** Empty for a manual order, which no buyer placed. */
  email: string | null
  totalMinor: number
  currency: string
  holds: boolean
  holdEndsAt: Date | null
  placedAt: Date
  resultTokenHash: string
  /** The discount code the order used, whose use it holds while it holds its stock. */
  discountCodeId: string | null
  /** Its ticket was free: an account holds one an edition (docs/PRODUCT.md, Checkout and orders). */
  freeTicket: boolean
  editionSlug: string
  editionPublished: boolean
  /** Placed while its shop tested: paid through the test account. */
  test: boolean
}

/**
 * The account an order is paid into: the test account for a test order, the real one for any
 * other (docs/specs/0023-test-a-shop-with-a-test-account.md, O1).
 */
export const modeOf = (order: { test: boolean }): ProviderAccountMode =>
  order.test ? 'test' : 'live'

export type StoredAttempt = typeof paymentAttempts.$inferSelect

/**
 * What of an order is no longer there: the row whose capacity or stock is used up, or gone, or
 * the last use of its discount code.
 */
export type Gone =
  { kind: 'ticket-type' | 'add-on' | 'variant'; id: string } | { kind: 'discount-code' }

/**
 * What a provider's module said of an attempt, as the attempt keeps it, the mark of an attempt
 * nobody asks about again: the moment its provider answered when asked about it once more after
 * its order expired, or the moment it started where the provider refused to register it at all,
 * and the mark of the payment that sent its order to review.
 */
export type AttemptChanges = Partial<
  Pick<
    StoredAttempt,
    | 'status'
    | 'paidAmountMinor'
    | 'paidAt'
    | 'confirmedAt'
    | 'moneyWith'
    | 'providerReference'
    | 'failureReason'
    | 'failureCode'
    | 'failureMessage'
    | 'information'
    | 'recheckedAt'
    | 'sentToReview'
  >
>

/**
 * The payments of the orders of the tenant of the open transaction; RLS keeps every query inside
 * it. The transaction is one a caller opened for the tenant an address or an attempt named: the
 * tenant is given, never read from the context.
 */
@Injectable()
export class PaymentsRepository {
  constructor(
    private readonly context: TenantContextService,
    private readonly offers: OfferRepository,
    private readonly discounts: DiscountsRepository,
  ) {}

  /**
   * The order of the tenant with its edition, or undefined. It decides which order a buyer
   * opens, so it filters on the tenant itself too. `lock` holds its row until the transaction
   * ends: whatever then decides what a payment does of it decides alone.
   */
  async order(tenantId: string, orderId: string, lock = false): Promise<PayableOrder | undefined> {
    if (!isUuid(orderId)) return undefined
    return this.orderOf(tenantId, theOrder(orderId), lock)
  }

  /** The order `order` reads, named by a condition: it waits for no read of an identifier. */
  async orderOf(
    tenantId: string,
    named: OrdersNamed,
    lock = false,
  ): Promise<PayableOrder | undefined> {
    const query = this.context
      .tx()
      .select({
        id: orders.id,
        tenantId: orders.tenantId,
        editionId: orders.editionId,
        number: orders.number,
        status: orders.status,
        email: orders.email,
        totalMinor: orders.totalMinor,
        currency: orders.currency,
        holds: orders.holds,
        holdEndsAt: orders.holdEndsAt,
        placedAt: orders.placedAt,
        resultTokenHash: orders.resultTokenHash,
        discountCodeId: orders.discountCodeId,
        freeTicket: orders.freeTicket,
        editionSlug: editions.slug,
        editionPublished: editions.isPublished,
        test: orders.test,
      })
      .from(orders)
      .innerJoin(editions, eq(editions.id, orders.editionId))
      .where(and(eq(orders.tenantId, tenantId), named(orders.id)))
    const [row] = await (lock ? query.for('update', { of: orders }) : query)
    return row
  }

  /** The order of the tenant's attempt, by the attempt's identifier. */
  ofAttempt(tenantId: string, attemptId: string): OrdersNamed {
    return (orderId) =>
      inArray(
        orderId,
        this.context
          .tx()
          .select({ id: paymentAttempts.orderId })
          .from(paymentAttempts)
          .where(and(eq(paymentAttempts.tenantId, tenantId), eq(paymentAttempts.id, attemptId))),
      )
  }

  /** Whether the order of the tenant is attached to the account. */
  async isOf(tenantId: string, orderId: string, accountId: string): Promise<boolean> {
    const [row] = await this.context
      .tx()
      .select({ orderId: orderAccounts.orderId })
      .from(orderAccounts)
      .where(
        and(
          eq(orderAccounts.tenantId, tenantId),
          eq(orderAccounts.orderId, orderId),
          eq(orderAccounts.accountId, accountId),
        ),
      )
    return row !== undefined
  }

  /** The attempts of the tenant's order, the first started first. */
  attempts(tenantId: string, orderId: string): Promise<StoredAttempt[]> {
    return this.context
      .tx()
      .select()
      .from(paymentAttempts)
      .where(and(eq(paymentAttempts.tenantId, tenantId), eq(paymentAttempts.orderId, orderId)))
      .orderBy(asc(paymentAttempts.createdAt), asc(paymentAttempts.id))
  }

  /** The tenant's attempt, or undefined. */
  async attempt(tenantId: string, attemptId: string): Promise<StoredAttempt | undefined> {
    if (!isUuid(attemptId)) return undefined
    const [row] = await this.context
      .tx()
      .select()
      .from(paymentAttempts)
      .where(and(eq(paymentAttempts.tenantId, tenantId), eq(paymentAttempts.id, attemptId)))
    return row
  }

  /** An attempt about to start at the provider, for what the order asks. */
  async addAttempt(order: PayableOrder, provider: PaymentProvider): Promise<string> {
    const [row] = await this.context
      .tx()
      .insert(paymentAttempts)
      .values({
        tenantId: order.tenantId,
        editionId: order.editionId,
        orderId: order.id,
        provider,
        status: 'started',
        amountMinor: order.totalMinor,
      })
      .returning({ id: paymentAttempts.id })
    return row!.id
  }

  async changeAttempt(attemptId: string, changes: AttemptChanges) {
    await this.context
      .tx()
      .update(paymentAttempts)
      .set(changes)
      .where(eq(paymentAttempts.id, attemptId))
  }

  /**
   * Records a failure the provider reported. It does not close the attempt, and changes nothing
   * of one a payment was already confirmed for, or one that ended; with `over` the states it may
   * still be recorded in are fewer.
   */
  async fail(
    attemptId: string,
    failure: { reason: FailureReason; code: string | null; message: string | null },
    over: readonly (typeof FAILABLE)[number][] = FAILABLE,
  ) {
    await this.context
      .tx()
      .update(paymentAttempts)
      .set({
        status: 'failed',
        failureReason: failure.reason,
        failureCode: failure.code,
        failureMessage: failure.message,
      })
      .where(and(eq(paymentAttempts.id, attemptId), inArray(paymentAttempts.status, [...over])))
  }

  /** The provider account of the tenant in `mode`, its credentials sealed. */
  async providerAccount(
    tenantId: string,
    mode: ProviderAccountMode,
  ): Promise<{ provider: PaymentProvider; credentials: string } | undefined> {
    const [row] = await this.context
      .tx()
      .select({
        provider: paymentProviderAccounts.provider,
        credentials: paymentProviderAccounts.credentials,
      })
      .from(paymentProviderAccounts)
      .where(
        and(eq(paymentProviderAccounts.tenantId, tenantId), eq(paymentProviderAccounts.mode, mode)),
      )
    return row
  }

  /**
   * The provider account of the tenant the order named is paid into, as `modeOf` names it: it
   * waits for no read of the order. Undefined for an order the tenant does not have.
   */
  async providerAccountOf(
    tenantId: string,
    named: OrdersNamed,
  ): Promise<{ provider: PaymentProvider; credentials: string } | undefined> {
    const [row] = await this.context
      .tx()
      .select({
        provider: paymentProviderAccounts.provider,
        credentials: paymentProviderAccounts.credentials,
      })
      .from(paymentProviderAccounts)
      .innerJoin(
        orders,
        and(eq(orders.tenantId, paymentProviderAccounts.tenantId), named(orders.id)),
      )
      .where(
        and(
          eq(paymentProviderAccounts.tenantId, tenantId),
          or(
            and(eq(orders.test, true), eq(paymentProviderAccounts.mode, 'test')),
            and(eq(orders.test, false), eq(paymentProviderAccounts.mode, 'live')),
          ),
        ),
      )
    return row
  }

  /** What the order's lines take of the catalog, as the cart that placed them did. */
  async cart(orderId: string): Promise<Cart> {
    const lines = await this.context
      .tx()
      .select({
        kind: orderLines.kind,
        ticketTypeId: orderLines.ticketTypeId,
        addOnId: orderLines.addOnId,
        variantId: orderLines.merchandiseVariantId,
        quantity: orderLines.quantity,
      })
      .from(orderLines)
      .where(eq(orderLines.orderId, orderId))
    const ticket = lines.find((line) => line.ticketTypeId !== null)
    return {
      ticket: ticket ? { ticketTypeId: ticket.ticketTypeId! } : null,
      addOnIds: lines.flatMap((line) => line.addOnId ?? []),
      items: lines.flatMap((line) =>
        line.variantId ? [{ variantId: line.variantId, quantity: line.quantity }] : [],
      ),
    }
  }

  /**
   * Whether what a cart takes is still there, beside what the orders that hold already took:
   * the capacity of its ticket type and of its add-ons, and the stock of its variants. The
   * caller locked those rows first (docs/ARCHITECTURE.md, invariant 9).
   */
  async stillThere(
    editionId: string,
    cart: Cart,
    discountCodeId: string | null = null,
  ): Promise<boolean> {
    return (await this.gone(editionId, cart, discountCodeId)) === undefined
  }

  /**
   * The first thing of a cart that is no longer there, or undefined while all of it is. A
   * discount code is counted last, under the lock of its row: the order that asks holds no use
   * of it now, and takes one when it is paid.
   */
  async gone(
    editionId: string,
    cart: Cart,
    discountCodeId: string | null = null,
  ): Promise<Gone | undefined> {
    const tx = this.context.tx()
    const held = await this.offers.held(editionId)
    if (cart.ticket) {
      const id = cart.ticket.ticketTypeId
      const [type] = await tx
        .select({ capacity: ticketTypes.capacity })
        .from(ticketTypes)
        .where(and(eq(ticketTypes.editionId, editionId), eq(ticketTypes.id, id)))
      const taken = held.ticketTypes.get(id) ?? 0
      if (!type || (type.capacity !== null && taken + 1 > type.capacity)) {
        return { kind: 'ticket-type', id }
      }
    }
    if (cart.addOnIds.length > 0) {
      const rows = await tx
        .select({ id: addOns.id, capacity: addOns.capacity })
        .from(addOns)
        .where(and(eq(addOns.editionId, editionId), inArray(addOns.id, cart.addOnIds)))
      const capacity = new Map(rows.map((row) => [row.id, row.capacity]))
      for (const id of cart.addOnIds) {
        const limit = capacity.get(id)
        const taken = held.addOns.get(id) ?? 0
        if (limit === undefined || (limit !== null && taken + 1 > limit)) {
          return { kind: 'add-on', id }
        }
      }
    }
    if (cart.items.length > 0) {
      const rows = await tx
        .select({ id: merchandiseVariants.id, stock: merchandiseVariants.stock })
        .from(merchandiseVariants)
        .where(
          and(
            eq(merchandiseVariants.editionId, editionId),
            inArray(
              merchandiseVariants.id,
              cart.items.map((item) => item.variantId),
            ),
          ),
        )
      const stock = new Map(rows.map((row) => [row.id, row.stock]))
      for (const item of cart.items) {
        const left = stock.get(item.variantId)
        const taken = held.variants.get(item.variantId) ?? 0
        if (left === undefined || (left !== null && taken + item.quantity > left)) {
          return { kind: 'variant', id: item.variantId }
        }
      }
    }
    if (discountCodeId !== null) {
      const code = await this.discounts.lock(editionId, discountCodeId)
      const uses = code ? await this.discounts.uses(discountCodeId) : 0
      if (!code || (code.usageLimit !== null && uses + 1 > code.usageLimit)) {
        return { kind: 'discount-code' }
      }
    }
    return undefined
  }

  /** What a payment makes of the order: its status, and whether it holds what its lines take. */
  async changeOrder(
    orderId: string,
    changes: Partial<
      Pick<typeof orders.$inferInsert, 'status' | 'holds' | 'holdEndsAt' | 'paidAt' | 'reviewCause'>
    >,
  ) {
    await this.context.tx().update(orders).set(changes).where(eq(orders.id, orderId))
  }

  /**
   * Expires the order when it still awaits payment and its hold has ended: it holds nothing from
   * now, and an attempt nobody paid ends with it. The row is claimed under a lock another process
   * skips, so of several that run at once one expires it; answers whether this one did.
   */
  async expire(orderId: string, now: Date): Promise<boolean> {
    const tx = this.context.tx()
    const [claimed] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.status, 'awaiting-payment'),
          lte(orders.holdEndsAt, now),
        ),
      )
      .for('update', { skipLocked: true })
    if (!claimed) return false
    await tx.update(orders).set({ status: 'expired', holds: false }).where(eq(orders.id, orderId))
    // A failed attempt keeps its reason; a payment confirmed later for either still counts.
    await tx
      .update(paymentAttempts)
      .set({ status: 'ended' })
      .where(and(eq(paymentAttempts.orderId, orderId), eq(paymentAttempts.status, 'started')))
    return true
  }

  /**
   * Who is alerted of an order an org has to settle: the heads, and the orgs with write access
   * to the edition's tickets, by the address of their account. A membership that expired alerts
   * nobody.
   */
  async orgs(tenantId: string, editionId: string): Promise<string[]> {
    const rows = await this.context
      .tx()
      .selectDistinct({ email: sql<string>`lower(${accounts.email})` })
      .from(tenantMemberships)
      .innerJoin(accounts, eq(accounts.id, tenantMemberships.accountId))
      .leftJoin(
        editionMemberships,
        and(
          eq(editionMemberships.tenantMembershipId, tenantMemberships.id),
          eq(editionMemberships.editionId, editionId),
        ),
      )
      .where(
        and(
          eq(tenantMemberships.tenantId, tenantId),
          // Measured when the read runs: this transaction may have waited for the order's lock.
          or(
            isNull(tenantMemberships.expiresAt),
            gt(tenantMemberships.expiresAt, sql`statement_timestamp()`),
          ),
          or(eq(tenantMemberships.role, 'head'), eq(editionMemberships.ticketsAccess, 'write')),
        ),
      )
    return rows.map((row) => row.email).sort()
  }
}
