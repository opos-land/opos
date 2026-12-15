import { type EditionDocument, type ShownSeller } from '@opos/contract'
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
    list: (editionId: string) => {
      reads.push(`documents ${editionId}`)
      return Promise.resolve([
        document('shop-terms', ['t2', 't1']),
        document('privacy-policy', ['p1']),
        document('privacy-policy', ['p0'], true),
        document('edition-rules', ['r1']),
      ])
    },
  } as unknown as DocumentsRepository
  return { orderSellers: new OrderSellers(offers, documents), reads }
}

const order = { tenantId: 'tenant-a', editionId: 'edition-1', test: false }

describe("the seller of an order's pages", () => {
  it("is the convention's, with the newest shop terms and privacy policy shown", async () => {
    const { orderSellers, reads } = sellers(seller)

    expect(await orderSellers.of(order)).toEqual({
      ...seller,
      documents: [
        { kind: 'shop-terms', title: 'A shop-terms', versionId: 't2' },
        { kind: 'privacy-policy', title: 'A privacy-policy', versionId: 'p1' },
      ],
    })
    expect(reads).toEqual(['seller tenant-a', 'documents edition-1'])
  })

  it('is none for a test order, which reads nothing', async () => {
    const { orderSellers, reads } = sellers(seller)

    expect(await orderSellers.of({ ...order, test: true })).toBeNull()
    expect(reads).toEqual([])
  })

  it("is none while the seller's details are incomplete, and reads no document", async () => {
    const { orderSellers, reads } = sellers(undefined)

    expect(await orderSellers.of(order)).toBeNull()
    expect(reads).toEqual(['seller tenant-a'])
  })
})
