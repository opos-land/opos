import { type NestExpressApplication } from '@nestjs/platform-express'
import {
  type MyOrder,
  type OpenedOrderLink,
  type OrderResult,
  type OrderSeller,
  type PlacedOrder,
} from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { STAND_IN_TOKEN } from '../src/modules/checkout/bot-check'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { type OrderDesk, orderDesk } from './order-desk'
import {
  addDocument,
  addDocumentVersion,
  addOrderLinkWithToken,
  closeShop,
  closeTenantDb,
  deleteCreatedTenants,
  member,
  type Member,
  setColumn,
  setSellerColumn,
} from './tenants'

// The seller an order's pages name (docs/specs/0029-seller-details-on-the-shops-pages.md, R6-R8
// and R11): the result page, the page an order link opens and an account's own page of an order
// name the seller of the order's convention, with the edition's shop terms and privacy policy.

let app: NestExpressApplication

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

/** Each opening of a link comes from an address of its own: the route counts by address. */
let address = 0
const from = () => `203.0.113.${(address += 1) % 250}`

/** The account's order of the desk's ticket type, placed and paid at the fake provider. */
async function bought(d: OrderDesk, who: Member) {
  const res = await request(app.getHttpServer())
    .post(`/editions/${d.edition}/shop/orders`)
    .use(session(who.token))
    .set('X-Tenant-Slug', d.t.slug)
    .send({
      cart: { ticket: { ticketTypeId: d.standard } },
      holderName: 'Ada Lovelace',
      ageBand: 'adult',
      providerConsentAccepted: true,
      expectedTotalMinor: 10000,
      botCheckToken: STAND_IN_TOKEN,
    })
    .expect(201)
  const order = res.body as PlacedOrder
  await d.pay(order)
  return order
}

/**
 * What each of the three answers says of the order's seller: the result page's, an opened order
 * link's and the account's own list's.
 */
async function sellersOf(d: OrderDesk, who: Member, order: PlacedOrder) {
  const result = await request(app.getHttpServer())
    .get(`/public/tenants/${d.t.slug}/orders/${order.orderId}/result`)
    .set('x-result-token', order.resultToken)
    .expect(200)
  const token = await addOrderLinkWithToken(d.t.id, d.edition, order.orderId)
  const opened = await request(app.getHttpServer())
    .post('/public/order-links/open')
    .set('X-Forwarded-For', from())
    .send({ token })
    .expect(200)
  const mine = await request(app.getHttpServer())
    .get('/orders/mine')
    .use(session(who.token))
    .set('X-Tenant-Slug', d.t.slug)
    .expect(200)
  const link = opened.body as OpenedOrderLink
  if (link.state !== 'valid') throw new Error('The link expired.')
  return [
    (result.body as OrderResult).seller,
    link.order.seller,
    (mine.body as MyOrder[]).find((listed) => listed.id === order.orderId)!.seller,
  ]
}

/** The seller every desk's convention has, with the desk's shop terms and privacy policy. */
const sellerOf = (d: OrderDesk): OrderSeller => ({
  name: 'Seller Ltd',
  address: '1 Main St',
  registrationNumber: '0000000000',
  contactEmail: 'shop@seller.test',
  documents: [
    { kind: 'shop-terms', title: 'shop-terms', versionId: d.documents.terms.versionIds[0]! },
    {
      kind: 'privacy-policy',
      title: 'privacy-policy',
      versionId: d.documents.privacy.versionIds[0]!,
    },
  ],
})

describe("the seller of an order's pages", () => {
  it('is the convention’s, with the edition’s shop terms and privacy policy as the shop shows them now', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await bought(d, buyer)
    // Other kinds of document, and a hidden one, are left out; a new version is linked at once.
    await addDocument(d.t.id, d.edition, 'edition-rules')
    await addDocument(d.t.id, d.edition, 'other')
    await addDocument(d.t.id, d.edition, 'privacy-policy', { hidden: true, title: 'Old policy' })
    const newest = await addDocumentVersion(d.t.id, d.edition, d.documents.terms.id)
    // The details are the seller's as they stand now, not as they stood when the order was placed.
    await setSellerColumn(d.t.id, 'seller_name', 'Seller Ltd, renamed')
    const seller = sellerOf(d)
    seller.name = 'Seller Ltd, renamed'
    seller.documents[0]!.versionId = newest

    expect(await sellersOf(d, buyer, order)).toEqual([seller, seller, seller])
  })

  it('is still named once the shop has closed', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await bought(d, buyer)
    await closeShop(d.edition)

    expect(await sellersOf(d, buyer, order)).toEqual([sellerOf(d), sellerOf(d), sellerOf(d)])
  })

  it('is none for a test order', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await bought(d, buyer)
    await setColumn('orders', order.orderId, 'test', true)

    expect(await sellersOf(d, buyer, order)).toEqual([null, null, null])
  })

  it('is none while the seller’s details are incomplete', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await bought(d, buyer)
    await closeShop(d.edition)
    await setSellerColumn(d.t.id, 'seller_registration_number', null)

    expect(await sellersOf(d, buyer, order)).toEqual([null, null, null])
  })

  it('is the order’s own convention’s, never another’s', async () => {
    const [a, b] = [await orderDesk(app), await orderDesk(app)]
    await setSellerColumn(a.t.id, 'seller_name', 'Convention A Foundation')
    await setSellerColumn(b.t.id, 'seller_name', 'Convention B Association')
    const buyer = await member()
    const [ofA, ofB] = [await bought(a, buyer), await bought(b, buyer)]

    const named = [...(await sellersOf(a, buyer, ofA)), ...(await sellersOf(b, buyer, ofB))]
    expect(named.map((seller) => seller?.name)).toEqual([
      ...Array<string>(3).fill('Convention A Foundation'),
      ...Array<string>(3).fill('Convention B Association'),
    ])
    const versionsOf = (seller: OrderSeller | null) =>
      seller?.documents.map((document) => document.versionId)
    const [documentsOfA, documentsOfB] = [versionsOf(sellerOf(a)), versionsOf(sellerOf(b))]
    expect(named.map(versionsOf)).toEqual([
      ...[documentsOfA, documentsOfA, documentsOfA],
      ...[documentsOfB, documentsOfB, documentsOfB],
    ])

    // One convention's incomplete details hide its own seller, never fall back to another's.
    await setSellerColumn(b.t.id, 'seller_registration_number', null)
    expect((await sellersOf(a, buyer, ofA)).map((seller) => seller?.name)).toEqual(
      Array<string>(3).fill('Convention A Foundation'),
    )
    expect(await sellersOf(b, buyer, ofB)).toEqual([null, null, null])
  })
})
