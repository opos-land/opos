import { Injectable } from '@nestjs/common'
import { type OrderStatus } from '@opos/contract'
import { editions, orderAccounts, orders } from '@opos/db'
import { and, desc, eq, inArray, or } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { type OrdersNamed } from '../checkout/orders.repository'

/** An order of an account as the list of its orders reads it. */
export interface ListedOrder {
  id: string
  number: string
  status: OrderStatus
  test: boolean
  placedAt: Date
  holdEndsAt: Date | null
  holderName: string
  /** The order's email: an org may have moved the order to another address than the account's. */
  email: string | null
  totalMinor: number
  currency: string
  editionId: string
  editionSlug: string
  editionName: string
}

/**
 * The orders of a signed-in account in the tenant of the request
 * (docs/specs/0009-buyer-self-service.md, U1 and U4). The account has no place in the
 * convention's team, so the route has no permission to check: these queries are its guard, and
 * filter on the tenant and on the account themselves.
 */
@Injectable()
export class MyOrdersRepository {
  constructor(private readonly context: TenantContextService) {}

  /** The orders of the tenant the account is on, of an edition published or not. */
  ofAccount(tenantId: string, accountId: string): OrdersNamed {
    return (orderId) =>
      inArray(
        orderId,
        this.context
          .tx()
          .select({ id: orderAccounts.orderId })
          .from(orderAccounts)
          .where(and(eq(orderAccounts.tenantId, tenantId), eq(orderAccounts.accountId, accountId))),
      )
  }

  /**
   * The orders of the account it still holds: paid, and on its own address, `email` in lowercase.
   * A read of them decides that in its own snapshot, so an order an org moved to another address
   * before that read is none of them, whatever a read before the move found.
   */
  heldBy(tenantId: string, accountId: string, email: string): OrdersNamed {
    const ofAccount = this.ofAccount(tenantId, accountId)
    return (orderId) =>
      inArray(
        orderId,
        this.context
          .tx()
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.tenantId, tenantId),
              ofAccount(orders.id),
              eq(orders.status, 'paid'),
              eq(orders.email, email),
            ),
          ),
      )
  }

  /**
   * The account's orders in the published editions of the tenant, the newest first. The
   * statement is sent at the call, ahead of any its caller starts after it.
   */
  async list(tenantId: string, accountId: string): Promise<ListedOrder[]> {
    return await this.context
      .tx()
      .select({
        id: orders.id,
        number: orders.number,
        status: orders.status,
        test: orders.test,
        placedAt: orders.placedAt,
        holdEndsAt: orders.holdEndsAt,
        holderName: orders.holderName,
        email: orders.email,
        totalMinor: orders.totalMinor,
        currency: orders.currency,
        editionId: editions.id,
        editionSlug: editions.slug,
        editionName: editions.name,
      })
      .from(orders)
      .innerJoin(orderAccounts, eq(orderAccounts.orderId, orders.id))
      .innerJoin(editions, eq(editions.id, orders.editionId))
      .where(
        and(
          eq(orders.tenantId, tenantId),
          eq(orderAccounts.tenantId, tenantId),
          eq(orderAccounts.accountId, accountId),
          // A test order is its org's whether its edition is published or not
          // (docs/specs/0023-test-a-shop-with-a-test-account.md, O1).
          or(eq(editions.isPublished, true), eq(orders.test, true)),
        ),
      )
      .orderBy(desc(orders.placedAt), desc(orders.id))
  }
}
