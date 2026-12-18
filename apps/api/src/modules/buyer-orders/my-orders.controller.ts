import { Controller } from '@nestjs/common'
import { contract, type MyOrder } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { inOrder } from '../../common/database/in-order'
import { InTenant } from '../../common/decorators/require-tenant.decorator'
import { withinHold } from '../checkout/hold'
import { OrderSellers } from '../checkout/order-sellers.service'
import { OrdersRepository } from '../checkout/orders.repository'
import { MyOrdersRepository } from './my-orders.repository'
import { OrderLinks } from './order-links.service'

/**
 * The orders of a signed-in account in a convention (docs/specs/0009-buyer-self-service.md,
 * U1), with no place in the convention's team, as a like needs none. The handler's own filters
 * are the route's guard: an order is the account's own, or it is not there. An order the account
 * still holds shows its QR code, what was handed out of it and where to pick up what is not
 * (docs/specs/0025-account-orders-across-conventions.md, Q1-Q8); its confirmation is sent again
 * at its org's asking alone (A12).
 */
@Controller()
export class MyOrdersController {
  constructor(
    private readonly mine: MyOrdersRepository,
    private readonly orders: OrdersRepository,
    private readonly links: OrderLinks,
    private readonly context: TenantContextService,
    private readonly sellers: OrderSellers,
  ) {}

  @Implement(contract.myOrders.list)
  @InTenant()
  list() {
    return implement(contract.myOrders.list).handler(async () => {
      const tenantId = this.context.tenant().id
      const account = this.context.account()
      const email = account.email.trim().toLowerCase()
      // The orders and everything shown of each are sent together, the rest by the account
      // alone: nothing waits for the list, however long it is. Each statement runs in a
      // snapshot of its own, so the list goes out first: what is shown of an order is decided by
      // it, and every read behind it sees at least what it saw. A payment that lands meanwhile
      // is shown on the next read, with its QR code.
      const named = this.mine.ofAccount(tenantId, account.id)
      const [listed, [linesOf, qrCodes, pickup], boughtOn, sellerOf] = await inOrder(
        this.mine.list(tenantId, account.id),
        // The QR codes of the orders the account still holds by their own read: the code of an
        // order an org moved to another address after the list was read is the new holder's.
        this.links.shown(tenantId, named, this.mine.heldBy(tenantId, account.id, email)),
        this.orders.boughtOn(tenantId, named),
        // No seller sold a test order (docs/specs/0029-seller-details-on-the-shops-pages.md, R6).
        this.sellers.ofOrders(tenantId, named),
      )
      const at = new Date()
      const nothing = { ticketTypeId: null, addOnIds: [], itemIds: [] }
      return listed.map((order): MyOrder => {
        // The QR code and "Buy more" are for a paid order alone, and for none an org moved to
        // another address: that order passed to another person, with its QR code and what is
        // handed out of it from then on.
        const held = order.status === 'paid' && order.email === email
        const lines = linesOf.get(order.id) ?? []
        // Nothing is handed out of a test order, so none of its items waits to be picked up.
        const waiting =
          held &&
          !order.test &&
          lines.some((line) => line.kind === 'merchandise' && line.handedOutAt === null)
        return {
          id: order.id,
          number: order.number,
          status: order.status,
          test: order.test,
          placedAt: order.placedAt.toISOString(),
          holdEndsAt: order.holdEndsAt?.toISOString() ?? null,
          // What "Pay now" would answer, so the list offers it only while an attempt starts.
          payable: withinHold(order, at),
          holderName: order.holderName,
          edition: { id: order.editionId, slug: order.editionSlug, name: order.editionName },
          lines: held ? lines : lines.map((line) => ({ ...line, handedOutAt: null })),
          totalMinor: order.totalMinor,
          currency: order.currency,
          // A test has no "Buy more" (docs/specs/0023-test-a-shop-with-a-test-account.md, O1).
          bought: held && !order.test ? (boughtOn.get(order.id) ?? nothing) : null,
          qrCode: held ? this.links.unsealed(tenantId, qrCodes.get(order.id)) : null,
          pickupInformation: waiting ? (pickup.get(order.editionId) ?? null) : null,
          seller: sellerOf(order),
        }
      })
    })
  }
}
