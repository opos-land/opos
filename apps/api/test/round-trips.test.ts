import { randomUUID } from 'node:crypto'
import { type AddressInfo, connect, createServer } from 'node:net'
import { type NestExpressApplication } from '@nestjs/platform-express'
import { type MyOrder, type Offer, type OpenedOrderLink, type PlacedOrder } from '@opos/contract'
import { appDb } from '@opos/db'
import { sql } from 'drizzle-orm'
import postgres from 'postgres'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { STAND_IN_TOKEN } from '../src/modules/checkout/bot-check'
import { type FakeProvider } from '../src/modules/payments/fake-provider'
import { PROVIDER_MODULES } from '../src/modules/payments/payment-providers'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { type OrderDesk, orderDesk } from './order-desk'
import { ProbeModule } from './probe'
import { countingProxy, POOL_MAX } from './round-trips'
import {
  addAddOn,
  addConsent,
  addCustomField,
  addDiscountCode,
  addEdition,
  addEditionAccess,
  addMerchandiseItem,
  addOrder,
  addOrderLinkWithToken,
  addOrg,
  addQrCode,
  aQrCode,
  attachOrder,
  addTicketType,
  addVerificationLinkWithToken,
  closeShop,
  closeTenantDb,
  connectFake,
  deleteCreatedTenants,
  makeShopReady,
  member,
  type Member,
  offerWith,
  openShop,
  setCatalogSettings,
  startTesting,
  tenantWithHead,
} from './tenants'

// What a request waits for before and around its handler, in round trips to the database. A
// deployed environment's database is tens of milliseconds away, so each one is felt: a change
// that adds one fails here and says so on purpose, and test/setup.ts fails a statement sent
// described first, which costs one more wherever it runs.

let app: NestExpressApplication
let proxy: Awaited<ReturnType<typeof countingProxy>>
let tenant: Awaited<ReturnType<typeof tenantWithHead>>
let edition: string
let org: Member

beforeAll(async () => {
  proxy = await countingProxy()
  app = await createApp(
    {
      DATABASE_URL: proxy.through(process.env.DATABASE_URL!),
      DATABASE_GLOBAL_URL: proxy.through(process.env.DATABASE_GLOBAL_URL!),
      DATABASE_POOL_MAX: POOL_MAX,
    },
    [ProbeModule],
  )
  await app.listen(0, '127.0.0.1')
  tenant = await tenantWithHead()
  edition = await addEdition(tenant.id)
  org = await member()
  const membership = await addOrg(tenant.id, org)
  await addEditionAccess(tenant.id, membership, edition, { program: 'write' })
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
  await proxy.close()
})

const as = (who: Member) => {
  const signed = (test: request.Test) =>
    test.use(session(who.token)).set('X-Tenant-Slug', tenant.slug)
  return {
    get: (path: string) => signed(request(app.getHttpServer()).get(path)).expect(200),
    put: (path: string) => signed(request(app.getHttpServer()).put(path)).send({}).expect(200),
  }
}

describe('the round trips of a request', () => {
  // What opens a tenant transaction does not wait for its own answers: the tenant context, the
  // suspension and, behind a requirement, the write lock, the membership and the edition access
  // travel together, and the server runs them in that order.

  it('a tenant read: 5 with its one statement', async () => {
    // The account beside the tenant by its slug, BEGIN, what opens the transaction, the handler's
    // statement, COMMIT.
    expect(await proxy.roundTrips(() => as(tenant.head).get('/probe/editions'))).toBe(5)
  })

  it('an edition read: 4, the edition access in what opens the transaction', async () => {
    expect(await proxy.roundTrips(() => as(org).get(`/probe/editions/${edition}`))).toBe(4)
  })

  it('an edition write: 7, checked in a transaction of its own and again under the lock', async () => {
    // The account beside the tenant, then the check (BEGIN, what opens it, COMMIT), then the
    // write's own transaction, the same with the tenant's write lock in what opens it. What opens
    // the write's own transaction is too long for one write of postgres.js, and goes in one round
    // trip only with Nagle's algorithm off.
    expect(await proxy.roundTrips(() => as(org).put(`/probe/editions/${edition}`))).toBe(7)
  })

  it('a transaction opened for a tenant found by its slug: 6 with its one statement', async () => {
    // The account, the tenant, then BEGIN, what opens the transaction, the handler's statement,
    // COMMIT.
    expect(await proxy.roundTrips(() => as(org).get(`/probe/with-tenant/${tenant.slug}`))).toBe(6)
  })
})

describe('the round trips of the shop', () => {
  let offer: string
  let shop: string
  let cart: object
  let ticketType: string
  let room: string

  beforeAll(async () => {
    shop = await addEdition(tenant.id, { slug: 'shop', isPublished: true })
    const { terms } = await makeShopReady(tenant.id, shop)
    await openShop(tenant.id, shop)
    // Something of every part of the offer, and more than one ticket type, so that a read made
    // for each row or each part shows.
    ticketType = await addTicketType(tenant.id, shop, {
      perks: ['A badge'],
      supporterPrices: [20000],
    })
    await addTicketType(tenant.id, shop, { name: 'Another ticket type', capacity: 10 })
    await addAddOn(tenant.id, shop, { kind: 'limited', capacity: 10 })
    await addMerchandiseItem(tenant.id, shop, { sized: true, pictures: 1, stock: 5 })
    await addConsent(tenant.id, shop, { documentId: terms.id })
    await addCustomField(tenant.id, shop)
    await addOrder(tenant.id, shop, { holds: true, ticketTypeId: ticketType })
    // What a cart takes with the ticket, with enough of each for every run of a count.
    room = await addAddOn(tenant.id, shop, { name: 'Room', amountMinor: 3000 })
    const pin = await addMerchandiseItem(tenant.id, shop, { name: 'Pin', stock: 1000 })
    await offerWith(tenant.id, shop, ticketType, { addOnIds: [room], itemIds: [pin.id] })
    // A code that lowers each kind of line, so that each of its lists is read.
    await addDiscountCode(tenant.id, shop, {
      code: 'a-code',
      usageLimit: 1000,
      ticketTypeIds: [ticketType],
      addOnIds: [room],
      itemIds: [pin.id],
    })
    cart = {
      ticket: { ticketTypeId: ticketType },
      addOnIds: [room],
      items: [{ variantId: pin.variantId, quantity: 2 }],
    }
    offer = `/public/tenants/${tenant.slug}/editions/shop/shop`
  })

  const read = () => request(app.getHttpServer()).get(offer).expect(200)

  it('the offer of an open shop: 6, its reads sent together once the edition is found', async () => {
    // The tenant by its slug, BEGIN, what opens the transaction, the edition, everything the
    // offer holds, COMMIT.
    expect(await proxy.roundTrips(read)).toBe(6)
  })

  const priced = { discountCode: 'a-code' }
  const quote = () =>
    request(app.getHttpServer())
      .post(`${offer}/quote`)
      .send({ ...cart, ...priced })
      .expect(200)

  it('the price of a cart with a discount code: 6, the code read beside the offer', async () => {
    // The tenant by its slug, BEGIN, what opens the transaction, the edition, the offer with the
    // code, its lists and its uses, COMMIT.
    expect(await proxy.roundTrips(quote)).toBe(6)
  })

  /** An order with everything an order can carry, as `send` posts it: a new one at each call. */
  const placing = async (send: (order: object) => PromiseLike<unknown>) => {
    const shown = (await read()).body as Offer
    const { totalMinor } = (await quote()).body as { totalMinor: number }
    return async () =>
      send({
        cart,
        ...priced,
        holderName: 'Ada',
        ageBand: 'adult',
        consents: shown.consents.map(({ id, documentVersionId }) => ({
          consentId: id,
          documentVersionId,
        })),
        customFieldAnswers: shown.customFields.map(({ id }) => ({ fieldId: id, answer: 'Yes' })),
        providerConsentAccepted: true,
        expectedTotalMinor: totalMinor,
        placementKey: randomUUID(),
        botCheckToken: STAND_IN_TOKEN,
      })
  }
  /** A visitor's order, under an address of its own: one address holds only so many unpaid orders. */
  const visitors = () =>
    placing((order) => {
      const email = `${randomUUID().slice(0, 8)}@example.test`
      return request(app.getHttpServer())
        .post(`${offer}/orders`)
        .send({ ...order, email, emailConfirmation: email })
        .expect(201)
    })

  it('a placed order with a ticket, an add-on, merchandise and a discount code: 8', async () => {
    // The tenant by its slug, BEGIN, what opens the transaction, the edition; then every lock
    // the order takes with the offer, the code and the buyer's unpaid orders read under them;
    // the order's row; its lines, answers and consents; COMMIT.
    expect(await proxy.roundTrips(await visitors())).toBe(8)
  })

  it('takes the locks of an order in their one order, each before what is read under it', async () => {
    const statements = await proxy.statements(await visitors())
    const place = (pattern: RegExp) => {
      const at = statements.findIndex((statement) => pattern.test(statement))
      expect(at, String(pattern)).toBeGreaterThan(-1)
      return at
    }
    const steps = [
      /^begin/,
      /set_config\('app\.tenant_id'/,
      /^select "suspended_at" from "tenants"/,
      /from "editions" where /,
      // The placement key, and the order it placed before.
      /pg_advisory_xact_lock\(/,
      /from "orders" where .*"placement_key_hash" = /,
      // The limits: the ticket type, the add-ons, the variants.
      /from "ticket_types" where .* for update/,
      /from "add_ons" where .* for update/,
      /from "merchandise_variants" where .* for update/,
      // The offer, which counts what orders hold of them.
      /from "edition_shops"/,
      /sum\("order_lines"\."quantity"\)/,
      // The discount code, then its terms and its uses.
      /from "discount_codes" where .* for update/,
      /^select "id", "tenant_id", .* from "discount_codes" where /,
      /^select count\(\*\) from "orders" where .*"discount_code_id"/,
      // The buyer's orders awaiting payment and free tickets, counted under a lock of their own.
      /^select \(count\(\*\) filter \(where "status" = 'awaiting-payment'\)\)::int, \(count\(\*\) filter \(where "free_ticket" and "holds"\)\)::int from "orders" where /,
      // The provider account, kept as it is, and the order.
      /pg_advisory_xact_lock_shared\(/,
      /insert into "orders"/,
      /insert into "order_lines"/,
    ].map(place)
    expect(steps).toEqual([...new Set(steps)].sort((a, b) => a - b))
    // Nothing is read between the edition and the limits but the placement key: the six
    // statements from the edition on are the ones named above, one right after the other.
    expect(steps.slice(3, 9)).toEqual(steps.slice(3, 9).map((_, n) => steps[3]! + n))
    // No lock but these: the last an order waits for is that of the buyer's unpaid orders,
    // taken right before they are counted.
    const locks = statements.flatMap((statement, at) =>
      /pg_advisory_xact_lock\(| for update/.test(statement) ? at : [],
    )
    expect(locks).toEqual([
      steps[4],
      // The order the key placed before, were there one: none here, so nothing is locked.
      steps[5],
      steps[6],
      steps[7],
      steps[8],
      steps[11],
      steps[14]! - 1,
    ])
  })

  /** Where the locks of a run are among its statements, each named by what it locks. */
  const locksOf = (statements: string[]) =>
    statements.flatMap((statement) => {
      const row = / from "(\w+)"(?: inner join "\w+" on [^)]*)? where .* for (update|share)/.exec(
        statement,
      )
      if (row) return `${row[1]} for ${row[2]}`
      return /pg_advisory_xact_lock(_shared)?\(/.exec(statement)?.[0] ?? []
    })

  it('locks the order a checkout sent again placed before, behind its key and before any limit', async () => {
    // A checkout sent again writes its order's row, for the new result token: as every change
    // of an order, it locks that row before the limits of what the order holds.
    const order = (await (await placing((sent) => Promise.resolve(sent)))()) as object
    const email = `${randomUUID().slice(0, 8)}@example.test`
    const send = () =>
      request(app.getHttpServer())
        .post(`${offer}/orders`)
        .send({ ...order, email, emailConfirmation: email })
        .expect(201)
    const placed = (await send()).body as { orderId: string }

    const statements = await proxy.statements(send)

    expect(locksOf(statements)).toEqual([
      'pg_advisory_xact_lock(',
      'orders for update',
      'ticket_types for update',
      'add_ons for update',
      'merchandise_variants for update',
      'discount_codes for update',
      'pg_advisory_xact_lock(',
    ])
    expect((await send()).body).toMatchObject({ orderId: placed.orderId })
  })

  /** A buyer with a paid order of their own on a QR code: an order is added to once. */
  const withPaidOrder = async () => {
    const buyer = await member()
    const first = await addOrder(tenant.id, shop, {
      status: 'paid',
      email: buyer.email.toLowerCase(),
      ticketTypeId: ticketType,
    })
    await attachOrder(tenant.id, shop, first.id, buyer.id)
    await addQrCode(tenant.id, shop, first.id, aQrCode())
    return { buyer, first }
  }
  const more = (buyer: Member, path: string) =>
    request(app.getHttpServer())
      .post(`/editions/${shop}/shop/${path}`)
      .use(session(buyer.token))
      .set('X-Tenant-Slug', tenant.slug)
  /** A "Buy more" order of a buyer of its own at each call, with the room. */
  const adding = async () => {
    const shown = (await read()).body as Offer
    return async () => {
      const { buyer, first } = await withPaidOrder()
      return more(buyer, 'orders')
        .send({
          cart: { ticket: null, addOnIds: [room] },
          holderName: 'Ada',
          ageBand: null,
          consents: shown.consents.map(({ id, documentVersionId }) => ({
            consentId: id,
            documentVersionId,
          })),
          providerConsentAccepted: true,
          expectedTotalMinor: 3000,
          extendsOrderId: first.id,
          placementKey: randomUUID(),
          botCheckToken: STAND_IN_TOKEN,
        })
        .expect(201)
    }
  }

  it('the price of what "Buy more" adds: 6, the order added to read beside the offer', async () => {
    // The account beside the tenant, BEGIN, what opens the transaction, the published edition,
    // the offer with the account's order and what was bought on its QR code, COMMIT.
    const { buyer, first } = await withPaidOrder()
    const price = () =>
      more(buyer, 'quote')
        .send({ ticket: null, addOnIds: [room], extendsOrderId: first.id })
        .expect(200)
    // The room is sold with the ticket type of the order added to alone.
    expect((await price()).body).toMatchObject({ totalMinor: 3000, lines: [{ kind: 'add_on' }] })
    expect(await proxy.roundTrips(price)).toBe(6)
  })

  it('a "Buy more" order: 8, as any order', async () => {
    expect(await proxy.roundTrips(await adding())).toBe(8)
  })

  it('locks the order a "Buy more" order adds to after the placement key and before any limit', async () => {
    const statements = await proxy.statements(await adding())
    expect(locksOf(statements)).toEqual([
      'pg_advisory_xact_lock(',
      // The order the key placed before, were there one, then the order added to.
      'orders for update',
      'orders for update',
      'add_ons for update',
      // The buyer's unpaid orders, then the provider account kept as it is.
      'pg_advisory_xact_lock(',
      'pg_advisory_xact_lock_shared(',
    ])
    // What was bought on the order's QR code is read right behind the lock of its row and the
    // locks of the limits: once they are held, and with no wait for their answer. An add-on of
    // the cart another order on the code took meanwhile is committed by then.
    const locked = statements.findIndex((statement) =>
      / from "orders" inner join "order_accounts" .* for update/.test(statement),
    )
    expect(locked).toBeGreaterThan(-1)
    expect(statements[locked + 1]).toMatch(/ from "add_ons" where .* for update/)
    expect(statements[locked + 2]).toMatch(/^with "paid" as /)
  })

  it('shares the lock of a tested shop before any other lock of a test order, and counts no unpaid order', async () => {
    const tested = await tenantWithHead()
    const testedEdition = await addEdition(tested.id, { isPublished: true })
    await makeShopReady(tested.id, testedEdition)
    await connectFake(tested.id, 'demo-test', 'test')
    await startTesting(tested.id, testedEdition)
    const standard = await addTicketType(tested.id, testedEdition)
    const tester = await member()
    await addEditionAccess(tested.id, await addOrg(tested.id, tester), testedEdition, {
      tickets: 'read',
    })
    const order = () =>
      request(app.getHttpServer())
        .post(`/editions/${testedEdition}/shop/orders`)
        .use(session(tester.token))
        .set('X-Tenant-Slug', tested.slug)
        .send({
          cart: { ticket: { ticketTypeId: standard } },
          holderName: 'Ada',
          ageBand: 'adult',
          providerConsentAccepted: true,
          expectedTotalMinor: 10000,
          placementKey: randomUUID(),
          botCheckToken: STAND_IN_TOKEN,
        })
        .expect(201)

    expect(locksOf(await proxy.statements(order))).toEqual([
      'edition_shops for share',
      'pg_advisory_xact_lock(',
      'orders for update',
      'ticket_types for update',
      'pg_advisory_xact_lock_shared(',
    ])
  })

  it('the preview of a shop for its orgs: 6, the same reads behind whether it is being tested', async () => {
    // The account beside the tenant, BEGIN, what opens the transaction, whether the shop is
    // being tested, everything the offer holds with the moments it changes at, COMMIT.
    const previewer = await member()
    await addEditionAccess(tenant.id, await addOrg(tenant.id, previewer), shop, { tickets: 'read' })
    expect(await proxy.roundTrips(() => as(previewer).get(`/editions/${shop}/preview/shop`))).toBe(
      6,
    )
  })

  it('a shop opened by its verification link: 7, the link read before what it opens', async () => {
    // The tenant of the link, BEGIN, what opens the transaction, the link with its edition and
    // its convention, the convention's logo and link preview, the offer, the parts of the page and
    // the way to the venue, sent together and waited for as long as the longest of them, which
    // reads its sections and then its rows, COMMIT.
    // A link opens nothing while its shop is open: the shop is closed for it.
    await closeShop(shop)
    try {
      const token = await addVerificationLinkWithToken(tenant.id, shop)
      const open = () =>
        request(app.getHttpServer())
          .post('/public/shop-verification/open')
          .send({ token })
          .expect(200)
      expect(await proxy.roundTrips(open)).toBe(7)
    } finally {
      await openShop(tenant.id, shop)
    }
  })

  it('the offer of a closed shop: 6 as of an open one, for all it shows nothing', async () => {
    await closeShop(shop)
    try {
      expect(await proxy.roundTrips(read)).toBe(6)
    } finally {
      await openShop(tenant.id, shop)
    }
  })
  describe('of an account', () => {
    const signed = (who: Member, path: string) =>
      request(app.getHttpServer())
        .post(`/editions/${shop}/shop/${path}`)
        .use(session(who.token))
        .set('X-Tenant-Slug', tenant.slug)

    const price = (who: Member) => () =>
      signed(who, 'quote')
        .send({ ...cart, ...priced })
        .expect(200)

    it('the price of its cart with a discount code: 6, with nothing of a test read for a buyer', async () => {
      // The account beside the tenant, BEGIN, what opens the transaction, the published
      // edition, the offer with the code, COMMIT.
      expect(await proxy.roundTrips(price(await member()))).toBe(6)
    })

    it('the price of the cart of an org of the edition: 6, what a test asks sent with the edition', async () => {
      // The same, with whether the shop is being tested and the org's access to the edition
      // read beside the published edition.
      const tester = await member()
      await addEditionAccess(tenant.id, await addOrg(tenant.id, tester), shop, { tickets: 'read' })
      expect(await proxy.roundTrips(price(tester))).toBe(6)
    })

    it('its placed order: 8, as a visitor has it', async () => {
      // The account beside the tenant, BEGIN, what opens the transaction, the published
      // edition; the locks with what is read under them; the order's row; its lines, answers
      // and consents with the account it is on; COMMIT. An account of its own for each order:
      // one account holds only so many unpaid orders.
      const place = await placing(async (order) =>
        signed(await member(), 'orders')
          .send(order)
          .expect(201),
      )
      expect(await proxy.roundTrips(place)).toBe(8)
    })
  })
})

describe("the round trips of a buyer's orders", () => {
  let d: OrderDesk
  let buyer: Member
  let first: PlacedOrder
  let workshop: string
  let shirt: Awaited<ReturnType<typeof addMerchandiseItem>>

  const as = (who: Member) => ({
    order: async (body: object) =>
      (
        await request(app.getHttpServer())
          .post(`/editions/${d.edition}/shop/orders`)
          .use(session(who.token))
          .set('X-Tenant-Slug', d.t.slug)
          .send({
            holderName: 'Ada',
            ageBand: null,
            providerConsentAccepted: true,
            botCheckToken: STAND_IN_TOKEN,
            ...body,
          })
          .expect(201)
      ).body as PlacedOrder,
    orders: () =>
      request(app.getHttpServer())
        .get('/orders/mine')
        .use(session(who.token))
        .set('X-Tenant-Slug', d.t.slug)
        .expect(200),
  })
  const ticket = (d: OrderDesk) => ({ ticket: { ticketTypeId: d.standard } })

  beforeAll(async () => {
    d = await orderDesk(app)
    workshop = await addAddOn(d.t.id, d.edition, { name: 'Workshop', amountMinor: 4000 })
    shirt = await addMerchandiseItem(d.t.id, d.edition, { name: 'Shirt', sized: true, stock: 50 })
    await offerWith(d.t.id, d.edition, d.standard, { addOnIds: [workshop], itemIds: [shirt.id] })
    await setCatalogSettings(d.t.id, d.edition, { pickupInformation: 'At the desk in hall A.' })
    // Three orders of one buyer, so that a read made for each order shows: a paid one with a
    // ticket and a shirt of a size, a paid "Buy more" order on its QR code, and one more that
    // still awaits its payment.
    buyer = await member()
    first = await as(buyer).order({
      cart: { ...ticket(d), items: [{ variantId: shirt.variantId, quantity: 2 }] },
      ageBand: 'adult',
      expectedTotalMinor: 20000,
    })
    await d.pay(first)
    const more = { ticket: null }
    await d.pay(
      await as(buyer).order({
        cart: { ...more, addOnIds: [workshop] },
        expectedTotalMinor: 4000,
        extendsOrderId: first.orderId,
      }),
    )
    await as(buyer).order({
      cart: { ...more, items: [{ variantId: shirt.variantId, quantity: 1 }] },
      expectedTotalMinor: 5000,
      extendsOrderId: first.orderId,
    })
  })

  it('the orders of an account: 5, however many it has', async () => {
    // The account beside the tenant, BEGIN, what opens the transaction, the orders with their
    // lines, QR codes, pick-up information and what was bought on each code, COMMIT.
    const listed = (await as(buyer).orders()).body as MyOrder[]
    const onCode = { ticketTypeId: d.standard, addOnIds: [workshop], itemIds: [shirt.id] }
    const told = (order: MyOrder) => ({
      status: order.status,
      lines: order.lines.map((line) => [line.kind, line.name, line.quantity, ...line.variant]),
      bought: order.bought,
      pickupInformation: order.pickupInformation,
    })
    // The newest first, each with what is its own.
    expect(listed.map(told)).toEqual([
      {
        status: 'awaiting-payment',
        lines: [['merchandise', 'Shirt', 1, 'M']],
        bought: null,
        pickupInformation: null,
      },
      {
        status: 'paid',
        lines: [['add_on', 'Workshop', 1]],
        bought: onCode,
        pickupInformation: null,
      },
      {
        status: 'paid',
        lines: [
          ['ticket', 'Standard', 1],
          ['merchandise', 'Shirt', 2, 'M'],
        ],
        bought: onCode,
        pickupInformation: 'At the desk in hall A.',
      },
    ])
    expect(listed[0]!.qrCode).toBeNull()
    expect(listed[1]!.qrCode).toMatch(/^[A-Z2-7]{32}$/)
    expect(listed[2]!.qrCode).toBe(listed[1]!.qrCode)
    expect(await proxy.roundTrips(() => as(buyer).orders())).toBe(5)

    const other = await member()
    await d.pay(
      await as(other).order({ cart: ticket(d), ageBand: 'adult', expectedTotalMinor: 10000 }),
    )
    expect(await proxy.roundTrips(() => as(other).orders())).toBe(5)
  })

  it('sends the list of the orders first, before anything shown of each', async () => {
    // What is shown of an order is decided by the list: every read behind it sees at least what
    // it saw, so a payment that lands meanwhile is shown with its QR code or not yet at all.
    const statements = await proxy.statements(() => as(buyer).orders())
    const at = (pattern: RegExp) => {
      const found = statements.findIndex((statement) => pattern.test(statement))
      expect(found, `${String(pattern)} in ${statements.join('\n')}`).toBeGreaterThan(-1)
      return found
    }
    const list = at(/ from "orders" inner join "order_accounts" .* inner join "editions" /)
    // Right behind what opens the transaction, the account's membership the last of it.
    expect(statements[list - 1]).toMatch(/ from "tenant_memberships" /)
    const shown = [
      / from "order_lines" inner join "orders" /,
      / from "merchandise_variant_values" /,
      /"order_qr_codes"\."code" from "order_qr_code_orders" /,
      / from "edition_shops" /,
      /^with "paid" as /,
      / from "shop_sellers" /,
      / from "edition_documents" /,
      / from "edition_document_versions" /,
    ].map(at)
    expect(Math.min(...shown)).toBe(list + 1)
  })

  it('an order opened by its link: 5, everything of it read by the hash of the token', async () => {
    // The tenant of the link, BEGIN, what opens the transaction, the link with its order, the
    // lines, the QR code and the pick-up information, COMMIT.
    const token = await addOrderLinkWithToken(d.t.id, d.edition, first.orderId)
    const open = () =>
      request(app.getHttpServer()).post('/public/order-links/open').send({ token }).expect(200)
    expect((await open()).body as OpenedOrderLink).toMatchObject({
      state: 'valid',
      order: {
        number: first.number,
        status: 'paid',
        qrCode: expect.stringMatching(/^[A-Z2-7]{32}$/) as string,
        pickupInformation: 'At the desk in hall A.',
        lines: [
          { kind: 'ticket', name: 'Standard', quantity: 1, handedOutAt: null },
          { kind: 'merchandise', name: 'Shirt', variant: ['M'], quantity: 2, handedOutAt: null },
        ],
      },
    })
    expect(await proxy.roundTrips(open)).toBe(5)
  })
})

describe('the round trips of paying for an order', () => {
  let d: OrderDesk

  beforeAll(async () => {
    d = await orderDesk(app)
  })

  /**
   * Sends, at each call, the notification of an attempt paid at the fake provider: `count`
   * of them, made before anything is counted.
   */
  const notifications = async (count: number) => {
    const fake = app.get<Map<string, FakeProvider>>(PROVIDER_MODULES).get('fake')!
    const paid: { orderId: string; attemptId: string; body: unknown }[] = []
    for (let n = 0; n < count; n += 1) {
      const order = await d.place({ email: `${randomUUID().slice(0, 8)}@example.test` })
      const attemptId = await d.start(order)
      paid.push({ orderId: order.orderId, attemptId, body: await fake.pay(attemptId) })
    }
    return () => {
      const { orderId, attemptId, body } = paid.shift()!
      notified.push(orderId)
      return request(app.getHttpServer())
        .post(`/payments/fake/notifications/${attemptId}`)
        .send(body as object)
        .expect(200)
    }
  }
  /** The orders `notifications` sent a notification of, in turn. */
  const notified: string[] = []

  it('the result page a buyer polls: 5, the order and its attempts read together', async () => {
    // The tenant by its slug, BEGIN, what opens the transaction, the order with its attempts,
    // COMMIT.
    const order = await d.place()
    // A try that failed, whose reason the page shows from the attempts read with the order.
    const attemptId = await d.start(order)
    const fake = app.get<Map<string, FakeProvider>>(PROVIDER_MODULES).get('fake')!
    await request(app.getHttpServer())
      .post(`/payments/fake/notifications/${attemptId}/additional`)
      .send(await fake.fail(attemptId, 'no-funds'))
      .expect(200)
    const poll = () =>
      request(app.getHttpServer())
        .get(`/public/tenants/${d.t.slug}/orders/${order.orderId}/result`)
        .set('x-result-token', order.resultToken)
        .expect(200)
    expect((await poll()).body).toMatchObject({
      number: order.number,
      status: 'awaiting-payment',
      failureReason: 'insufficient-funds',
    })
    expect(await proxy.roundTrips(poll)).toBe(5)
  })

  it("an account's payment attempt: 19, its order read with everything paying it needs", async () => {
    // The account beside the tenant; the route's own check (BEGIN, what opens it, COMMIT); the
    // order with the account's tie to it, the provider account and the earlier attempts (BEGIN,
    // what opens it, the reads, COMMIT); the order locked and judged again with the tie, and the
    // attempt written (BEGIN, what opens it, the reads, the attempt, COMMIT). The fake provider
    // keeps what it was asked in the database, in six more: a real provider is asked over HTTP.
    // A new order of the account for each run, so that each start is a first one.
    const buyer = await member()
    const start = async () => {
      const order = await addOrder(d.t.id, d.edition, {
        email: buyer.email.toLowerCase(),
        ticketTypeId: d.standard,
      })
      await attachOrder(d.t.id, d.edition, order.id, buyer.id)
      return request(app.getHttpServer())
        .post(`/editions/${d.edition}/orders/${order.id}/payment-attempts`)
        .use(session(buyer.token))
        .set('X-Tenant-Slug', d.t.slug)
        .expect(201)
    }
    expect((await start()).body).toMatchObject({
      redirectUrl: expect.stringMatching(/\/payments\/fake\/pay\//) as string,
    })
    expect(await proxy.roundTrips(start)).toBe(19)
  })

  it('the notification of a payment that pays its order: 15, each of its three steps read at once', async () => {
    // The attempt's tenant; the signature judged (BEGIN, what opens it, the attempt with its
    // order and account, COMMIT); the payment decided under the order's lock (BEGIN, what opens
    // it, the locks with the attempt read under them, COMMIT); the provider's settling, outside
    // every transaction; the outcome written (BEGIN, what opens it, the same reads, the attempt
    // and the order changed with what the order's QR code and account need, the QR code, the
    // account and the confirmation written, COMMIT).
    notified.length = 0
    expect(await proxy.roundTrips(await notifications(16))).toBe(15)
    // Each order notified is paid, carries its QR code and has its confirmation queued.
    const carried = new Set((await d.stored('order_qr_code_orders')).map((row) => row.order_id))
    for (const orderId of notified) {
      expect(await d.order(orderId)).toMatchObject({ status: 'paid', holds: true })
      expect(carried.has(orderId)).toBe(true)
      expect((await d.emails(orderId)).map(([kind]) => kind)).toEqual(['order-confirmation'])
    }
    expect(notified.length).toBeGreaterThanOrEqual(3)
  })

  it('reads an attempt under the lock of its order, taken before that of the order it adds to', async () => {
    const statements = await proxy.statements(await notifications(2))
    // The three transactions of a notification, each from its BEGIN: the signature judged,
    // then the two steps of the confirmation.
    const opened = statements.flatMap((statement, at) => (statement === 'begin' ? at : []))
    expect(opened).toHaveLength(3)
    for (const begin of opened.slice(1)) {
      const at = (pattern: RegExp) =>
        statements.findIndex((statement, n) => n > begin && pattern.test(statement))
      const order = at(/ from "orders" inner join "editions" .* for update of "orders"/)
      const added = at(/ from "orders" inner join "orders" "first" .* for update of "first"/)
      // The attempt's own read, not one of the reads that name the order by it.
      const attempt = at(/^select (?:(?! from ).)* from "payment_attempts" where /)
      expect([order, added, attempt].every((n) => n > begin)).toBe(true)
      expect(order).toBeLessThan(added)
      expect(added).toBeLessThan(attempt)
    }
  })
})

describe('the count itself', () => {
  it('counts statements sent together once, and statements awaited in turn each', async () => {
    const sql = postgres(proxy.through(process.env.DATABASE_URL!), { max: 1, onnotice: () => {} })
    try {
      const one = () => sql`select 1 as one`
      const inTurn = async () => {
        await one()
        await one()
        await one()
      }
      expect(await proxy.roundTrips(inTurn)).toBe(3)
      expect(await proxy.roundTrips(() => Promise.all([one(), one(), one()]))).toBe(1)
    } finally {
      await sql.end()
    }
  })

  it('names the statements in the order sent, each by its text every time it runs', async () => {
    const db = appDb(proxy.through(process.env.DATABASE_URL!), { max: 1 })
    try {
      const run = () =>
        db.transaction((tx) =>
          Promise.all([
            tx.execute(sql`select ${1}::int as first`),
            tx.execute(sql`select ${2}::int as second`),
            tx.execute(sql`select ${3}::int as first`),
          ]),
        )
      expect(await proxy.statements(run)).toEqual([
        'begin',
        'select $1::int as first',
        'select $1::int as second',
        'select $1::int as first',
        'commit',
      ])
    } finally {
      await db.$client.end()
    }
  })

  it('counts a batch too long for one write once', async () => {
    // postgres.js writes what it holds once that is over a kilobyte, and the rest behind it. The
    // kernel would keep the second write back until the first is acknowledged, were Nagle's
    // algorithm left on: a round trip more for every long batch.
    const db = appDb(proxy.through(process.env.DATABASE_URL!), { max: 1 })
    try {
      const long = 'x'.repeat(60)
      const batch = () =>
        db.transaction((tx) =>
          Promise.all(Array.from({ length: 40 }, () => tx.execute(sql`select ${long}::text`))),
        )
      // BEGIN, the batch, COMMIT.
      expect(await proxy.roundTrips(batch)).toBe(3)
    } finally {
      await db.$client.end()
    }
  })

  it('counts two pools that wait together once, and one after the other each', async () => {
    const pool = () =>
      postgres(proxy.through(process.env.DATABASE_URL!), { max: 1, onnotice: () => {} })
    const [first, second] = [pool(), pool()]
    try {
      const one = (sql: postgres.Sql) => sql`select 1 as one`
      const inTurn = async () => {
        await one(first)
        await one(second)
      }
      expect(await proxy.roundTrips(inTurn)).toBe(2)
      expect(await proxy.roundTrips(() => Promise.all([one(first), one(second)]))).toBe(1)
    } finally {
      await Promise.all([first.end(), second.end()])
    }
  })
})

describe('the database the count reaches', () => {
  /** A server on a port of its own that stands in for Postgres, and counts who reached it. */
  async function standIn() {
    let reached = 0
    const server = createServer((socket) => {
      reached += 1
      socket.destroy()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return {
      port: (server.address() as AddressInfo).port,
      reached: () => reached,
      close: () => new Promise((resolve) => server.close(resolve)),
    }
  }

  it('is the one on PGPORT, as postgres.js takes it, for a URL that names no port', async () => {
    const database = await standIn()
    vi.stubEnv('PGPORT', String(database.port))
    const portless = new URL(process.env.DATABASE_URL!)
    portless.hostname = '127.0.0.1'
    portless.port = ''
    const counting = await countingProxy(portless.toString())
    const client = connect(Number(new URL(counting.through(portless.toString())).port), '127.0.0.1')
    client.on('error', () => {})
    try {
      await vi.waitFor(() => expect(database.reached()).toBe(1))
    } finally {
      client.destroy()
      await counting.close()
      await database.close()
      vi.unstubAllEnvs()
    }
  })

  it("is the one on the URL's own port, whatever PGPORT says", async () => {
    // The URL names the port the database is on, before PGPORT names another.
    const own = new URL(process.env.DATABASE_URL!)
    own.port ||= process.env.PGPORT || '5432'
    const database = await standIn()
    vi.stubEnv('PGPORT', String(database.port))
    const counting = await countingProxy(own.toString())
    const sql = postgres(counting.through(own.toString()), {
      max: 1,
      onnotice: () => {},
    })
    try {
      expect(await sql`select 1 as one`).toEqual([{ one: 1 }])
      expect(database.reached()).toBe(0)
    } finally {
      await sql.end()
      await counting.close()
      await database.close()
      vi.unstubAllEnvs()
    }
  })
})
