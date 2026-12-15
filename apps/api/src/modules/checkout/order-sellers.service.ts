import { Injectable } from '@nestjs/common'
import { type OrderSeller } from '@opos/contract'
import { inOrder } from '../../common/database/in-order'
import { DocumentsRepository } from '../shop/documents.repository'
import { sellerDocuments, shownDocuments } from './offer'
import { OfferRepository } from './offer.repository'
import { type OrdersNamed } from './orders.repository'

/**
 * What an order's pages name of its seller (docs/specs/0029-seller-details-on-the-shops-pages.md,
 * R6-R8, R11): the seller's details of the order's convention as they stand now, with the shop
 * terms and the privacy policy of its edition as the shop shows them now, whether the shop is
 * still open or not. It reads inside the transaction of the order's tenant, which its caller
 * opened.
 */
@Injectable()
export class OrderSellers {
  constructor(
    private readonly offers: OfferRepository,
    private readonly documents: DocumentsRepository,
  ) {}

  /**
   * The seller of each order `named` names: null for a test order, which no seller sold, and
   * while the seller's details are incomplete. The seller and the documents of the orders'
   * editions are read together, by the orders alone, so the read waits for no read of them.
   */
  async ofOrders(tenantId: string, named: OrdersNamed) {
    const [seller, documents] = await inOrder(
      this.offers.seller(tenantId),
      this.documents.ofOrders(tenantId, named),
    )
    const byEdition = Map.groupBy(documents, (document) => document.editionId)
    return (order: { editionId: string; test: boolean }): OrderSeller | null =>
      order.test || !seller
        ? null
        : {
            ...seller,
            documents: sellerDocuments(shownDocuments(byEdition.get(order.editionId) ?? [])),
          }
  }
}
