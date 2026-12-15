import { type EditionDocument, type ShownSeller } from '@opos/contract'
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { type DocumentsRepository } from '../shop/documents.repository'
import { type OfferRepository } from './offer.repository'
import { OrderSellers } from './order-sellers.service'

// docs/specs/0029-seller-details-on-the-shops-pages.md, R6-R8 and R11: what an order's pages name
// of its seller. The answers on the stack are in apps/api/test/order-seller.test.ts.

const seller: ShownSeller = {
  name: 'Seller Ltd',
  address: '1 Main St',
  registrationNumber: 'KRS 0000000000',
  contactEmail: 'shop@seller.test',
}

const document = (kind: EditionDocument['kind'], versions: string[], hidden = false) => ({
  kind,
  title: `A ${kind}`,
  hidden,
  versions: versions.map((id) => ({ id })),
})

/** Repositories that answer `found` as the convention's seller, and record what was read. */
function sellers(found: ShownSeller | undefined) {
  const reads: string[] = []
  const offers = {
    seller: (tenantId: string) => {
      reads.push(`seller ${tenantId}`)
      return Promise.resolve(found)
    },
  } as unknown as OfferRepository
  const documents = {
    ofOrders: (tenantId: string) => {
      reads.push(`documents of the orders ${tenantId}`)
      return Promise.resolve([
        { ...document('shop-terms', ['t2', 't1']), editionId: 'edition-1' },
        { ...document('privacy-policy', ['p0'], true), editionId: 'edition-1' },
        { ...document('edition-rules', ['r1']), editionId: 'edition-1' },
        { ...document('privacy-policy', ['p9']), editionId: 'edition-2' },
      ])
    },
  } as unknown as DocumentsRepository
  return { orderSellers: new OrderSellers(offers, documents), reads }
}

const order = { tenantId: 'tenant-a', editionId: 'edition-1', test: false }

describe('the sellers of the orders an account or a link names', () => {
  const named = () => sql`true`

  it('answers each order its seller with the shop terms and privacy policy its edition shows', async () => {
    const { orderSellers, reads } = sellers(seller)

    const sellerOf = await orderSellers.ofOrders('tenant-a', named)

    expect(reads).toEqual(['seller tenant-a', 'documents of the orders tenant-a'])
    expect(sellerOf(order)).toEqual({
      ...seller,
      documents: [{ kind: 'shop-terms', title: 'A shop-terms', versionId: 't2' }],
    })
    expect(sellerOf({ ...order, editionId: 'edition-2' })).toEqual({
      ...seller,
      documents: [{ kind: 'privacy-policy', title: 'A privacy-policy', versionId: 'p9' }],
    })
    expect(sellerOf({ ...order, editionId: 'edition-3' })).toEqual({ ...seller, documents: [] })
  })

  it('sends both reads before either answers', async () => {
    let answer = () => {}
    const answered = new Promise<void>((done) => (answer = done))
    const reads: string[] = []
    const offers = {
      seller: async () => {
        reads.push('seller')
        await answered
        return seller
      },
    } as unknown as OfferRepository
    const documents = {
      ofOrders: async () => {
        reads.push('documents')
        await answered
        return []
      },
    } as unknown as DocumentsRepository

    const sellerOf = new OrderSellers(offers, documents).ofOrders('tenant-a', named)

    expect(reads).toEqual(['seller', 'documents'])
    answer()
    expect((await sellerOf)(order)).toEqual({ ...seller, documents: [] })
  })

  it('answers none for a test order', async () => {
    const { orderSellers } = sellers(seller)

    expect((await orderSellers.ofOrders('tenant-a', named))({ ...order, test: true })).toBeNull()
  })

  it("answers none while the seller's details are incomplete", async () => {
    const { orderSellers } = sellers(undefined)

    expect((await orderSellers.ofOrders('tenant-a', named))(order)).toBeNull()
  })
})
