import { Injectable } from '@nestjs/common'
import { type OrderSeller } from '@opos/contract'
import { DocumentsRepository } from '../shop/documents.repository'
import { sellerDocuments, shownDocuments } from './offer'
import { OfferRepository } from './offer.repository'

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

  /** Null for a test order, which no seller sold, and while the seller's details are incomplete. */
  async of(order: {
    tenantId: string
    editionId: string
    test: boolean
  }): Promise<OrderSeller | null> {
    if (order.test) return null
    const seller = await this.offers.seller(order.tenantId)
    if (!seller) return null
    const documents = shownDocuments(await this.documents.list(order.editionId))
    return { ...seller, documents: sellerDocuments(documents) }
  }
}
