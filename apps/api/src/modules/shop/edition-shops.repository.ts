import { Injectable } from '@nestjs/common'
import { editions, editionShops, orderQrCodeOrders, orderQrCodes, orders } from '@opos/db'
import { and, count, eq, inArray, isNotNull, isNull } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'

export interface StoredEditionShop {
  testingSince: Date | null
  openedAt: Date | null
  teenFromAge: number | null
  adultFromAge: number | null
  seniorFromAge: number | null
  guardianConsentFormUrl: string | null
  merchPreorderDeadline: Date | null
  merchOnlyEnabled: boolean
  salesClosedMessage: string | null
  pickupInformation: string | null
  openingHours: string | null
  reminderDaysBefore: number | null
  reminderSentAt: Date | null
}

/** What an org sets of a shop: everything but whether it is open and when its reminder went out. */
export type EditionShopSettings = Partial<
  Omit<StoredEditionShop, 'openedAt' | 'testingSince' | 'reminderSentAt'>
>

const columns = {
  openedAt: editionShops.openedAt,
  testingSince: editionShops.testingSince,
  teenFromAge: editionShops.teenFromAge,
  adultFromAge: editionShops.adultFromAge,
  seniorFromAge: editionShops.seniorFromAge,
  guardianConsentFormUrl: editionShops.guardianConsentFormUrl,
  merchPreorderDeadline: editionShops.merchPreorderDeadline,
  merchOnlyEnabled: editionShops.merchOnlyEnabled,
  salesClosedMessage: editionShops.salesClosedMessage,
  pickupInformation: editionShops.pickupInformation,
  openingHours: editionShops.openingHours,
  reminderDaysBefore: editionShops.reminderDaysBefore,
  reminderSentAt: editionShops.reminderSentAt,
}

/** A shop nothing was set for: closed, with no setting of its own. */
const UNSET: StoredEditionShop = {
  openedAt: null,
  testingSince: null,
  teenFromAge: null,
  adultFromAge: null,
  seniorFromAge: null,
  guardianConsentFormUrl: null,
  merchPreorderDeadline: null,
  merchOnlyEnabled: false,
  salesClosedMessage: null,
  pickupInformation: null,
  openingHours: null,
  reminderDaysBefore: null,
  reminderSentAt: null,
}

/**
 * The shops of the editions of the tenant in context, one row an edition; RLS keeps every query
 * inside it. The edition is the one the route's path names, whose permission the request was
 * checked against.
 */
@Injectable()
export class EditionShopsRepository {
  constructor(private readonly context: TenantContextService) {}

  private tenantId() {
    return this.context.tenant().id
  }

  private own(editionId: string) {
    return and(eq(editionShops.tenantId, this.tenantId()), eq(editionShops.editionId, editionId))
  }

  /**
   * Whether a shop of the convention is open: while one is, the seller's details stay complete
   * and the provider account stays connected (docs/specs/0002-shop-setup.md, S5 and P6).
   */
  async anyOpen(): Promise<boolean> {
    const [open] = await this.context
      .tx()
      .select({ editionId: editionShops.editionId })
      .from(editionShops)
      .where(and(eq(editionShops.tenantId, this.tenantId()), isNotNull(editionShops.openedAt)))
      .limit(1)
    return open !== undefined
  }

  /**
   * Whether a shop of the convention is in test mode: its test account then stays connected and
   * ready (docs/specs/0023-test-a-shop-with-a-test-account.md, T5).
   */
  async anyTesting(): Promise<boolean> {
    const [testing] = await this.context
      .tx()
      .select({ editionId: editionShops.editionId })
      .from(editionShops)
      .where(and(eq(editionShops.tenantId, this.tenantId()), isNotNull(editionShops.testingSince)))
      .limit(1)
    return testing !== undefined
  }

  /** The shop of the edition; an edition nothing was set for has a closed one. */
  async find(editionId: string): Promise<StoredEditionShop> {
    const [row] = await this.context
      .tx()
      .select(columns)
      .from(editionShops)
      .where(this.own(editionId))
    return row ?? UNSET
  }

  /** When the edition of the tenant starts: what the day of its reminder is counted from. */
  async startsAt(editionId: string): Promise<Date | undefined> {
    const [row] = await this.context
      .tx()
      .select({ startsAt: editions.startsAt })
      .from(editions)
      .where(and(eq(editions.tenantId, this.tenantId()), eq(editions.id, editionId)))
    return row?.startsAt
  }

  /** Sets what the change names and leaves the rest; the first setting makes the edition's row. */
  async set(editionId: string, settings: EditionShopSettings) {
    if (Object.keys(settings).length === 0) return
    await this.context
      .tx()
      .insert(editionShops)
      .values({ tenantId: this.tenantId(), editionId, ...settings })
      .onConflictDoUpdate({ target: editionShops.editionId, set: settings })
  }

  /** Opens the shop; one already open keeps the moment it was opened. */
  async open(editionId: string) {
    const openedAt = new Date()
    await this.context
      .tx()
      .insert(editionShops)
      .values({ tenantId: this.tenantId(), editionId, openedAt })
      .onConflictDoUpdate({
        target: editionShops.editionId,
        set: { openedAt },
        setWhere: isNull(editionShops.openedAt),
      })
  }

  /** Closes the shop; a closed one, and one nothing was set for, stays as it is. */
  async close(editionId: string) {
    await this.context
      .tx()
      .update(editionShops)
      .set({ openedAt: null })
      .where(and(this.own(editionId), isNotNull(editionShops.openedAt)))
  }

  /**
   * Puts a shop that is not open in test mode; one already testing keeps the moment it started
   * (docs/specs/0023-test-a-shop-with-a-test-account.md, S1).
   */
  async startTesting(editionId: string) {
    const testingSince = new Date()
    await this.context
      .tx()
      .insert(editionShops)
      .values({ tenantId: this.tenantId(), editionId, testingSince })
      .onConflictDoUpdate({
        target: editionShops.editionId,
        set: { testingSince },
        setWhere: and(isNull(editionShops.testingSince), isNull(editionShops.openedAt)),
      })
  }

  /**
   * Ends the test mode of the shop and deletes its test orders with what they hold (S2, and
   * docs/adr/0138-delete-a-shops-test-orders-when-its-testing-ends.md). The test orders are
   * locked first, so that a payment confirmed meanwhile gives none of them a code after the codes
   * went. Their QR codes go next, while their orders still name them: the application role lets
   * go of a code only while it carries test orders alone, and of an order only while it is a test
   * order.
   */
  async endTesting(editionId: string) {
    const tx = this.context.tx()
    const testOrders = and(
      eq(orders.tenantId, this.tenantId()),
      eq(orders.editionId, editionId),
      eq(orders.test, true),
    )
    await tx
      .update(editionShops)
      .set({ testingSince: null })
      .where(and(this.own(editionId), isNotNull(editionShops.testingSince)))
    await tx.select({ id: orders.id }).from(orders).where(testOrders).for('update')
    await tx
      .delete(orderQrCodes)
      .where(
        and(
          eq(orderQrCodes.tenantId, this.tenantId()),
          eq(orderQrCodes.editionId, editionId),
          inArray(
            orderQrCodes.id,
            tx
              .select({ id: orderQrCodeOrders.qrCodeId })
              .from(orderQrCodeOrders)
              .innerJoin(orders, eq(orders.id, orderQrCodeOrders.orderId))
              .where(testOrders),
          ),
        ),
      )
    await tx.delete(orders).where(testOrders)
  }

  /** How many test orders the edition holds. */
  async testOrders(editionId: string): Promise<number> {
    const [row] = await this.context
      .tx()
      .select({ count: count() })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, this.tenantId()),
          eq(orders.editionId, editionId),
          eq(orders.test, true),
        ),
      )
    return row?.count ?? 0
  }
}
