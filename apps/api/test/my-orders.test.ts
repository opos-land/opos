import { createHash, randomUUID } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import {
  type MyOrder,
  type OrderEdition,
  type OpenedOrderLink,
  type PlacedOrder,
  type Quote,
  type ScanResult,
  type StartedAttempt,
} from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ROUTE_RATE_LIMITS } from '../src/common/rate-limit/route-rate-limit'
import { STAND_IN_TOKEN } from '../src/modules/checkout/bot-check'
import { type FakeProvider } from '../src/modules/payments/fake-provider'
import { PROVIDER_MODULES } from '../src/modules/payments/payment-providers'
import { loadEnv } from '../src/config/env'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { type OrderDesk, orderDesk } from './order-desk'
import { countingProxy } from './round-trips'
import {
  addAddOn,
  addDiscountCode,
  addEdition,
  addMerchandiseItem,
  addOrder,
  addOrderLinkWithToken,
  addScanner,
  attachOrder,
  closeTenantDb,
  deleteCreatedTenants,
  member,
  type Member,
  offerWith,
  openTransaction,
  restore,
  setCatalogSettings,
  setColumn,
  setPublished,
  sleep,
  storedRows,
  suspend,
  tenantWithHead,
} from './tenants'

// What a signed-in account does with its orders in a convention
// (docs/specs/0009-buyer-self-service.md, U1-U4 and B1-B6, and
// docs/specs/0025-account-orders-across-conventions.md): it sees them with the QR code of a paid
// one and what was handed out of it, pays one still unpaid and buys more for the same ticket.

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

type Row = Record<string, unknown>

const env = loadEnv()

const fake = () => app.get<Map<string, FakeProvider>>(PROVIDER_MODULES).get('fake')!

/**
 * A route of the convention called as a signed-in account that has no place in its team, of the
 * API the tests use unless `on` names another.
 */
const as = (
  d: OrderDesk,
  who: Member,
  method: 'get' | 'post',
  path: string,
  body?: object,
  on = app,
) => {
  const agent = request(on.getHttpServer())
  const req = agent[method](path).use(session(who.token)).set('X-Tenant-Slug', d.t.slug)
  return body ? req.send(body) : req
}

/** The account's order in the edition's shop: a ticket, unless the body says otherwise. */
const place = (d: OrderDesk, who: Member, changes: Row = {}, on = app) =>
  as(
    d,
    who,
    'post',
    `/editions/${d.edition}/shop/orders`,
    {
      cart: { ticket: { ticketTypeId: d.standard } },
      holderName: 'Ada Lovelace',
      ageBand: 'adult',
      providerConsentAccepted: true,
      expectedTotalMinor: 10000,
      botCheckToken: STAND_IN_TOKEN,
      ...changes,
    },
    on,
  )
const placed = async (d: OrderDesk, who: Member, changes: Row = {}) =>
  (await place(d, who, changes).expect(201)).body as PlacedOrder
/** The account's order, placed and paid at the fake provider. */
const bought = async (d: OrderDesk, who: Member, changes: Row = {}) => {
  const order = await placed(d, who, changes)
  await d.pay(order)
  return order
}
const mine = async (d: OrderDesk, who: Member) =>
  (await as(d, who, 'get', '/orders/mine').expect(200)).body as MyOrder[]

/** What "Buy more" sends: no ticket, and the order it adds to. */
const more = (
  d: OrderDesk,
  who: Member,
  to: PlacedOrder,
  cart: Row,
  expectedTotalMinor: number,
  on = app,
) =>
  place(
    d,
    who,
    {
      cart: { ticket: null, ...cart },
      holderName: 'Somebody Else',
      ageBand: null,
      expectedTotalMinor,
      extendsOrderId: to.orderId,
    },
    on,
  )

/** The account's quote of a cart in the edition's shop: for "Buy more", with the order added to. */
const quote = (d: OrderDesk, who: Member, body: Row, edition = d.edition) =>
  as(d, who, 'post', `/editions/${edition}/shop/quote`, body)

/** A desk that also sells a workshop at 40.00 and a pin at 50.00 with the ticket type. */
async function deskWithExtras() {
  const d = await orderDesk(app)
  const workshop = await addAddOn(d.t.id, d.edition, { name: 'Workshop', amountMinor: 4000 })
  const room = await addAddOn(d.t.id, d.edition, { name: 'Sleeping room' })
  const pin = await addMerchandiseItem(d.t.id, d.edition, { name: 'Pin', stock: 20 })
  await offerWith(d.t.id, d.edition, d.standard, { addOnIds: [workshop, room], itemIds: [pin.id] })
  return { d, workshop, room, pin }
}

describe("an account's orders in a convention", () => {
  it('are its own alone, of this convention alone, the newest first, with what each holds', async () => {
    const [d, elsewhere] = [await orderDesk(app), await orderDesk(app)]
    const [buyer, other] = [await member(), await member()]
    const first = await bought(d, buyer)
    const second = await placed(d, buyer)
    await placed(d, other)
    await placed(elsewhere, buyer)
    await setColumn('orders', first.orderId, 'placed_at', '2026-01-01T10:00:00Z')

    const orders = await mine(d, buyer)

    expect(orders.map((order) => order.number)).toEqual([second.number, first.number])
    expect(orders[0]).toMatchObject({
      id: second.orderId,
      status: 'awaiting-payment',
      holderName: 'Ada Lovelace',
      edition: { id: d.edition, slug: d.slug },
      lines: [{ kind: 'ticket', name: 'Standard', quantity: 1, amountMinor: 10000 }],
      totalMinor: 10000,
      currency: 'PLN',
      // Within its hold by the shop's own clock: "Pay now" would start a payment attempt.
      payable: true,
      // Nothing is added to an order that is not paid.
      bought: null,
    })
    expect(new Date(orders[0]!.holdEndsAt ?? 0).getTime()).toBeGreaterThan(Date.now())
    expect(orders[1]).toMatchObject({
      status: 'paid',
      holdEndsAt: null,
      payable: false,
      bought: { ticketTypeId: d.standard, addOnIds: [], itemIds: [] },
    })
    expect(JSON.stringify(orders)).not.toContain(buyer.email.toLowerCase())
    expect(await mine(elsewhere, buyer)).toHaveLength(1)
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, O4.
  it('mark a test order', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const real = await placed(d, buyer)
    const test = await placed(d, buyer)
    await setColumn('orders', test.orderId, 'test', true)

    const orders = await mine(d, buyer)

    expect(Object.fromEntries(orders.map((order) => [order.id, order.test]))).toEqual({
      [real.orderId]: false,
      [test.orderId]: true,
    })
  })

  // O1: a test has no "Buy more".
  it('offer no "Buy more" of a paid test order', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const paid = await bought(d, buyer)
    await setColumn('orders', paid.orderId, 'test', true)

    const [order] = await mine(d, buyer)

    expect(order).toMatchObject({ id: paid.orderId, test: true, bought: null })
  })

  it('are read with a session alone, and are none for an account that bought nothing', async () => {
    const d = await orderDesk(app)
    await d.paid()

    await request(app.getHttpServer())
      .get('/orders/mine')
      .set('X-Tenant-Slug', d.t.slug)
      .expect(401)
    expect(await mine(d, await member())).toEqual([])
  })

  it('leave out an order of an edition that is not published', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    await bought(d, buyer)
    await setPublished(d.edition, false)

    expect(await mine(d, buyer)).toEqual([])
  })
})

// docs/specs/0025-account-orders-across-conventions.md: the editions of the account's orders in
// every convention, found across tenants by the session's account; each convention's orders are
// then read in its own tenant's transaction by the route above.
describe("the editions of an account's orders across conventions", () => {
  const editionsOf = async (who: Member) =>
    (await request(app.getHttpServer()).get('/me/order-editions').use(session(who.token)))
      .body as OrderEdition[]
  /** A convention with a published edition, as rows alone. */
  const convention = async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id, { isPublished: true, name: `Edition of ${t.slug}` })
    return { t, edition }
  }
  /** A paid order of the account in the edition, as rows alone, attached at the moment given. */
  const attached = async (
    at: { t: { id: string }; edition: string },
    who: Member,
    when: string,
    values: { test?: boolean } = {},
  ) => {
    const order = await addOrder(at.t.id, at.edition, {
      status: 'paid',
      email: who.email.toLowerCase(),
      ...values,
    })
    await attachOrder(at.t.id, at.edition, order.id, who.id, when)
    return order
  }

  it('are those of its own orders alone, each once, the latest first, with their conventions', async () => {
    const [a, b, c] = [await convention(), await convention(), await convention()]
    const [buyer, other] = [await member(), await member()]
    // The edition of the latest attachment comes first, whatever its first one was.
    const first = await attached(a, buyer, '2026-01-01T10:00:00Z')
    await attached(b, buyer, '2026-02-01T10:00:00Z')
    await attached(a, buyer, '2026-03-01T10:00:00Z')
    await attached(c, other, '2026-04-01T10:00:00Z')

    const editions = await editionsOf(buyer)

    expect(editions).toEqual([
      expect.objectContaining({
        id: a.edition,
        tenant: expect.objectContaining({ slug: a.t.slug }) as object,
      }),
      {
        id: b.edition,
        slug: expect.any(String) as string,
        name: `Edition of ${b.t.slug}`,
        tenant: { slug: b.t.slug, name: `Tenant ${b.t.slug}`, timezone: 'Europe/Warsaw' },
      },
    ])
    // It answers where the orders are, and nothing of them.
    expect(JSON.stringify(editions)).not.toContain(first.number)
    expect(JSON.stringify(editions)).not.toContain('paid')
    expect(await editionsOf(other)).toEqual([expect.objectContaining({ id: c.edition })])
    expect(await editionsOf(await member())).toEqual([])
  })

  it('answer two editions of one convention apart', async () => {
    const a = await convention()
    const later = await addEdition(a.t.id, { isPublished: true })
    const buyer = await member()
    await attached(a, buyer, '2026-01-01T10:00:00Z')
    await attached({ t: a.t, edition: later }, buyer, '2026-02-01T10:00:00Z')

    expect((await editionsOf(buyer)).map((edition) => edition.id)).toEqual([later, a.edition])
  })

  it('leave out an edition not published, its test orders too, and a suspended convention until it is restored', async () => {
    const [a, b] = [await convention(), await convention()]
    const buyer = await member()
    await attached(a, buyer, '2026-01-01T10:00:00Z')
    await attached(a, buyer, '2026-01-02T10:00:00Z', { test: true })
    await attached(b, buyer, '2026-02-01T10:00:00Z')

    await setPublished(a.edition, false)
    await suspend(b.t.id)
    expect(await editionsOf(buyer)).toEqual([])

    await restore(b.t.id)
    expect((await editionsOf(buyer)).map((edition) => edition.id)).toEqual([b.edition])
  })

  it('keep an edition whose one order an org moved to another email', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const paid = await bought(d, buyer)
    await d
      .head('put', `/orders/${paid.orderId}/email`, { email: 'new-holder@example.test' })
      .expect(200)

    expect((await editionsOf(buyer)).map((edition) => edition.id)).toEqual([d.edition])
  })

  it('are read with a session alone', async () => {
    const res = await request(app.getHttpServer()).get('/me/order-editions').expect(401)

    expect(res.body).toMatchObject({ code: 'session.invalid' })
  })
})

// docs/specs/0025-account-orders-across-conventions.md, Q1-Q8: a paid order the account still
// holds shows its QR code, what was handed out of it and, while an item waits, where to pick it up.
describe("the QR code and the hand-outs of an account's order", () => {
  const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')
  const ofOrder = async (d: OrderDesk, who: Member, orderId: string) =>
    (await mine(d, who)).find((order) => order.id === orderId)!
  const linesOf = async (d: OrderDesk, orderId: string) =>
    (await d.stored('order_lines')).filter((line) => line.order_id === orderId)
  /** The hash of the QR code the order carries now, by which a scan finds it. */
  const carriedHash = async (d: OrderDesk, orderId: string) => {
    const carried = (await d.stored('order_qr_code_orders')).find(
      (row) => row.order_id === orderId,
    )!
    return (await d.stored('order_qr_codes')).find((row) => row.id === carried.qr_code_id)!
      .code_hash
  }
  /** A paid order of the account with a ticket and two pins. */
  const withPins = async () => {
    const { d, pin } = await deskWithExtras()
    const buyer = await member()
    const order = await bought(d, buyer, {
      cart: {
        ticket: { ticketTypeId: d.standard },
        items: [{ variantId: pin.variantId, quantity: 2 }],
      },
      expectedTotalMinor: 20000,
    })
    const lines = await linesOf(d, order.orderId)
    const line = (kind: string) => String(lines.find((row) => row.kind === kind)!.id)
    return { d, buyer, order, entry: line('ticket'), pins: line('merchandise') }
  }

  it('is the code a scan finds for a paid order, and none for an unpaid, a canceled or a moved one', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const paid = await bought(d, buyer)
    const unpaid = await placed(d, buyer)
    const canceled = await bought(d, buyer)
    await d.head('post', `/orders/${canceled.orderId}/cancel`, { reason: 'Asked to' }).expect(200)

    const qrCodes = Object.fromEntries(
      (await mine(d, buyer)).map((order) => [order.id, order.qrCode]),
    )

    expect(sha256(qrCodes[paid.orderId]!)).toBe(await carriedHash(d, paid.orderId))
    expect(qrCodes[unpaid.orderId]).toBeNull()
    expect(qrCodes[canceled.orderId]).toBeNull()

    // An order an org moved away has passed to another person, and so has its code.
    await d
      .head('put', `/orders/${paid.orderId}/email`, { email: 'new-holder@example.test' })
      .expect(200)
    expect((await ofOrder(d, buyer, paid.orderId)).qrCode).toBeNull()
    // Moved back to the account, it shows the code the order carries now, never the one replaced.
    await d.head('put', `/orders/${paid.orderId}/email`, { email: buyer.email }).expect(200)
    const now = (await ofOrder(d, buyer, paid.orderId)).qrCode!
    expect(sha256(now)).toBe(await carriedHash(d, paid.orderId))
    expect(now).not.toBe(qrCodes[paid.orderId])
  })

  it('is the code a "Buy more" order shares with the order it extends', async () => {
    const { d, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const added = (
      await more(d, buyer, first, { items: [{ variantId: pin.variantId, quantity: 1 }] }, 5000)
    ).body as PlacedOrder
    await d.pay(added)

    const [one, two] = [
      await ofOrder(d, buyer, first.orderId),
      await ofOrder(d, buyer, added.orderId),
    ]

    expect(one.qrCode).toMatch(/^[A-Z2-7]{32}$/)
    expect(two.qrCode).toBe(one.qrCode)
  })

  it('marks a test order’s code as the test’s and tells nothing handed out of it', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const paid = await bought(d, buyer)
    await setColumn('orders', paid.orderId, 'test', true)
    // A shop is tested before its edition is published: the test order still reaches its account
    // with its code (docs/specs/0023-test-a-shop-with-a-test-account.md, O3).
    await setPublished(d.edition, false)
    const [line] = await linesOf(d, paid.orderId)
    // Nothing is handed out of a test order (O5), so nothing is told.
    const refused = await d
      .head('post', `/orders/${paid.orderId}/hand-outs`, { lineIds: [String(line!.id)] })
      .expect(409)
    expect(refused.body).toMatchObject({ code: 'order.test' })

    const order = await ofOrder(d, buyer, paid.orderId)

    expect(order).toMatchObject({ test: true, qrCode: expect.any(String) as string })
    expect(order.lines.map((entry) => entry.handedOutAt)).toEqual([null])
  })

  it('tells when entry and each item were handed out, by a scanner or in the panel, and nothing of who', async () => {
    const { d, buyer, order, entry, pins } = await withPins()
    const scanner = await addScanner(d.t.id, d.edition, { name: 'Gate North' })
    const code = (await ofOrder(d, buyer, order.orderId)).qrCode!
    const asScanner = (path: string, body: object) =>
      request(app.getHttpServer())
        .post(path)
        .set('Authorization', `Bearer ${scanner.token}`)
        .send(body)

    // The code the page shows is the one the scanner reads.
    await asScanner('/scanner/scans', { code }).expect(200)
    await asScanner('/scanner/hand-outs', {
      code,
      orderId: order.orderId,
      lineIds: [entry],
    }).expect(200)
    const entered = await ofOrder(d, buyer, order.orderId)

    expect(entered.lines.map((line) => [line.kind, line.handedOutAt !== null])).toEqual([
      ['ticket', true],
      ['merchandise', false],
    ])
    await d.head('post', `/orders/${order.orderId}/hand-outs`, { lineIds: [pins] }).expect(200)
    const whole = await ofOrder(d, buyer, order.orderId)
    expect(whole.lines.every((line) => line.handedOutAt !== null)).toBe(true)
    expect(JSON.stringify(whole)).not.toContain('Gate North')
    expect(JSON.stringify(whole)).not.toContain(scanner.id)
    expect(JSON.stringify(whole)).not.toContain(d.t.head.id)

    // A mark taken back in the panel is no hand-out.
    await d.head('delete', `/orders/${order.orderId}/lines/${pins}/hand-out`).expect(200)
    const back = await ofOrder(d, buyer, order.orderId)
    expect(back.lines.map((line) => line.handedOutAt !== null)).toEqual([true, false])
  })

  it('tells nothing handed out of an order an org moved to another email', async () => {
    const { d, buyer, order, entry } = await withPins()
    await d.head('post', `/orders/${order.orderId}/hand-outs`, { lineIds: [entry] }).expect(200)
    await setCatalogSettings(d.t.id, d.edition, { pickupInformation: 'At the desk in hall A.' })
    expect((await ofOrder(d, buyer, order.orderId)).pickupInformation).toBe(
      'At the desk in hall A.',
    )
    await d
      .head('put', `/orders/${order.orderId}/email`, { email: 'new-holder@example.test' })
      .expect(200)

    const moved = await ofOrder(d, buyer, order.orderId)

    expect(moved.lines.map((line) => line.handedOutAt)).toEqual([null, null])
    expect(moved.pickupInformation).toBeNull()
  })

  it('tells where to pick up an item while one waits, and no longer once all are picked up', async () => {
    const { d, buyer, order, pins } = await withPins()
    const plain = await bought(d, buyer)
    await setCatalogSettings(d.t.id, d.edition, { pickupInformation: 'At the desk in hall A.' })

    expect((await ofOrder(d, buyer, order.orderId)).pickupInformation).toBe(
      'At the desk in hall A.',
    )
    // An order with no merchandise has nothing to pick up.
    expect((await ofOrder(d, buyer, plain.orderId)).pickupInformation).toBeNull()

    await d.head('post', `/orders/${order.orderId}/hand-outs`, { lineIds: [pins] }).expect(200)
    expect((await ofOrder(d, buyer, order.orderId)).pickupInformation).toBeNull()
  })

  // Everything of the list is read for all the account's orders at once: each order is told
  // what is its own.
  it('tells each of two orders its own lines, QR code, hand-outs and what was bought on its code', async () => {
    const { d, workshop, pin } = await deskWithExtras()
    const buyer = await member()
    const ticket = { ticket: { ticketTypeId: d.standard } }
    const withPins = await bought(d, buyer, {
      cart: { ...ticket, items: [{ variantId: pin.variantId, quantity: 2 }] },
      expectedTotalMinor: 20000,
    })
    const withWorkshop = await bought(d, buyer, {
      cart: { ...ticket, addOnIds: [workshop] },
      expectedTotalMinor: 14000,
    })
    const both = async () => [
      await ofOrder(d, buyer, withPins.orderId),
      await ofOrder(d, buyer, withWorkshop.orderId),
    ]
    const told = (order: MyOrder) =>
      order.lines.map((line) => [line.kind, line.name, line.quantity])

    const [pins, workshops] = await both()
    expect(told(pins!)).toEqual([
      ['ticket', 'Standard', 1],
      ['merchandise', 'Pin', 2],
    ])
    expect(told(workshops!)).toEqual([
      ['ticket', 'Standard', 1],
      ['add_on', 'Workshop', 1],
    ])
    expect(sha256(pins!.qrCode!)).toBe(await carriedHash(d, withPins.orderId))
    expect(sha256(workshops!.qrCode!)).toBe(await carriedHash(d, withWorkshop.orderId))
    expect(pins!.qrCode).not.toBe(workshops!.qrCode)
    expect(pins!.bought).toEqual({ ticketTypeId: d.standard, addOnIds: [], itemIds: [pin.id] })
    expect(workshops!.bought).toEqual({
      ticketTypeId: d.standard,
      addOnIds: [workshop],
      itemIds: [],
    })

    const line = (await linesOf(d, withPins.orderId)).find((row) => row.kind === 'merchandise')!
    await d
      .head('post', `/orders/${withPins.orderId}/hand-outs`, { lineIds: [String(line.id)] })
      .expect(200)
    const [handedOut, untouched] = await both()
    expect(handedOut!.lines.map((told) => told.handedOutAt !== null)).toEqual([false, true])
    expect(untouched!.lines.map((told) => told.handedOutAt)).toEqual([null, null])
  })

  it('tells the pick-up information of each order’s own edition, and none of an edition that gives none', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    /** A paid order of the buyer with an item to pick up, in an edition of its own. */
    const waiting = async (pickupInformation?: string, isPublished = true) => {
      const edition = await addEdition(d.t.id, { isPublished })
      const item = await addMerchandiseItem(d.t.id, edition, { stock: 5 })
      if (pickupInformation) await setCatalogSettings(d.t.id, edition, { pickupInformation })
      const order = await addOrder(d.t.id, edition, {
        status: 'paid',
        email: buyer.email.toLowerCase(),
        variants: [{ itemId: item.id, variantId: item.variantId, quantity: 1 }],
      })
      await attachOrder(d.t.id, edition, order.id, buyer.id)
      return order.id
    }
    const hallA = await waiting('In hall A.')
    const hallB = await waiting('In hall B.')
    const silent = await waiting()
    // An order of an edition taken back is read with the others, and left out of the list.
    await waiting('In the cellar.', false)

    const listed = await mine(d, buyer)

    expect(Object.fromEntries(listed.map((order) => [order.id, order.pickupInformation]))).toEqual({
      [hallA]: 'In hall A.',
      [hallB]: 'In hall B.',
      [silent]: null,
    })
  })

  it('tells no pick-up information of an edition that gives none, nor of a test order', async () => {
    const { d, buyer, order } = await withPins()
    expect((await ofOrder(d, buyer, order.orderId)).pickupInformation).toBeNull()

    await setCatalogSettings(d.t.id, d.edition, { pickupInformation: 'At the desk in hall A.' })
    await setColumn('orders', order.orderId, 'test', true)
    expect((await ofOrder(d, buyer, order.orderId)).pickupInformation).toBeNull()
  })
})

// The reads of the list are sent together and run one after the other, each in a snapshot of its
// own: a payment or a move an org commits meanwhile may fall between any two. An API behind the
// proxy makes it fall at one place, for certain; the change itself goes through the API the other
// tests use.
describe("the QR code of an account's order changed while the list is read", () => {
  /** The account's orders: the statement of the list, and that of the QR codes. */
  const LIST = / from "orders" inner join "order_accounts" .* inner join "editions" /
  const QR_CODES = /"order_qr_codes"\."code" from "order_qr_code_orders" /
  let proxy: Awaited<ReturnType<typeof countingProxy>>
  let raced: NestExpressApplication

  beforeAll(async () => {
    proxy = await countingProxy()
    raced = await createApp({
      DATABASE_URL: proxy.through(process.env.DATABASE_URL!),
      DATABASE_GLOBAL_URL: proxy.through(process.env.DATABASE_GLOBAL_URL!),
    })
    await raced.listen(0, '127.0.0.1')
  })

  afterAll(async () => {
    await raced.close()
    await proxy.close()
  })

  const read = (d: OrderDesk, who: Member) => async () =>
    (
      await request(raced.getHttpServer())
        .get('/orders/mine')
        .use(session(who.token))
        .set('X-Tenant-Slug', d.t.slug)
        .expect(200)
    ).body as MyOrder[]

  it('is shown with a payment that lands among the reads, or the payment is not shown yet', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await placed(d, buyer)

    // The payment commits right behind the read of the QR codes, before what is read after it.
    const [shown] = await proxy.between(QR_CODES, read(d, buyer), () => d.pay(order))

    // The portal stops asking once an order is paid: one it shows paid has its code, so this one
    // still awaits its payment, and the next read has both.
    expect(shown).toMatchObject({ id: order.orderId, status: 'awaiting-payment', qrCode: null })
    expect((await mine(d, buyer))[0]).toMatchObject({
      status: 'paid',
      qrCode: expect.stringMatching(/^[A-Z2-7]{32}$/) as string,
    })
  })

  it('is not that of an order an org moved to another email among the reads', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await bought(d, buyer)
    const before = (await mine(d, buyer))[0]!.qrCode

    // The org moves the order right behind the read of the list, before its QR code is read.
    const [shown] = await proxy.between(LIST, read(d, buyer), () =>
      d
        .head('put', `/orders/${order.orderId}/email`, { email: 'new-holder@example.test' })
        .expect(200),
    )

    // The list, read before the move, still tells the order the account's; the code is read
    // after it, and the order carries the new holder's from then on: none is shown.
    expect(before).toMatch(/^[A-Z2-7]{32}$/)
    expect(shown).toMatchObject({ id: order.orderId, status: 'paid', qrCode: null })
  })

  it('is not that of an order an org canceled among the reads', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await bought(d, buyer)

    // The org cancels the order right behind the read of the list, before its QR code is read.
    const [shown] = await proxy.between(LIST, read(d, buyer), () =>
      d.head('post', `/orders/${order.orderId}/cancel`, { reason: 'Asked to' }).expect(200),
    )

    // The list, read before the cancellation, still tells the order paid; the code is read after
    // it, of a paid order alone: none is shown.
    expect(shown).toMatchObject({ id: order.orderId, status: 'paid', qrCode: null })
  })
})

// What was bought on the QR code of the order a "Buy more" order adds to is read in a snapshot of
// its own, while another "Buy more" order on the same code, added to another of its paid orders,
// may take an add-on of the cart. An API behind the proxy makes that order commit at one place,
// for certain; it goes through the API the other tests use.
describe('"Buy more" of an add-on another order on its QR code takes meanwhile', () => {
  /** The lock of the add-ons of the cart. */
  const ADD_ON_LOCK = / from "add_ons" where .* for update/
  let proxy: Awaited<ReturnType<typeof countingProxy>>
  let raced: NestExpressApplication

  beforeAll(async () => {
    proxy = await countingProxy()
    raced = await createApp({
      DATABASE_URL: proxy.through(process.env.DATABASE_URL!),
      DATABASE_GLOBAL_URL: proxy.through(process.env.DATABASE_GLOBAL_URL!),
    })
    await raced.listen(0, '127.0.0.1')
  })

  afterAll(async () => {
    await raced.close()
    await proxy.close()
  })

  it('is refused: an add-on is taken once on a code, whichever of its paid orders each adds to', async () => {
    const { d, workshop, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const second = (
      await more(d, buyer, first, { items: [{ variantId: pin.variantId, quantity: 1 }] }, 5000)
    ).body as PlacedOrder
    await d.pay(second)

    // The workshop is added to the first order right before it is locked for the second's.
    const res = await proxy.before(
      ADD_ON_LOCK,
      () => more(d, buyer, second, { addOnIds: [workshop] }, 4000, raced),
      () => more(d, buyer, first, { addOnIds: [workshop] }, 4000).expect(201),
    )

    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'add-on', id: workshop },
    })
  })
})

// docs/specs/0025-account-orders-across-conventions.md, A12: the order's page holds the QR code,
// and the account has no way to have the order's confirmation sent again; its org still has.
describe('the confirmation of an account’s order', () => {
  it('is sent again at no account’s asking, and still at its org’s', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const paid = await bought(d, buyer)

    await as(d, buyer, 'post', `/orders/mine/${paid.orderId}/resend-confirmation`).expect(404)
    expect(await d.emails(paid.orderId)).toHaveLength(1)
    const [listed] = await mine(d, buyer)
    expect(listed).not.toHaveProperty('resendable')
    await d.head('post', `/orders/${paid.orderId}/resend-confirmation`).expect(200)
    expect(await d.emails(paid.orderId)).toHaveLength(2)
  })
})

describe('"Pay now"', () => {
  const payNow = (d: OrderDesk, who: Member, orderId: string) =>
    as(d, who, 'post', `/editions/${d.edition}/orders/${orderId}/payment-attempts`)

  it('starts a payment attempt for an unpaid order within its hold, and sends the buyer back to the convention’s page', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await placed(d, buyer)

    const res = await payNow(d, buyer, order.orderId).expect(201)

    const attemptId = (res.body as StartedAttempt).redirectUrl.split('/').pop()!
    // No result token travels with "Pay now": the buyer returns to where their orders are.
    const back = new URL((await fake().started(attemptId))!.returnUrl)
    expect(back.origin).toBe(new URL(env.PORTAL_URL).origin)
    expect(back.pathname).toBe(`/${d.t.slug}`)
    expect(back.search).toBe('')
    // The order itself is as it was.
    expect(await d.order(order.orderId)).toMatchObject({ status: 'awaiting-payment' })
    await d.confirm(attemptId)
    expect((await mine(d, buyer))[0]).toMatchObject({ status: 'paid' })
  })

  // An identifier is one whatever the case of its letters; the database answers it in lowercase.
  it('starts a payment attempt for an order named in capitals in its address', async () => {
    const d = await orderDesk(app)
    const buyer = await member()
    const order = await placed(d, buyer)

    await as(
      d,
      buyer,
      'post',
      `/editions/${d.edition.toUpperCase()}/orders/${order.orderId.toUpperCase()}/payment-attempts`,
    ).expect(201)

    expect(await storedRows('payment_attempts', d.t.id)).toMatchObject([
      { order_id: order.orderId },
    ])
  })

  it('starts nothing once the hold has ended, and nothing for another account’s order', async () => {
    const d = await orderDesk(app)
    const [buyer, other] = [await member(), await member()]
    const order = await placed(d, buyer)

    await payNow(d, other, order.orderId).expect(404)
    await setColumn('orders', order.orderId, 'hold_ends_at', '2020-01-01T00:00:00Z')
    const late = await payNow(d, buyer, order.orderId).expect(409)

    expect(late.body).toMatchObject({ code: 'order.hold-ended' })
    expect(await storedRows('payment_attempts', d.t.id)).toEqual([])
    // The list says the same of the order before "Pay now" is pressed.
    expect((await mine(d, buyer))[0]).toMatchObject({ status: 'awaiting-payment', payable: false })
  })
})

describe('"Buy more"', () => {
  it('adds an add-on and merchandise to a paid order: no ticket, and the same ticket holder', async () => {
    const { d, workshop, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)

    const res = await more(
      d,
      buyer,
      first,
      { addOnIds: [workshop], items: [{ variantId: pin.variantId, quantity: 2 }] },
      14000,
    ).expect(201)

    const added = res.body as PlacedOrder
    expect(await d.order(added.orderId)).toMatchObject({
      status: 'awaiting-payment',
      extends_order_id: first.orderId,
      // The ticket holder is the first order's, whatever the request named.
      holder_name: 'Ada Lovelace',
      age_band: null,
      total_minor: 14000,
    })
    const lines = (await storedRows('order_lines', d.t.id)).filter(
      (line) => line.order_id === added.orderId,
    )
    expect(lines.map((line) => line.kind).sort()).toEqual(['add_on', 'merchandise'])
  })

  it('joins the first order’s QR code once paid, and both tell what was bought on it', async () => {
    const { d, workshop, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const added = (
      await more(
        d,
        buyer,
        first,
        { addOnIds: [workshop], items: [{ variantId: pin.variantId, quantity: 1 }] },
        9000,
      ).expect(201)
    ).body as PlacedOrder

    await d.pay(added)

    const carried = await storedRows('order_qr_code_orders', d.t.id)
    expect(carried.map((row) => row.order_id).sort()).toEqual([first.orderId, added.orderId].sort())
    expect(new Set(carried.map((row) => row.qr_code_id)).size).toBe(1)
    expect(await storedRows('order_qr_codes', d.t.id)).toHaveLength(1)
    // Its confirmation is queued as any paid order's, and carries the code the order now has.
    expect(await d.emails(added.orderId)).toEqual([
      ['order-confirmation', buyer.email.toLowerCase()],
    ])
    for (const order of await mine(d, buyer)) {
      expect(order.bought).toEqual({
        ticketTypeId: d.standard,
        addOnIds: [workshop],
        itemIds: [pin.id],
      })
    }
  })

  // An identifier is one whatever the case of its letters; the database answers it in lowercase.
  it('adds to an order named in capitals as to the same order named in small letters', async () => {
    const { d, workshop } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const named = { ...first, orderId: first.orderId.toUpperCase() }

    const priced = await quote(d, buyer, {
      ticket: null,
      addOnIds: [workshop],
      extendsOrderId: named.orderId,
    }).expect(200)
    expect(priced.body).toMatchObject({ lines: [{ kind: 'add_on' }], totalMinor: 4000 })
    const added = (await more(d, buyer, named, { addOnIds: [workshop] }, 4000).expect(201))
      .body as PlacedOrder
    expect(await d.order(added.orderId)).toMatchObject({ extends_order_id: first.orderId })
  })

  it('takes an add-on once, also while it still awaits payment, and merchandise again', async () => {
    const { d, workshop, room, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer, {
      cart: { ticket: { ticketTypeId: d.standard }, addOnIds: [room] },
    })
    // Held by a "Buy more" order that is not paid yet.
    await more(d, buyer, first, { addOnIds: [workshop] }, 4000).expect(201)

    for (const addOnId of [room, workshop]) {
      const res = await more(d, buyer, first, { addOnIds: [addOnId] }, 0).expect(409)
      expect(res.body).toMatchObject({
        code: 'order.unavailable',
        params: { kind: 'add-on', id: addOnId },
      })
    }
    const pins = { items: [{ variantId: pin.variantId, quantity: 1 }] }
    await more(d, buyer, first, pins, 5000).expect(201)
    await more(d, buyer, first, pins, 5000).expect(201)
  })

  it('tells what an order still awaiting payment holds, whichever paid order on the code it adds to, until it holds no more', async () => {
    const { d, workshop, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const second = (
      await more(d, buyer, first, { items: [{ variantId: pin.variantId, quantity: 1 }] }, 5000)
    ).body as PlacedOrder
    await d.pay(second)
    // Added to the second order on the code, and not paid yet.
    const pending = (await more(d, buyer, second, { addOnIds: [workshop] }, 4000).expect(201))
      .body as PlacedOrder
    const boughtOf = async () =>
      Object.fromEntries((await mine(d, buyer)).map((order) => [order.id, order.bought]))

    const held = { ticketTypeId: d.standard, addOnIds: [workshop], itemIds: [pin.id] }
    expect(await boughtOf()).toEqual({
      [first.orderId]: held,
      [second.orderId]: held,
      [pending.orderId]: null,
    })
    const again = await more(d, buyer, first, { addOnIds: [workshop] }, 4000).expect(409)
    expect(again.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'add-on', id: workshop },
    })

    // It holds no more: the add-on is nobody's again.
    await setColumn('orders', pending.orderId, 'holds', false)
    const released = { ...held, addOnIds: [] }
    const none = {
      [first.orderId]: released,
      [second.orderId]: released,
      [pending.orderId]: null,
    }
    expect(await boughtOf()).toEqual(none)
    // Nor once it no longer awaits its payment, whatever it still marks as held.
    await setColumn('orders', pending.orderId, 'holds', true)
    await setColumn('orders', pending.orderId, 'status', 'expired')
    expect(await boughtOf()).toEqual(none)
    await setColumn('orders', pending.orderId, 'holds', false)
    await more(d, buyer, first, { addOnIds: [workshop] }, 4000).expect(201)
  })

  it('tells nothing of an order on the code that was canceled', async () => {
    const { d, room } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const added = (await more(d, buyer, first, { addOnIds: [room] }, 0).expect(201))
      .body as PlacedOrder
    const boughtWithFirst = async () =>
      (await mine(d, buyer)).find((order) => order.id === first.orderId)!.bought
    expect(await boughtWithFirst()).toEqual({
      ticketTypeId: d.standard,
      addOnIds: [room],
      itemIds: [],
    })

    await d.head('post', `/orders/${added.orderId}/cancel`, { reason: 'Asked to' }).expect(200)

    expect(await boughtWithFirst()).toEqual({
      ticketTypeId: d.standard,
      addOnIds: [],
      itemIds: [],
    })
    const adding = { ticket: null, addOnIds: [room], extendsOrderId: first.orderId }
    expect((await quote(d, buyer, adding).expect(200)).body).toMatchObject({
      lines: [{ kind: 'add_on' }],
    })
  })

  it('opens each order of a code by its own link: its own lines, the code they share', async () => {
    const { d, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const added = (
      await more(d, buyer, first, { items: [{ variantId: pin.variantId, quantity: 1 }] }, 5000)
    ).body as PlacedOrder
    await d.pay(added)
    const opened = async (orderId: string) => {
      const token = await addOrderLinkWithToken(d.t.id, d.edition, orderId)
      const res = await request(app.getHttpServer())
        .post('/public/order-links/open')
        .send({ token })
        .expect(200)
      const link = res.body as OpenedOrderLink
      if (link.state !== 'valid') throw new Error('The link opens nothing')
      return link.order
    }

    const [ofFirst, ofAdded] = [await opened(first.orderId), await opened(added.orderId)]

    expect([ofFirst.number, ofAdded.number]).toEqual([first.number, added.number])
    expect(ofFirst.lines.map((line) => [line.kind, line.name])).toEqual([['ticket', 'Standard']])
    expect(ofAdded.lines.map((line) => [line.kind, line.name])).toEqual([['merchandise', 'Pin']])
    expect(ofFirst.qrCode).toMatch(/^[A-Z2-7]{32}$/)
    expect(ofAdded.qrCode).toBe(ofFirst.qrCode)
  })

  it('sells no ticket, and nothing at all for an empty cart', async () => {
    const { d } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)

    const ticket = await place(d, buyer, {
      extendsOrderId: first.orderId,
      ageBand: null,
    }).expect(409)
    expect(ticket.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'ticket-type', id: d.standard },
    })
    const empty = await more(d, buyer, first, {}, 0).expect(409)
    expect(empty.body).toMatchObject({ code: 'order.unavailable', params: { kind: 'empty' } })
  })

  it('is paid at once when there is nothing to pay, on the same QR code', async () => {
    const { d, room } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)

    const res = await more(d, buyer, first, { addOnIds: [room] }, 0).expect(201)

    expect(res.body).toMatchObject({ status: 'paid', totalMinor: 0 })
    const carried = await storedRows('order_qr_code_orders', d.t.id)
    expect(carried).toHaveLength(2)
    expect(new Set(carried.map((row) => row.qr_code_id)).size).toBe(1)
  })

  it('offers the merchandise alone to an order of merchandise alone, also with merch-only orders off', async () => {
    const { d, room, pin } = await deskWithExtras()
    const buyer = await member()
    await setCatalogSettings(d.t.id, d.edition, { merchOnlyEnabled: true })
    const pins = { items: [{ variantId: pin.variantId, quantity: 1 }] }
    const first = await bought(d, buyer, {
      cart: { ticket: null, ...pins },
      ageBand: null,
      expectedTotalMinor: 5000,
    })
    await setCatalogSettings(d.t.id, d.edition, { merchOnlyEnabled: false })

    await more(d, buyer, first, pins, 5000).expect(201)
    const addOn = await more(d, buyer, first, { addOnIds: [room] }, 0).expect(409)

    expect(addOn.body).toMatchObject({ code: 'order.unavailable', params: { kind: 'add-on' } })
  })

  it('adds to the account’s own paid order of the same edition alone', async () => {
    const { d, room } = await deskWithExtras()
    const [buyer, other] = [await member(), await member()]
    const paid = await bought(d, buyer)
    const unpaid = await placed(d, buyer)
    const sibling = await addEdition(d.t.id)
    await setPublished(sibling, true)
    const cart = { addOnIds: [room] }

    // An order that is not paid adds to nothing, and neither does one of another edition.
    const notPaid = await more(d, buyer, unpaid, cart, 0).expect(409)
    expect(notPaid.body).toMatchObject({ code: 'order.not-extendable' })
    const elsewhere = await as(d, buyer, 'post', `/editions/${sibling}/shop/orders`, {
      cart: { ticket: null, ...cart },
      holderName: 'Ada Lovelace',
      ageBand: null,
      expectedTotalMinor: 0,
      botCheckToken: STAND_IN_TOKEN,
      extendsOrderId: paid.orderId,
    })
    expect([elsewhere.status, (elsewhere.body as Row).code]).toEqual([409, 'order.not-extendable'])
    // Another account's order is not there at all.
    const foreign = await more(d, other, paid, cart, 0).expect(404)
    expect(foreign.body).toMatchObject({ code: 'request.not-found' })
    // A canceled order is no longer paid.
    await d.head('post', `/orders/${paid.orderId}/cancel`, { reason: 'Asked to' }).expect(200)
    const canceled = await more(d, buyer, paid, cart, 0).expect(409)
    expect(canceled.body).toMatchObject({ code: 'order.not-extendable' })
    expect(await storedRows('orders', d.t.id)).toHaveLength(2)
  })

  // A changed email is the one way a ticket passes to another person
  // (docs/specs/0006-order-management.md, C2): the account the order stays on adds nothing to
  // it from then on, and never gets the QR code its new holder was sent.
  it('adds nothing to an order whose email an org changed, and joins no code of it', async () => {
    const { d, room } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    await d
      .head('put', `/orders/${first.orderId}/email`, { email: 'new-holder@example.test' })
      .expect(200)

    const refused = await more(d, buyer, first, { addOnIds: [room] }, 0).expect(409)

    expect(refused.body).toMatchObject({ code: 'order.not-extendable' })
    // The list no longer offers it either: nothing is added to an order that left the account's
    // address.
    const listed = (await mine(d, buyer)).find((order) => order.id === first.orderId)!
    expect(listed.bought).toBeNull()
  })

  it('is answered with the order it placed when its checkout is sent again, also once its first order takes no more', async () => {
    const { d, workshop } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const checkout = (placementKey: string) =>
      place(d, buyer, {
        cart: { ticket: null, addOnIds: [workshop] },
        ageBand: null,
        expectedTotalMinor: 4000,
        extendsOrderId: first.orderId,
        placementKey,
      })
    const placementKey = randomUUID()
    const added = (await checkout(placementKey).expect(201)).body as PlacedOrder
    await d
      .head('put', `/orders/${first.orderId}/email`, { email: 'new-holder@example.test' })
      .expect(200)

    const again = await checkout(placementKey)
    const anew = await checkout(randomUUID())

    // The key is judged before the order added to: the checkout that placed an order is
    // answered with it, and only a new one is told that nothing is added any more.
    expect(again.status).toBe(201)
    expect((again.body as PlacedOrder).orderId).toBe(added.orderId)
    expect(anew.status).toBe(409)
    expect(anew.body).toMatchObject({ code: 'order.not-extendable' })
  })

  it('gives an order paid after its first order passed on a QR code of its own', async () => {
    const { d, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const added = (
      await more(d, buyer, first, { items: [{ variantId: pin.variantId, quantity: 1 }] }, 5000)
    ).body as PlacedOrder
    await d
      .head('put', `/orders/${first.orderId}/email`, { email: 'new-holder@example.test' })
      .expect(200)

    await d.pay(added)

    const carried = await storedRows('order_qr_code_orders', d.t.id)
    const codeOf = (orderId: string) => carried.find((row) => row.order_id === orderId)!.qr_code_id
    expect(codeOf(added.orderId)).not.toBe(codeOf(first.orderId))
  })

  // B6: a visitor has no "Buy more": buying again is a new order with a QR code of its own.
  it('is nothing a visitor can ask for', async () => {
    const { d, room } = await deskWithExtras()
    const paid = await bought(d, await member())

    const res = await request(app.getHttpServer())
      .post(`/public/tenants/${d.t.slug}/editions/${d.slug}/shop/orders`)
      .send({
        cart: { ticket: null, addOnIds: [room] },
        holderName: 'Ada Lovelace',
        ageBand: null,
        email: 'visitor@example.test',
        emailConfirmation: 'visitor@example.test',
        expectedTotalMinor: 0,
        botCheckToken: STAND_IN_TOKEN,
        extendsOrderId: paid.orderId,
      })
      .expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid' })
  })

  // A discount code lowers what is bought later as it lowers a first order: the account's quote
  // prices the cart as an addition to the order it names, which the quote for anyone cannot.
  it('is priced with a discount code as it is then placed: the same lines and the same total', async () => {
    const { d, workshop, pin } = await deskWithExtras()
    await addDiscountCode(d.t.id, d.edition, { code: 'craft20', percent: 20, addOnIds: [workshop] })
    const buyer = await member()
    const first = await bought(d, buyer)
    const cart = { addOnIds: [workshop], items: [{ variantId: pin.variantId, quantity: 1 }] }

    const res = await quote(d, buyer, {
      ticket: null,
      ...cart,
      discountCode: 'CRAFT20',
      extendsOrderId: first.orderId,
    }).expect(200)

    const priced = res.body as Quote
    expect(priced.lines.map((line) => [line.kind, line.amountMinor])).toEqual([
      ['add_on', 4000],
      ['merchandise', 5000],
      ['discount', -800],
    ])
    expect(priced.totalMinor).toBe(8200)
    const added = await place(d, buyer, {
      cart: { ticket: null, ...cart },
      ageBand: null,
      expectedTotalMinor: priced.totalMinor,
      extendsOrderId: first.orderId,
      discountCode: 'CRAFT20',
    }).expect(201)
    expect(added.body).toMatchObject({ status: 'awaiting-payment', totalMinor: 8200 })
    // The account's orders and the order's link tell the discount's line by the code.
    const { orderId } = added.body as PlacedOrder
    const listed = (await mine(d, buyer)).find((order) => order.id === orderId)!
    const token = await addOrderLinkWithToken(d.t.id, d.edition, orderId)
    const linked = (
      await request(app.getHttpServer())
        .post('/public/order-links/open')
        .send({ token })
        .expect(200)
    ).body as OpenedOrderLink
    if (linked.state !== 'valid') throw new Error('The link opens nothing')
    for (const order of [listed, linked.order]) {
      expect(order.lines.map((line) => [line.kind, line.name])).toEqual([
        ['add_on', 'Workshop'],
        ['merchandise', 'Pin'],
        ['discount', 'craft20'],
      ])
    }
    // Asked of the quote for anyone, the same cart is an add-on with no ticket.
    const open = await request(app.getHttpServer())
      .post(`/public/tenants/${d.t.slug}/editions/${d.slug}/shop/quote`)
      .send({ ticket: null, ...cart, discountCode: 'CRAFT20' })
      .expect(409)
    expect(open.body).toMatchObject({ code: 'order.unavailable', params: { kind: 'add-on' } })
  })

  it('is priced as it is placed without a code too, and for a first order as anyone’s cart is', async () => {
    const { d, workshop, room } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer, {
      cart: { ticket: { ticketTypeId: d.standard }, addOnIds: [room] },
    })
    const adding = { ticket: null, extendsOrderId: first.orderId }

    const priced = await quote(d, buyer, { ...adding, addOnIds: [workshop] }).expect(200)
    expect(priced.body).toMatchObject({ totalMinor: 4000, lines: [{ kind: 'add_on' }] })
    // What placing refuses, the quote refuses alike: an add-on bought already, a ticket, nothing.
    const again = await quote(d, buyer, { ...adding, addOnIds: [room] }).expect(409)
    expect(again.body).toMatchObject({
      code: 'order.unavailable',
      params: { kind: 'add-on', id: room },
    })
    const empty = await quote(d, buyer, adding).expect(409)
    expect(empty.body).toMatchObject({ code: 'order.unavailable', params: { kind: 'empty' } })
    // With no order named it is the cart of a first order.
    const ticket = await quote(d, buyer, { ticket: { ticketTypeId: d.standard } }).expect(200)
    expect(ticket.body).toMatchObject({ totalMinor: 10000, lines: [{ kind: 'ticket' }] })
  })

  it('is priced for the account’s own paid order of the same edition alone', async () => {
    const { d, workshop } = await deskWithExtras()
    const [buyer, other] = [await member(), await member()]
    const paid = await bought(d, buyer)
    const unpaid = await placed(d, buyer)
    const sibling = await addEdition(d.t.id)
    await setPublished(sibling, true)
    const cart = { ticket: null, addOnIds: [workshop] }

    const notPaid = await quote(d, buyer, { ...cart, extendsOrderId: unpaid.orderId }).expect(409)
    expect(notPaid.body).toMatchObject({ code: 'order.not-extendable' })
    const elsewhere = await quote(d, buyer, { ...cart, extendsOrderId: paid.orderId }, sibling)
    expect([elsewhere.status, (elsewhere.body as Row).code]).toEqual([409, 'order.not-extendable'])
    // Another account's order is not there at all, and no edition that is not published.
    const foreign = await quote(d, other, { ...cart, extendsOrderId: paid.orderId }).expect(404)
    expect(foreign.body).toMatchObject({ code: 'request.not-found' })
    await setPublished(sibling, false)
    await quote(d, buyer, cart, sibling).expect(404)
    // An order an org moved to another email is added to no longer.
    await d
      .head('put', `/orders/${paid.orderId}/email`, { email: 'new-holder@example.test' })
      .expect(200)
    const passed = await quote(d, buyer, { ...cart, extendsOrderId: paid.orderId }).expect(409)
    expect(passed.body).toMatchObject({ code: 'order.not-extendable' })
    // A visitor has no such quote.
    await request(app.getHttpServer())
      .post(`/editions/${d.edition}/shop/quote`)
      .set('X-Tenant-Slug', d.t.slug)
      .send(cart)
      .expect(401)
  })

  // The order added to is read beside the offer: what refuses it is still told first.
  it('tells what refuses the order added to before anything of the cart', async () => {
    const { d, workshop } = await deskWithExtras()
    const [buyer, other] = [await member(), await member()]
    const paid = await bought(d, buyer)
    const unpaid = await placed(d, buyer)
    // A cart with nothing in it, which is refused of an order that can be added to.
    const empty = { ticket: null }

    const foreign = await quote(d, other, { ...empty, extendsOrderId: paid.orderId }).expect(404)
    expect(foreign.body).toMatchObject({ code: 'request.not-found' })
    const notPaid = await quote(d, buyer, { ...empty, extendsOrderId: unpaid.orderId }).expect(409)
    expect(notPaid.body).toMatchObject({ code: 'order.not-extendable' })
    // An order nobody placed is not there, for a quote and for an order of a cart that could
    // be had.
    const nobody = { orderId: randomUUID() } as PlacedOrder
    const cart = { addOnIds: [workshop] }
    await quote(d, buyer, { ticket: null, ...cart, extendsOrderId: nobody.orderId }).expect(404)
    const ordered = await more(d, buyer, nobody, cart, 4000).expect(404)
    expect(ordered.body).toMatchObject({ code: 'request.not-found' })
  })

  // The tries of a discount code are one count of an address, whichever quote or order spends
  // them: a code that is refused is a try, a code that can be used is none.
  it('tries a discount code as the quote for anyone does', async () => {
    const { d, workshop } = await deskWithExtras()
    await addDiscountCode(d.t.id, d.edition, { code: 'craft20', percent: 20, addOnIds: [workshop] })
    const buyer = await member()
    const first = await bought(d, buyer)
    const ip = '198.51.100.251'
    const { limit } = ROUTE_RATE_LIMITS.discountCodeTries
    const asked = (discountCode: string, addOnIds = [workshop]) =>
      quote(d, buyer, { ticket: null, addOnIds, discountCode, extendsOrderId: first.orderId }).set(
        'X-Forwarded-For',
        ip,
      )

    for (let priced = 0; priced <= limit; priced += 1) await asked('craft20').expect(200)
    // A cart that cannot be had is told first, and tries no code either.
    for (let priced = 0; priced <= limit; priced += 1) {
      const res = await asked('nobody-knows', [d.standard]).expect(409)
      expect(res.body).toMatchObject({ code: 'order.unavailable', params: { kind: 'add-on' } })
    }
    for (let tried = 1; tried < limit; tried += 1) {
      const res = await asked(`guess-${tried}`).expect(409)
      expect(res.body).toMatchObject({ code: 'discount-code.refused' })
    }
    // The last try of the address is spent by the quote for anyone.
    await request(app.getHttpServer())
      .post(`/public/tenants/${d.t.slug}/editions/${d.slug}/shop/quote`)
      .set('X-Forwarded-For', ip)
      .send({ ticket: { ticketTypeId: d.standard }, discountCode: 'one-more-guess' })
      .expect(409)

    // A code that can be used is answered as one that cannot: nothing more is told of either.
    const res = await asked('craft20').expect(429)
    expect(res.body).toMatchObject({ code: 'request.rate-limited' })
    // A cart with no code is still priced.
    await quote(d, buyer, { ticket: null, addOnIds: [workshop], extendsOrderId: first.orderId })
      .set('X-Forwarded-For', ip)
      .expect(200)
  })

  // B4 and B5: the scanner shows both orders on the one code, each is canceled on its own, and
  // the code is refused once every order on it is canceled.
  it('shows both orders at the scanner, each canceled on its own', async () => {
    const { d, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const added = (
      await more(d, buyer, first, { items: [{ variantId: pin.variantId, quantity: 1 }] }, 5000)
    ).body as PlacedOrder
    await d.pay(added)
    const token = await addOrderLinkWithToken(d.t.id, d.edition, first.orderId)
    const opened = (
      await request(app.getHttpServer())
        .post('/public/order-links/open')
        .send({ token })
        .expect(200)
    ).body as OpenedOrderLink
    const code = opened.state === 'valid' ? opened.order.qrCode! : ''
    const scanner = await addScanner(d.t.id, d.edition)
    const scan = () =>
      request(app.getHttpServer())
        .post('/scanner/scans')
        .set('Authorization', `Bearer ${scanner.token}`)
        .send({ code })
    const numbers = async () =>
      ((await scan().expect(200)).body as ScanResult).orders.map((order) => order.number).sort()

    expect(await numbers()).toEqual([first.number, added.number].sort())
    await d.head('post', `/orders/${first.orderId}/cancel`, { reason: 'Asked to' }).expect(200)
    expect(await numbers()).toEqual([added.number])
    await d.head('post', `/orders/${added.orderId}/cancel`, { reason: 'Asked to' }).expect(200)

    const refused = await scan().expect(409)
    expect(refused.body).toMatchObject({ code: 'scan.not-valid', params: { reason: 'canceled' } })
  })

  // Paid, it joins the QR code of the order it adds to under the lock of that order's row. That
  // row is locked before any limit, as placing a "Buy more" order locks it: two that take them
  // the other way round would wait for each other.
  it.each([
    ['an org marks it paid', 'marked'],
    ['a payment after its hold pays it', 'late'],
  ] as const)('locks the order it adds to before its limits when %s', async (_, how) => {
    const { d, pin } = await deskWithExtras()
    const buyer = await member()
    const first = await bought(d, buyer)
    const added = (
      await more(d, buyer, first, { items: [{ variantId: pin.variantId, quantity: 1 }] }, 5000)
    ).body as PlacedOrder
    const attemptId = await d.start(added)
    await setColumn('orders', added.orderId, 'holds', false)
    await setColumn('orders', added.orderId, 'status', how === 'late' ? 'expired' : 'needs-review')

    // The variant is another transaction's for now: the request waits at its limits, and that
    // transaction then asks for the row of the first order without waiting.
    const other = await openTransaction()
    let firstIsLocked = false
    let settled: Promise<number>
    try {
      await other.sql`select id from merchandise_variants where id = ${pin.variantId} for update`
      settled =
        how === 'late'
          ? d.confirm(attemptId).then(() => 200)
          : Promise.resolve(d.head('post', `/orders/${added.orderId}/mark-paid`)).then(
              (res) => res.status,
            )
      await sleep(300)
      await other.sql`select id from orders where id = ${first.orderId} for update nowait`.catch(
        (error: { code?: string }) => {
          firstIsLocked = error.code === '55P03'
        },
      )
    } finally {
      await other.rollback()
    }

    expect(await settled).toBe(200)
    expect(firstIsLocked).toBe(true)
    expect(await d.order(added.orderId)).toMatchObject({ status: 'paid', holds: true })
    const carried = await storedRows('order_qr_code_orders', d.t.id)
    expect(new Set(carried.map((row) => row.qr_code_id)).size).toBe(1)
  })
})
