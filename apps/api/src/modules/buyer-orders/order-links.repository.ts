import { Injectable } from '@nestjs/common'
import { type LinkedOrder } from '@opos/contract'
import {
  addOns,
  discountCodes,
  editions,
  editionShops,
  merchandiseItems,
  merchandiseOptionAxes,
  merchandiseOptionValues,
  merchandiseVariantValues,
  orderEmails,
  orderLines,
  orderLinks,
  orderQrCodeOrders,
  orderQrCodes,
  orders,
  tenants,
  ticketTypes,
} from '@opos/db'
import { and, asc, eq, gt, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { inOrder } from '../../common/database/in-order'
import { type OrdersNamed } from '../checkout/orders.repository'

/** An order as its link reads it: what its page shows, and what a fresh link is sent to. */
export interface OrderOfLink extends Omit<
  LinkedOrder,
  'qrCode' | 'pickupInformation' | 'lines' | 'seller'
> {
  id: string
  tenantId: string
  editionId: string
  email: string | null
}

/** A link that was not ended, with the order it opens and when it expires. */
export interface OpenedLink {
  expiresAt: Date
  order: OrderOfLink
}

/** The QR code an order carries, sealed, with the identifier it is sealed for. */
export interface SealedQrCode {
  id: string
  code: string
}

/**
 * What an order link opens (docs/specs/0009-buyer-self-service.md, K1-K5), and what the list
 * of an account's orders shows of each. The routes of a link have no tenant in their address:
 * the tenant comes from the link, and every query here filters on it, as RLS does beside. What
 * is read of orders is read of the orders named, so that it waits for no other read's answer.
 */
@Injectable()
export class OrderLinksRepository {
  constructor(private readonly context: TenantContextService) {}

  /**
   * The order of the tenant's link with this hash of a token, unless a changed email ended the
   * link. A read of it decides that in its own snapshot: once an org moved the order to another
   * address, which ends its links, nothing of it is read by the link, whatever a read of the link
   * before the move found.
   */
  ofLink(tenantId: string, tokenHash: string): OrdersNamed {
    return (orderId) =>
      inArray(
        orderId,
        this.context
          .tx()
          .select({ id: orderLinks.orderId })
          .from(orderLinks)
          .where(
            and(
              eq(orderLinks.tenantId, tenantId),
              eq(orderLinks.tokenHash, tokenHash),
              isNull(orderLinks.endedAt),
            ),
          ),
      )
  }

  /**
   * The link of the tenant by the hash of its token, unless a changed email ended it, with its
   * order, the order's edition and its convention, while the edition is published: a link of an
   * edition taken back opens nothing, as its shop does. A test order's opens whether it is or
   * not, as its shop's test does (docs/specs/0023-test-a-shop-with-a-test-account.md, O3). With
   * `lock` the order's row is locked until the transaction ends.
   */
  async opened(tenantId: string, tokenHash: string, lock = false): Promise<OpenedLink | undefined> {
    const query = this.context
      .tx()
      .select({
        expiresAt: orderLinks.expiresAt,
        id: orders.id,
        tenantId: orders.tenantId,
        editionId: orders.editionId,
        email: orders.email,
        number: orders.number,
        status: orders.status,
        test: orders.test,
        placedAt: orders.placedAt,
        totalMinor: orders.totalMinor,
        currency: orders.currency,
        editionSlug: editions.slug,
        editionName: editions.name,
        editionStartsAt: editions.startsAt,
        editionEndsAt: editions.endsAt,
        conventionSlug: tenants.slug,
        conventionName: tenants.name,
        conventionTimezone: tenants.timezone,
      })
      .from(orderLinks)
      .innerJoin(orders, eq(orders.id, orderLinks.orderId))
      .innerJoin(editions, eq(editions.id, orders.editionId))
      .innerJoin(tenants, eq(tenants.id, orders.tenantId))
      .where(
        and(
          eq(orderLinks.tenantId, tenantId),
          eq(orderLinks.tokenHash, tokenHash),
          isNull(orderLinks.endedAt),
          eq(orders.tenantId, tenantId),
          or(eq(editions.isPublished, true), eq(orders.test, true)),
        ),
      )
    // Locked for a renewal: of several asked for at the same moment, one finds no fresh link
    // queued and queues it, and the others then find it.
    const [row] = await (lock ? query.for('update', { of: orders }) : query)
    if (!row) return undefined
    return {
      expiresAt: row.expiresAt,
      order: {
        id: row.id,
        tenantId: row.tenantId,
        editionId: row.editionId,
        email: row.email,
        number: row.number,
        status: row.status,
        test: row.test,
        placedAt: row.placedAt.toISOString(),
        totalMinor: row.totalMinor,
        currency: row.currency,
        convention: {
          slug: row.conventionSlug,
          name: row.conventionName,
          timezone: row.conventionTimezone,
        },
        edition: {
          slug: row.editionSlug,
          name: row.editionName,
          startsAt: row.editionStartsAt.toISOString(),
          endsAt: row.editionEndsAt.toISOString(),
        },
      },
    }
  }

  /**
   * The lines of each order named, by the order's identifier, under the names of what they
   * sell, the ticket first, with when each was handed out.
   */
  async linesOf(tenantId: string, named: OrdersNamed): Promise<Map<string, LinkedOrder['lines']>> {
    const tx = this.context.tx()
    const ofOrders = and(eq(orderLines.tenantId, tenantId), named(orderLines.orderId))
    const [rows, labels] = await inOrder(
      tx
        .select({
          orderId: orderLines.orderId,
          kind: orderLines.kind,
          quantity: orderLines.quantity,
          amountMinor: orderLines.amountMinor,
          handedOutAt: orderLines.handedOutAt,
          variantId: orderLines.merchandiseVariantId,
          ticketType: ticketTypes.name,
          addOn: addOns.name,
          item: merchandiseItems.name,
          discount: discountCodes.code,
        })
        .from(orderLines)
        .innerJoin(orders, eq(orders.id, orderLines.orderId))
        .leftJoin(ticketTypes, eq(ticketTypes.id, orderLines.ticketTypeId))
        .leftJoin(addOns, eq(addOns.id, orderLines.addOnId))
        .leftJoin(merchandiseItems, eq(merchandiseItems.id, orderLines.merchandiseItemId))
        .leftJoin(discountCodes, eq(discountCodes.id, orders.discountCodeId))
        .where(ofOrders)
        .orderBy(asc(orderLines.kind), asc(orderLines.createdAt), asc(orderLines.id)),
      // What each variant of those lines is, by its values in the order of their axes.
      tx
        .select({
          variantId: merchandiseVariantValues.variantId,
          label: merchandiseOptionValues.label,
        })
        .from(merchandiseVariantValues)
        .innerJoin(
          merchandiseOptionValues,
          eq(merchandiseOptionValues.id, merchandiseVariantValues.optionValueId),
        )
        .innerJoin(
          merchandiseOptionAxes,
          eq(merchandiseOptionAxes.id, merchandiseVariantValues.axisId),
        )
        .where(
          and(
            eq(merchandiseVariantValues.tenantId, tenantId),
            inArray(
              merchandiseVariantValues.variantId,
              tx.select({ id: orderLines.merchandiseVariantId }).from(orderLines).where(ofOrders),
            ),
          ),
        )
        .orderBy(asc(merchandiseOptionAxes.position)),
    )
    const lines = new Map<string, LinkedOrder['lines']>()
    for (const row of rows) {
      if (!lines.has(row.orderId)) lines.set(row.orderId, [])
      lines.get(row.orderId)!.push({
        kind: row.kind,
        // A discount's line is told by the code that took it off.
        name:
          row.kind === 'discount'
            ? (row.discount ?? '')
            : (row.ticketType ?? row.addOn ?? row.item ?? ''),
        variant: labels
          .filter((label) => label.variantId === row.variantId)
          .map(({ label }) => label),
        quantity: row.quantity,
        amountMinor: row.amountMinor,
        // When, never by whom: the scanner and the org stay with the convention.
        handedOutAt: row.handedOutAt?.toISOString() ?? null,
      })
    }
    return lines
  }

  /** The QR code each order named carries, by the order's identifier. */
  async qrCodesOf(tenantId: string, named: OrdersNamed): Promise<Map<string, SealedQrCode>> {
    const rows = await this.context
      .tx()
      .select({
        orderId: orderQrCodeOrders.orderId,
        id: orderQrCodes.id,
        code: orderQrCodes.code,
      })
      .from(orderQrCodeOrders)
      .innerJoin(orderQrCodes, eq(orderQrCodes.id, orderQrCodeOrders.qrCodeId))
      .where(
        and(
          eq(orderQrCodeOrders.tenantId, tenantId),
          named(orderQrCodeOrders.orderId),
          isNull(orderQrCodes.replacedAt),
        ),
      )
    return new Map(rows.map(({ orderId, ...sealed }) => [orderId, sealed]))
  }

  /**
   * Where and when the edition of each order named hands merchandise over, by the edition's
   * identifier; an edition that does not say is not in it.
   */
  async pickupOf(tenantId: string, named: OrdersNamed): Promise<Map<string, string>> {
    const tx = this.context.tx()
    const rows = await tx
      .select({
        editionId: editionShops.editionId,
        pickupInformation: editionShops.pickupInformation,
      })
      .from(editionShops)
      .where(
        and(
          eq(editionShops.tenantId, tenantId),
          isNotNull(editionShops.pickupInformation),
          inArray(
            editionShops.editionId,
            tx
              .select({ id: orders.editionId })
              .from(orders)
              .where(and(eq(orders.tenantId, tenantId), named(orders.id))),
          ),
        ),
      )
    return new Map(rows.map((row) => [row.editionId, row.pickupInformation!]))
  }

  /** Whether a fresh link was queued for the order since `since`, sent or not. */
  async linkQueuedSince(tenantId: string, orderId: string, since: Date): Promise<boolean> {
    const [row] = await this.context
      .tx()
      .select({ id: orderEmails.id })
      .from(orderEmails)
      .where(
        and(
          eq(orderEmails.tenantId, tenantId),
          eq(orderEmails.orderId, orderId),
          eq(orderEmails.kind, 'order-link'),
          gt(orderEmails.queuedAt, since),
        ),
      )
      .limit(1)
    return row !== undefined
  }
}
