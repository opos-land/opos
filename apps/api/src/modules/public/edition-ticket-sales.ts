import { Injectable } from '@nestjs/common'
import { type ListedTicketSales } from '@opos/contract'
import { editionShops, orderLines, orders } from '@opos/db'
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { TicketTypesRepository } from '../catalog/ticket-types.repository'
import { ticketSales } from './ticket-sales'

/**
 * Where the ticket sales of an edition stand, for the list of editions: read in the transaction
 * of the edition's tenant, from what the shop's offer is made of. A closed shop's ticket types are
 * not read: what it sells is not for anyone to read yet.
 */
@Injectable()
export class EditionTicketSales {
  constructor(
    private readonly context: TenantContextService,
    private readonly ticketTypes: TicketTypesRepository,
  ) {}

  async of(editionId: string, at = new Date()): Promise<ListedTicketSales> {
    const tx = this.context.tx()
    const [shop] = await tx
      .select({ openedAt: editionShops.openedAt })
      .from(editionShops)
      .where(eq(editionShops.editionId, editionId))
    if (!shop?.openedAt) return ticketSales(false, [], new Map(), at)
    // What orders hold of each ticket type, which tells one that ran out.
    const held = await tx
      .select({
        ticketTypeId: orderLines.ticketTypeId,
        held: sql<number>`sum(${orderLines.quantity})::int`,
      })
      .from(orderLines)
      .innerJoin(orders, eq(orders.id, orderLines.orderId))
      .where(
        and(
          eq(orders.editionId, editionId),
          eq(orders.holds, true),
          isNotNull(orderLines.ticketTypeId),
        ),
      )
      .groupBy(orderLines.ticketTypeId)
    return ticketSales(
      true,
      await this.ticketTypes.list(editionId),
      new Map(held.flatMap((row) => (row.ticketTypeId ? [[row.ticketTypeId, row.held]] : []))),
      at,
    )
  }
}
