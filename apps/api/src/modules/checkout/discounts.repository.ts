import { Injectable } from '@nestjs/common'
import { type DiscountTerms } from '@opos/contract'
import {
  discountCodeAddOns,
  discountCodeMerchandiseItems,
  discountCodes,
  discountCodeTicketTypes,
  orders,
} from '@opos/db'
import { and, count, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { inOrder } from '../../common/database/in-order'

/**
 * A discount code as checkout reads it: its terms, its limit, when it may be used, and how many
 * orders hold a use of it: one that expired or was canceled has let go.
 */
export interface StoredDiscount extends DiscountTerms {
  id: string
  usageLimit: number | null
  uses: number
  validFrom: Date
  validUntil: Date
  endedAt: Date | null
}

/**
 * The discount codes of the tenant of the open transaction, as checkout uses them
 * (docs/specs/0008-discount-codes.md). RLS keeps every query inside the tenant, and a code is
 * looked up inside the edition the shop's address names: another edition's code is unknown.
 */
@Injectable()
export class DiscountsRepository {
  constructor(private readonly context: TenantContextService) {}

  /** The code of the edition a buyer entered, by its text in lower case. */
  private entered(editionId: string, code: string) {
    return and(eq(discountCodes.editionId, editionId), eq(discountCodes.code, code))
  }

  /**
   * The code of the edition by its text, in lower case, with what it applies to and how many
   * orders hold a use of it. Every part is read by the edition and the text, so none waits for
   * the code's row and they cost one round trip together.
   */
  async find(editionId: string, code: string): Promise<StoredDiscount | undefined> {
    const tx = this.context.tx()
    const entered = this.entered(editionId, code)
    const ids = tx.select({ id: discountCodes.id }).from(discountCodes).where(entered)
    const [[row], types, addOns, items, [held]] = await inOrder(
      tx.select().from(discountCodes).where(entered),
      tx
        .select({ id: discountCodeTicketTypes.ticketTypeId })
        .from(discountCodeTicketTypes)
        .where(inArray(discountCodeTicketTypes.discountCodeId, ids)),
      tx
        .select({ id: discountCodeAddOns.addOnId })
        .from(discountCodeAddOns)
        .where(inArray(discountCodeAddOns.discountCodeId, ids)),
      tx
        .select({ id: discountCodeMerchandiseItems.merchandiseItemId })
        .from(discountCodeMerchandiseItems)
        .where(inArray(discountCodeMerchandiseItems.discountCodeId, ids)),
      tx
        .select({ uses: count() })
        .from(orders)
        .where(and(inArray(orders.discountCodeId, ids), eq(orders.holds, true))),
    )
    if (!row) return undefined
    return {
      id: row.id,
      code: row.code,
      kind: row.kind,
      percent: row.percent,
      amountMinor: row.amountMinor,
      usageLimit: row.usageLimit,
      uses: held!.uses,
      validFrom: row.validFrom,
      validUntil: row.validUntil,
      endedAt: row.endedAt,
      ticketTypeIds: types.map((type) => type.id),
      addOnIds: addOns.map((addOn) => addOn.id),
      itemIds: items.map((item) => item.id),
    }
  }

  /**
   * Locks the row of the code a buyer entered and answers which it is, or undefined where the
   * edition has no such code. It is the last lock an order takes, after the rows of its stock and
   * capacity: what is read behind it counts the code's uses alone
   * (docs/ARCHITECTURE.md, invariant 9).
   */
  async lockEntered(editionId: string, code: string): Promise<{ id: string } | undefined> {
    const [row] = await this.context
      .tx()
      .select({ id: discountCodes.id })
      .from(discountCodes)
      .where(this.entered(editionId, code))
      .for('update')
    return row
  }

  /**
   * Locks the code's row of the edition and answers its limit, or undefined where it is not
   * there. It is the last lock an order takes, after the rows of its stock and capacity: whatever
   * then counts the code's uses counts alone (docs/ARCHITECTURE.md, invariant 9).
   */
  async lock(editionId: string, id: string): Promise<{ usageLimit: number | null } | undefined> {
    const [row] = await this.context
      .tx()
      .select({ usageLimit: discountCodes.usageLimit })
      .from(discountCodes)
      .where(and(eq(discountCodes.editionId, editionId), eq(discountCodes.id, id)))
      .for('update')
    return row
  }

  /**
   * Whether a code of the edition could still lower an order at `at`: not ended, inside its
   * window, and with a use left beside the orders that hold one. Which code it is, is not said.
   */
  async anyUsable(editionId: string, at: Date): Promise<boolean> {
    const uses = this.context
      .tx()
      .select({ uses: count() })
      .from(orders)
      .where(and(eq(orders.discountCodeId, discountCodes.id), eq(orders.holds, true)))
    const [row] = await this.context
      .tx()
      .select({ id: discountCodes.id })
      .from(discountCodes)
      .where(
        and(
          eq(discountCodes.editionId, editionId),
          isNull(discountCodes.endedAt),
          lte(discountCodes.validFrom, at),
          gt(discountCodes.validUntil, at),
          or(isNull(discountCodes.usageLimit), sql`${discountCodes.usageLimit} > (${uses})`),
        ),
      )
      .limit(1)
    return row !== undefined
  }

  /** How many orders hold a use of the code: one that expired or was canceled has let go. */
  async uses(id: string): Promise<number> {
    const [row] = await this.context
      .tx()
      .select({ uses: count() })
      .from(orders)
      .where(and(eq(orders.discountCodeId, id), eq(orders.holds, true)))
    return row!.uses
  }
}
