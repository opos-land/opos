import { Injectable } from '@nestjs/common'
import {
  type AgeBand,
  type Bought,
  type Cart,
  type ManualReason,
  type OrderStatus,
  type PricedLine,
} from '@opos/contract'
import {
  accounts,
  addOns,
  editions,
  editionShops,
  merchandiseVariants,
  orderAccounts,
  orderConsents,
  orderCustomFieldAnswers,
  orderEmails,
  orderLines,
  orderQrCodeOrders,
  orderQrCodes,
  orders,
  ticketTypes,
} from '@opos/db'
import {
  and,
  asc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  notExists,
  type SQL,
  sql,
} from 'drizzle-orm'
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { inOrder } from '../../common/database/in-order'
import { isUuid } from '../../common/uuid'
import { providerAccountLockKey } from '../shop/provider-account-lock'
import { orderNumber } from './codes'
import { placementKeyLockKey } from './placement-key-lock'
import { type UnpaidOrdersOf, unpaidOrdersLockKey } from './unpaid-orders-lock'

/**
 * Which orders a read is of, as a condition on the column that holds an order's identifier:
 * one order, or those a subselect finds from what the request knows. A read of orders named so
 * waits for no other read's answer, and its statement has one text however many it finds.
 */
export type OrdersNamed = (orderId: AnyPgColumn) => SQL

/** The one order of the identifier. */
export const theOrder =
  (id: string): OrdersNamed =>
  (orderId) =>
    eq(orderId, id)

/** An order as it is written when it is placed. */
export interface NewOrder {
  tenantId: string
  editionId: string
  number: string
  status: 'awaiting-payment' | 'paid' | 'paid-manual'
  /** Null for a manual order, which nobody placed in the shop. */
  email: string | null
  holderName: string
  ageBand: AgeBand | null
  totalMinor: number
  holdEndsAt: Date | null
  placedAt: Date
  paidAt: Date | null
  guardianConsentAcknowledgedAt: Date | null
  providerConsentAcceptedAt: Date | null
  resultTokenHash: string
  /** The hash of the key its checkout placed it with; none for an order sent with no key. */
  placementKeyHash?: string | null
  /** Why an org recorded it in the panel, and what it noted of it. */
  manualReason?: ManualReason
  note?: string | null
  /** The discount code the order used; its discount line carries what the code took off. */
  discountCodeId?: string | null
  /** Its ticket was free as it was priced, which an account holds one of an edition. */
  freeTicket?: boolean
  /** The order a "Buy more" order adds to, whose QR code it joins once paid. */
  extendsOrderId?: string | null
  /** Placed while its shop tested (docs/specs/0023-test-a-shop-with-a-test-account.md, O1). */
  test?: boolean
}

/** An account's own order, as "Buy more" judges it. */
export interface OwnOrder {
  id: string
  editionId: string
  status: OrderStatus
  email: string | null
  holderName: string
  test: boolean
}

/** The order a placement key placed, as a checkout sent again is answered with it. */
export interface PlacedBefore {
  id: string
  number: string
  status: OrderStatus
  email: string | null
  totalMinor: number
}

/** What kinds of email an order sends. */
export type OrderEmailKind = (typeof orderEmails.kind.enumValues)[number]

/**
 * The orders of the tenant of the open transaction; RLS keeps every query inside it. The
 * transaction is one a caller opened for the tenant an address named, or the request's own: the
 * tenant and the edition are given, never read from the context.
 */
@Injectable()
export class OrdersRepository {
  constructor(private readonly context: TenantContextService) {}

  /**
   * Whether the shop of the edition of the tenant is in test mode, its edition published or not
   * (docs/specs/0023-test-a-shop-with-a-test-account.md, O1). `lock` shares the lock of the
   * shop's row until the transaction ends, so that a test ended or a shop opened meanwhile is
   * waited for and read: no test order is placed past the end of its test.
   */
  async testing(tenantId: string, editionId: string, lock = false): Promise<boolean> {
    if (!isUuid(editionId)) return false
    const query = this.context
      .tx()
      .select({ testingSince: editionShops.testingSince })
      .from(editionShops)
      .where(and(eq(editionShops.tenantId, tenantId), eq(editionShops.editionId, editionId)))
    const [row] = await (lock ? query.for('share') : query)
    return row?.testingSince != null
  }

  /**
   * The published edition of the tenant, or undefined. It is the only guard of the route an
   * account places an order through, so it filters on the tenant itself too.
   */
  async publishedEdition(tenantId: string, editionId: string): Promise<{ id: string } | undefined> {
    if (!isUuid(editionId)) return undefined
    const [row] = await this.context
      .tx()
      .select({ id: editions.id })
      .from(editions)
      .where(
        and(
          eq(editions.tenantId, tenantId),
          eq(editions.id, editionId),
          eq(editions.isPublished, true),
        ),
      )
    return row
  }

  /**
   * The order of the edition a placement key placed, by the key's hash, or undefined. It is read
   * under a lock of the key in the edition, held until the transaction ends: the same checkout
   * sent at the same moment waits here, and then finds the order the first one placed. The lock
   * is the first a placing takes: whoever waits for it holds no other, so it stands in no other
   * lock's way. The row of the order found is locked too: a checkout sent again writes it, for
   * its new result token, and as every change of an order it locks that row before any limit.
   */
  async placedWith(
    tenantId: string,
    editionId: string,
    keyHash: string,
  ): Promise<PlacedBefore | undefined> {
    const tx = this.context.tx()
    // Sent together: the read runs once the lock is held.
    const [, [row]] = await inOrder(
      tx.execute(
        sql`select pg_advisory_xact_lock(${placementKeyLockKey(editionId, keyHash)}::bigint)`,
      ),
      tx
        .select({
          id: orders.id,
          number: orders.number,
          status: orders.status,
          email: orders.email,
          totalMinor: orders.totalMinor,
        })
        .from(orders)
        .where(
          and(
            eq(orders.tenantId, tenantId),
            eq(orders.editionId, editionId),
            eq(orders.placementKeyHash, keyHash),
          ),
        )
        .for('update'),
    )
    return row
  }

  /** Gives the order another result token: the one before opens nothing from here on. */
  async renewResultToken(order: { tenantId: string; orderId: string }, resultTokenHash: string) {
    await this.context
      .tx()
      .update(orders)
      .set({ resultTokenHash })
      .where(and(eq(orders.tenantId, order.tenantId), eq(orders.id, order.orderId)))
  }

  /**
   * Locks the rows that carry the limits a cart touches, in one fixed order: the ticket type, then
   * the add-ons, then the variants, each by identifier. Whatever counts what orders hold of them
   * afterwards counts alone: another order of the same thing waits here, and so does a change of
   * its capacity or its stock (docs/ARCHITECTURE.md, invariant 9).
   */
  async lockLimits(editionId: string, cart: Cart) {
    const tx = this.context.tx()
    // Sent together: the database takes the locks in the order sent, one once the other is held.
    await inOrder(
      cart.ticket &&
        tx
          .select({ id: ticketTypes.id })
          .from(ticketTypes)
          .where(
            and(eq(ticketTypes.editionId, editionId), eq(ticketTypes.id, cart.ticket.ticketTypeId)),
          )
          .for('update'),
      cart.addOnIds.length > 0 &&
        tx
          .select({ id: addOns.id })
          .from(addOns)
          .where(and(eq(addOns.editionId, editionId), inArray(addOns.id, cart.addOnIds)))
          .orderBy(asc(addOns.id))
          .for('update'),
      cart.items.length > 0 &&
        tx
          .select({ id: merchandiseVariants.id })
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
          .orderBy(asc(merchandiseVariants.id))
          .for('update'),
    )
  }

  /**
   * Keeps the provider account of the tenant as it is until the order is placed, sharing its lock
   * with the other orders being placed: a change of its credentials waits, then counts the order
   * and is refused, so the payment is confirmed with the credentials it starts with.
   */
  async holdProviderAccount(tenantId: string) {
    await this.context
      .tx()
      .execute(
        sql`select pg_advisory_xact_lock_shared(${providerAccountLockKey(tenantId)}::bigint)`,
      )
  }

  /**
   * What the buyer holds of the edition's limits: how many of its orders await payment, and how
   * many free tickets it holds in orders that await payment, are paid or need review
   * (docs/PRODUCT.md, Checkout and orders). An account's are those on the account, a visitor's
   * those under the email that are on no account. Anyone places a visitor's order under any
   * email, so such orders never count against the account whose email it is. A test order counts
   * in neither (docs/specs/0023-test-a-shop-with-a-test-account.md, O2). The counts are taken
   * under a lock of the account or the email in the edition, held until the order is written:
   * another order of the same buyer waits here, whatever its cart, and then counts this one. It
   * comes after the order's other locks, so no order waits for it while it holds a row another
   * needs.
   */
  async held(
    editionId: string,
    buyer: UnpaidOrdersOf,
  ): Promise<{ unpaid: number; freeTickets: number }> {
    const tx = this.context.tx()
    const attached = tx
      .select({ orderId: orderAccounts.orderId })
      .from(orderAccounts)
      .where(
        and(
          eq(orderAccounts.orderId, orders.id),
          'accountId' in buyer ? eq(orderAccounts.accountId, buyer.accountId) : undefined,
        ),
      )
    // Sent together: the count runs once the lock is held.
    const [, [row]] = await inOrder(
      tx.execute(
        sql`select pg_advisory_xact_lock(${unpaidOrdersLockKey(editionId, buyer)}::bigint)`,
      ),
      tx
        .select({
          unpaid: sql<number>`(count(*) filter (where ${orders.status} = 'awaiting-payment'))::int`,
          // A free ticket is held while its order holds what it took: one in review that let go
          // of its hold before its payment came holds none.
          freeTickets: sql<number>`(count(*) filter (where ${orders.freeTicket} and ${orders.holds}))::int`,
        })
        .from(orders)
        .where(
          and(
            eq(orders.editionId, editionId),
            inArray(orders.status, ['awaiting-payment', 'paid', 'needs-review']),
            eq(orders.test, false),
            'accountId' in buyer
              ? exists(attached)
              : and(eq(orders.email, buyer.email), notExists(attached)),
          ),
        ),
    )
    return row!
  }

  /**
   * Whether the account a paid order is on holds another free ticket in the edition, counted
   * under the account's lock as placing counts it: for an order of a free ticket that holds
   * nothing, before a payment or an org gives it back what it held. The account is the one the
   * order is on, or for one on no account the one its confirmed email belongs to, which
   * settlement puts it on (OrderSettlement). The caller locked the limits of the order's lines
   * first.
   */
  async anotherFreeTicket(order: {
    id: string
    editionId: string
    email: string | null
  }): Promise<boolean> {
    const [on] = await this.context
      .tx()
      .select({ accountId: orderAccounts.accountId })
      .from(orderAccounts)
      .where(eq(orderAccounts.orderId, order.id))
    const accountId = on?.accountId ?? (order.email ? await this.accountOf(order.email) : undefined)
    if (!accountId) return false
    return (await this.held(order.editionId, { accountId })).freeTickets > 0
  }

  /**
   * Writes the row of an order under a number no other order of the convention has, and answers
   * its identifier with the number. Its lines are added in the same transaction, from which on
   * it holds what they take.
   */
  async write(order: Omit<NewOrder, 'number'>) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const number = orderNumber()
      const [row] = await this.context
        .tx()
        .insert(orders)
        .values({ ...order, number, holds: true })
        .onConflictDoNothing({ target: [orders.tenantId, orders.number] })
        .returning({ id: orders.id })
      if (row) return { id: row.id, number }
    }
    throw new Error('No free order number was drawn in five tries')
  }

  /**
   * The lines of an order just written. `handedOutAt` marks every line handed over as it is
   * written: a sale at a desk.
   */
  async addLines(
    order: { tenantId: string; editionId: string; orderId: string },
    lines: readonly PricedLine[],
    handedOutAt: Date | null = null,
  ) {
    await this.context
      .tx()
      .insert(orderLines)
      .values(
        lines.map((line) => ({
          ...order,
          kind: line.kind,
          ticketTypeId: line.ticketTypeId ?? null,
          addOnId: line.addOnId ?? null,
          merchandiseItemId: line.merchandiseItemId ?? null,
          merchandiseVariantId: line.variantId ?? null,
          quantity: line.quantity,
          unitAmountMinor: line.unitAmountMinor,
          amountMinor: line.amountMinor,
          handedOutAt,
        })),
      )
  }

  /** What the ticket holder answered and accepted, written once with the order. */
  async addHolderData(
    order: { tenantId: string; editionId: string; orderId: string },
    data: {
      answers: readonly { fieldId: string; answer: string }[]
      consents: readonly { consentId: string; documentVersionId: string | null }[]
      acceptedAt: Date
    },
  ) {
    const tx = this.context.tx()
    await inOrder(
      data.answers.length > 0 &&
        tx.insert(orderCustomFieldAnswers).values(
          data.answers.map(({ fieldId, answer }) => ({
            ...order,
            customFieldId: fieldId,
            answer,
          })),
        ),
      data.consents.length > 0 &&
        tx
          .insert(orderConsents)
          .values(
            data.consents.map((consent) => ({ ...order, ...consent, acceptedAt: data.acceptedAt })),
          ),
    )
  }

  /** Attaches the order to an account; an order attached already stays as it is. */
  async attach(order: { tenantId: string; editionId: string; orderId: string }, accountId: string) {
    await this.context
      .tx()
      .insert(orderAccounts)
      .values({ ...order, accountId })
      .onConflictDoNothing()
  }

  /**
   * The account whose confirmed email is the order's: the owner of a visitor's order once it is
   * paid. An address nobody confirmed is nobody's.
   */
  async accountOf(email: string): Promise<string | undefined> {
    const [row] = await this.context
      .tx()
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(sql`lower(${accounts.email}) = ${email}`, isNotNull(accounts.emailConfirmedAt)))
    return row?.id
  }

  /**
   * The account's own order in the tenant, or undefined: another account's is not there. With
   * `lock` its row is locked first, before any limit, as every change of an order locks it.
   */
  async own(
    tenantId: string,
    accountId: string,
    orderId: string,
    lock = false,
  ): Promise<OwnOrder | undefined> {
    if (!isUuid(orderId)) return undefined
    const query = this.context
      .tx()
      .select({
        id: orders.id,
        editionId: orders.editionId,
        status: orders.status,
        email: orders.email,
        holderName: orders.holderName,
        test: orders.test,
      })
      .from(orders)
      .innerJoin(orderAccounts, eq(orderAccounts.orderId, orders.id))
      .where(
        and(
          eq(orders.tenantId, tenantId),
          eq(orders.id, orderId),
          eq(orderAccounts.tenantId, tenantId),
          eq(orderAccounts.accountId, accountId),
        ),
      )
    const [row] = await (lock ? query.for('update', { of: orders }) : query)
    return row
  }

  /**
   * What was bought on the QR code the order carries (docs/specs/0009-buyer-self-service.md,
   * B1 and B3): the ticket type of its ticket, its add-ons and its merchandise items, over the
   * paid orders on the code and the "Buy more" orders of theirs that still hold what they took.
   * Of the account's own order alone: of another account's nothing is read.
   */
  async boughtWith(tenantId: string, accountId: string, orderId: string): Promise<Bought> {
    const ofAccount = this.context
      .tx()
      .select({ id: orderAccounts.orderId })
      .from(orderAccounts)
      .where(and(eq(orderAccounts.tenantId, tenantId), eq(orderAccounts.accountId, accountId)))
    const bought = await this.boughtOn(tenantId, (column) =>
      and(theOrder(orderId)(column), inArray(column, ofAccount))!,
    )
    // Keyed as the database answers an identifier: in lowercase, whatever the request sent.
    return bought.get(orderId.toLowerCase()) ?? { ticketTypeId: null, addOnIds: [], itemIds: [] }
  }

  /**
   * What was bought on the QR code of each order named, as `boughtWith` tells it of one, by the
   * order's identifier. One statement, which waits for no answer: an order with no line is not
   * in it.
   */
  async boughtOn(tenantId: string, named: OrdersNamed): Promise<Map<string, Bought>> {
    const tx = this.context.tx()
    const first = alias(orders, 'first')
    const own = alias(orderQrCodeOrders, 'own')
    const other = alias(orderQrCodeOrders, 'other')
    const onCode = alias(orders, 'on_code')
    // Each order named with itself and with the paid orders on the QR code it carries. The
    // columns of the two lists have names no table here has: they are written without their
    // list's name.
    const paid = tx.$with('paid').as(
      tx
        .select({
          of: sql<string>`${first.id}`.as('of_order'),
          id: sql<string>`${first.id}`.as('paid_order'),
        })
        .from(first)
        .where(and(eq(first.tenantId, tenantId), named(first.id)))
        .union(
          tx
            .select({
              of: sql<string>`${own.orderId}`.as('of_order'),
              id: sql<string>`${other.orderId}`.as('paid_order'),
            })
            .from(own)
            .innerJoin(
              other,
              and(eq(other.tenantId, own.tenantId), eq(other.qrCodeId, own.qrCodeId)),
            )
            .innerJoin(onCode, and(eq(onCode.tenantId, own.tenantId), eq(onCode.id, other.orderId)))
            .where(and(eq(own.tenantId, tenantId), named(own.orderId), eq(onCode.status, 'paid'))),
        ),
    )
    // And with the "Buy more" orders of those that still hold what they took.
    const pending = alias(orders, 'pending')
    const related = tx.$with('related').as(
      tx
        .select({ of: paid.of, id: sql<string>`${paid.id}`.as('related_order') })
        .from(paid)
        .union(
          tx
            .select({ of: paid.of, id: sql<string>`${pending.id}`.as('related_order') })
            .from(pending)
            .innerJoin(paid, eq(pending.extendsOrderId, paid.id))
            .where(
              and(
                eq(pending.tenantId, tenantId),
                eq(pending.holds, true),
                inArray(pending.status, ['awaiting-payment', 'needs-review']),
              ),
            ),
        ),
    )
    const lines = await tx
      .with(paid, related)
      .select({
        of: related.of,
        kind: orderLines.kind,
        ticketTypeId: orderLines.ticketTypeId,
        addOnId: orderLines.addOnId,
        itemId: orderLines.merchandiseItemId,
      })
      .from(orderLines)
      .innerJoin(related, eq(orderLines.orderId, related.id))
      .where(eq(orderLines.tenantId, tenantId))
    const ids = (values: (string | null)[]) => [...new Set(values.flatMap((id) => id ?? []))].sort()
    const bought = new Map<string, Bought>()
    for (const of of new Set(lines.map((line) => line.of))) {
      const on = lines.filter((line) => line.of === of)
      bought.set(of, {
        ticketTypeId: on.find((line) => line.kind === 'ticket')?.ticketTypeId ?? null,
        addOnIds: ids(on.map((line) => line.addOnId)),
        itemIds: ids(on.map((line) => line.itemId)),
      })
    }
    return bought
  }

  /**
   * Locks the row of the order a "Buy more" order adds to; any other order locks nothing. It
   * comes right after the lock of the order's own row and before any limit, as placing a "Buy
   * more" order takes them: what then makes the order paid joins the QR code under that lock,
   * and never waits for it while it holds a limit.
   */
  async lockExtended(order: { tenantId: string; orderId: string }) {
    await this.lockExtendedOf(order.tenantId, theOrder(order.orderId))
  }

  /** `lockExtended` of the order named by a condition: it waits for no read of an identifier. */
  async lockExtendedOf(tenantId: string, named: OrdersNamed) {
    const first = alias(orders, 'first')
    await this.context
      .tx()
      .select({ id: first.id })
      .from(orders)
      .innerJoin(first, eq(first.id, orders.extendsOrderId))
      .where(and(eq(orders.tenantId, tenantId), named(orders.id)))
      .for('update', { of: first })
  }

  /**
   * The QR code a "Buy more" order joins once it is paid: the one the order it extends carries,
   * while that order is paid, is under the same email and its code was not replaced. Undefined
   * for any other order, which gets a code of its own: an order whose email an org changed has
   * passed to another person, and what its old address bought stays apart from it. The row of
   * the order extended is locked, so a change of its email at the same moment waits and then
   * leaves this order on the code it joined, or finds it already there.
   */
  async codeToJoin(order: { tenantId: string; orderId: string }): Promise<string | undefined> {
    const first = alias(orders, 'first')
    const [row] = await this.context
      .tx()
      .select({ qrCodeId: orderQrCodeOrders.qrCodeId })
      .from(orders)
      .innerJoin(first, eq(first.id, orders.extendsOrderId))
      .innerJoin(orderQrCodeOrders, eq(orderQrCodeOrders.orderId, first.id))
      .innerJoin(orderQrCodes, eq(orderQrCodes.id, orderQrCodeOrders.qrCodeId))
      .where(
        and(
          eq(orders.tenantId, order.tenantId),
          eq(orders.id, order.orderId),
          eq(first.status, 'paid'),
          eq(first.email, orders.email),
          isNull(orderQrCodes.replacedAt),
        ),
      )
      .for('update', { of: first })
    return row?.qrCodeId
  }

  /** The order carries a QR code another order has: what was bought later joins the first. */
  async joinQrCode(
    order: { tenantId: string; editionId: string; orderId: string },
    qrCodeId: string,
  ) {
    await this.context
      .tx()
      .insert(orderQrCodeOrders)
      .values({ ...order, qrCodeId })
  }

  /** A QR code of the edition, sealed, for the order to carry. */
  async addQrCode(
    order: { tenantId: string; editionId: string; orderId: string },
    code: { id: string; codeHash: string; code: string },
  ) {
    const tx = this.context.tx()
    const { orderId, ...at } = order
    // Sent together: the server writes the code before the row that points at it.
    await inOrder(
      tx.insert(orderQrCodes).values({ ...at, ...code }),
      tx.insert(orderQrCodeOrders).values({ ...at, orderId, qrCodeId: code.id }),
    )
  }

  /**
   * Queues an email of the order: the outbox sends it once the transaction is committed. An
   * email of a payment names the payment it tells of, which it is written from.
   */
  async queueEmail(
    order: { tenantId: string; editionId: string; orderId: string },
    kind: OrderEmailKind,
    recipient: string,
    paymentAttemptId?: string,
  ) {
    await this.context
      .tx()
      .insert(orderEmails)
      .values({ ...order, kind, recipient, paymentAttemptId })
  }
}
