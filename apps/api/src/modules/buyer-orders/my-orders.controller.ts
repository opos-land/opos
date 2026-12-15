import { Controller } from '@nestjs/common'
import { contract, type MyOrder } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { InTenant } from '../../common/decorators/require-tenant.decorator'
import { withinHold } from '../checkout/hold'
import { OrderSellers } from '../checkout/order-sellers.service'
import { OrdersRepository } from '../checkout/orders.repository'
import { MyOrdersRepository } from './my-orders.repository'
import { OrderLinksRepository } from './order-links.repository'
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
    private readonly read: OrderLinksRepository,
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
      const listed = await this.mine.list(tenantId, account.id)
      const at = new Date()
      const shown: MyOrder[] = []
      const pickup = new Map<string, Promise<string | null>>()
      const pickupOf = (editionId: string) => {
        if (!pickup.has(editionId)) {
          pickup.set(editionId, this.read.pickupInformation(tenantId, editionId))
        }
        return pickup.get(editionId)!
      }
      // The seller and the documents beside it are the same for every order of an edition.
      const sellers = new Map<string, ReturnType<OrderSellers['of']>>()
      const sellerOf = (editionId: string) => {
        if (!sellers.has(editionId)) {
          sellers.set(editionId, this.sellers.of({ tenantId, editionId, test: false }))
        }
        return sellers.get(editionId)!
      }
      for (const order of listed) {
        // The QR code and "Buy more" are for a paid order alone, and for none an org moved to
        // another address: that order passed to another person, with its QR code and what is
        // handed out of it from then on.
        const held = order.status === 'paid' && order.email === email
        const lines = await this.read.lines(tenantId, order.id)
        // Nothing is handed out of a test order, so none of its items waits to be picked up.
        const waiting =
          held &&
          !order.test &&
          lines.some((line) => line.kind === 'merchandise' && line.handedOutAt === null)
        shown.push({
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
          bought: held && !order.test ? await this.orders.boughtWith(tenantId, order.id) : null,
          qrCode: held ? await this.links.qrCode(tenantId, order.id) : null,
          pickupInformation: waiting ? await pickupOf(order.editionId) : null,
          // No seller sold a test order (docs/specs/0029-seller-details-on-the-shops-pages.md, R6).
          seller: order.test ? null : await sellerOf(order.editionId),
        })
      }
      return shown
    })
  }
}
