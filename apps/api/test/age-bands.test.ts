import { type NestExpressApplication } from '@nestjs/platform-express'
import { type EditionShop, type Offer, type OrderDetail, type TicketType } from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { STAND_IN_TOKEN } from '../src/modules/checkout/bot-check'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { type OrderDesk, orderDesk } from './order-desk'
import {
  addEdition,
  addMerchandiseItem,
  addTicketType,
  closeTenantDb,
  deleteCreatedTenants,
  type Member,
  openTransaction,
  setAgeBand,
  setCatalogSettings,
  storedRows,
  tenantWithHead,
} from './tenants'
import { lockTenantWrites, untilBlocked } from './write-races'

// What an edition says of an age band and the senior band
// (docs/specs/0026-age-band-messages-and-blocks.md): a message for each band, a block that sells
// the band no ticket, and the shop that follows them. Which permission each route needs is
// checked in route-requirements.test.ts; these cover what the routes do.

type Tenant = Awaited<ReturnType<typeof tenantWithHead>>
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

let app: NestExpressApplication
let b: Tenant
let editionB: string

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
  b = await tenantWithHead()
  editionB = await addEdition(b.id)
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const call = (
  who: Member,
  method: Method,
  path: string,
  body: object | undefined,
  slug: string,
) => {
  const agent = request(app.getHttpServer())
  const req = agent[method](path).use(session(who.token)).set('X-Tenant-Slug', slug)
  return body ? req.send(body) : req
}

/** A tenant of its own with one edition, so that a test changes nothing another reads. */
async function convention() {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id)
  const as = (method: Method, path: string, body?: object) =>
    call(t.head, method, `/editions/${edition}${path}`, body, t.slug)
  const shop = async () => (await as('get', '/shop').expect(200)).body as EditionShop
  const settings = (body: object) => as('patch', '/shop', body)
  return { t, edition, as, shop, settings }
}

const ages = { teenFromAge: 13, adultFromAge: 18 }
const unset = { blocked: false, message: null }
const ticketType = (res: { body: unknown }) => res.body as TicketType

const standard = {
  name: 'Standard',
  saleStartsAt: '2027-01-01T00:00:00.000Z',
  saleEndsAt: '2027-06-01T00:00:00.000Z',
  ageBands: ['teen', 'adult'],
}

describe('the settings of the age bands of an edition', () => {
  it('start with every band unblocked and without a message, and with no senior age', async () => {
    const c = await convention()

    expect(await c.shop()).toMatchObject({
      ageBands: null,
      ageBandSettings: { child: unset, teen: unset, adult: unset, senior: unset },
    })
    expect(await storedRows('edition_age_bands', c.t.id)).toEqual([])
  })

  it('set a senior age above the adult age, and clear it', async () => {
    const c = await convention()

    const set = await c.settings({ ageBands: { ...ages, seniorFromAge: 65 } }).expect(200)
    expect(set.body).toMatchObject({ ageBands: { ...ages, seniorFromAge: 65 } })
    expect((await c.shop()).ageBands).toEqual({ ...ages, seniorFromAge: 65 })

    // Left out, there is no senior band.
    const cleared = await c.settings({ ageBands: ages }).expect(200)
    expect(cleared.body).toMatchObject({ ageBands: { ...ages, seniorFromAge: null } })
  })

  it.each([
    ['a senior no older than an adult', { ...ages, seniorFromAge: 18 }],
    ['a senior younger than an adult', { ...ages, seniorFromAge: 17 }],
    ['a senior older than 150', { ...ages, seniorFromAge: 151 }],
    ['a senior age that is no whole number', { ...ages, seniorFromAge: 64.5 }],
  ])('refuse %s', async (_, ageBands) => {
    const c = await convention()

    const res = await c.settings({ ageBands }).expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid' })
    expect(await storedRows('edition_shops', c.t.id)).toEqual([])
  })

  it('set the message and the block of a band, a band at a time, and leave the others', async () => {
    const c = await convention()

    const res = await c
      .settings({
        ageBandSettings: {
          child: { blocked: true, message: ' Children enter free. ' },
          teen: { blocked: false, message: 'Bring the guardian’s consent.' },
        },
      })
      .expect(200)

    expect(res.body).toMatchObject({
      ageBandSettings: {
        child: { blocked: true, message: 'Children enter free.' },
        teen: { blocked: false, message: 'Bring the guardian’s consent.' },
        adult: unset,
        senior: unset,
      },
    })
    expect(await storedRows('edition_age_bands', c.t.id)).toMatchObject([
      { band: 'child', blocked: true, message: 'Children enter free.' },
      { band: 'teen', blocked: false, message: 'Bring the guardian’s consent.' },
    ])

    // A change of another band, and of another setting of the shop, leaves them as they are.
    await c.settings({
      ageBandSettings: { senior: { blocked: false, message: 'Take the free ticket.' } },
    })
    await c.settings({ merchOnlyEnabled: true })
    expect((await c.shop()).ageBandSettings).toEqual({
      child: { blocked: true, message: 'Children enter free.' },
      teen: { blocked: false, message: 'Bring the guardian’s consent.' },
      adult: unset,
      senior: { blocked: false, message: 'Take the free ticket.' },
    })
  })

  it('change a band that is set, and delete the row of a band whose block and message are cleared', async () => {
    const c = await convention()
    await c.settings({ ageBandSettings: { teen: { blocked: true, message: 'No.' } } }).expect(200)

    await c
      .settings({ ageBandSettings: { teen: { blocked: false, message: 'Bring consent.' } } })
      .expect(200)
    expect(await storedRows('edition_age_bands', c.t.id)).toMatchObject([
      { band: 'teen', blocked: false, message: 'Bring consent.' },
    ])

    const cleared = await c.settings({ ageBandSettings: { teen: unset } }).expect(200)
    expect(cleared.body).toMatchObject({ ageBandSettings: { teen: unset } })
    expect(await storedRows('edition_age_bands', c.t.id)).toEqual([])
  })

  it.each([
    ['a blocked band without a message', { child: { blocked: true, message: null } }],
    ['a blocked band with a blank message', { child: { blocked: true, message: ' ' } }],
    ['a blank message', { teen: { blocked: false, message: ' ' } }],
    ['a message over 1000 characters', { teen: { blocked: false, message: 'm'.repeat(1001) } }],
    ['a band no one knows', { elder: { blocked: false, message: null } }],
    ['a block that is a word', { child: { blocked: 'yes', message: 'x' } }],
  ])('refuse %s', async (_, ageBandSettings) => {
    const c = await convention()

    const res = await c.settings({ ageBandSettings }).expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid' })
    expect(await storedRows('edition_age_bands', c.t.id)).toEqual([])
  })

  // A5: blocking a band some ticket types allow is refused naming them; the hidden ones count.
  it('refuse a block of a band some ticket types allow, naming them, hidden ones too', async () => {
    const c = await convention()
    await addTicketType(c.t.id, c.edition, { name: 'Weekend', ageBands: ['child', 'adult'] })
    await addTicketType(c.t.id, c.edition, { name: 'Ghost', ageBands: ['child'], hidden: true })
    await addTicketType(c.t.id, c.edition, { name: 'Adults', ageBands: ['adult'] })

    const res = await c
      .settings({ ageBandSettings: { child: { blocked: true, message: 'Free entry.' } } })
      .expect(409)

    expect(res.body).toMatchObject({
      code: 'shop.age-band-allowed',
      params: { band: 'child', count: 2, ticketTypes: 'Weekend, Ghost' },
    })
    expect(await storedRows('edition_age_bands', c.t.id)).toEqual([])
  })

  // RLS keeps a convention's editions together: only the edition the path names is read.
  it('block a band that only another edition of the convention allows', async () => {
    const c = await convention()
    const sibling = await addEdition(c.t.id)
    await addTicketType(c.t.id, sibling, { name: 'Sibling', ageBands: ['child'] })

    await c.settings({ ageBandSettings: { child: { blocked: true, message: 'No.' } } }).expect(200)
  })

  it("clear a band and leave another edition's setting of it", async () => {
    const c = await convention()
    const sibling = await addEdition(c.t.id)
    await setAgeBand(c.t.id, sibling, 'teen', { message: 'Sibling.', blocked: true })
    await c
      .settings({ ageBandSettings: { teen: { blocked: false, message: 'Mine.' } } })
      .expect(200)

    await c.settings({ ageBandSettings: { teen: unset } }).expect(200)

    expect(await storedRows('edition_age_bands', c.t.id)).toMatchObject([
      { edition_id: sibling, band: 'teen', blocked: true, message: 'Sibling.' },
    ])
  })

  it('refuse the whole change when one of its blocks is refused', async () => {
    const c = await convention()
    await addTicketType(c.t.id, c.edition, { name: 'Weekend', ageBands: ['teen'] })

    await c
      .settings({
        merchOnlyEnabled: true,
        ageBandSettings: {
          child: { blocked: true, message: 'Free.' },
          teen: { blocked: true, message: 'No.' },
        },
      })
      .expect(409)

    expect(await storedRows('edition_age_bands', c.t.id)).toEqual([])
    expect((await c.shop()).merchOnlyEnabled).toBe(false)
  })

  it('block a band once no ticket type allows it, and keep a message on a band they allow', async () => {
    const c = await convention()
    const weekend = ticketType(
      await c
        .as('post', '/ticket-types', { ...standard, ageBands: ['child', 'adult'] })
        .expect(201),
    )
    // A message alone is no block: the band stays on sale.
    await c
      .settings({ ageBandSettings: { child: { blocked: false, message: 'Free entry.' } } })
      .expect(200)
    await c
      .settings({ ageBandSettings: { child: { blocked: true, message: 'Free entry.' } } })
      .expect(409)

    await c.as('patch', `/ticket-types/${weekend.id}`, { ageBands: ['adult'] }).expect(200)
    await c
      .settings({ ageBandSettings: { child: { blocked: true, message: 'Free entry.' } } })
      .expect(200)

    expect((await c.shop()).ageBandSettings.child).toEqual({
      blocked: true,
      message: 'Free entry.',
    })
  })

  it("answer 404 for another convention's edition and write nothing there", async () => {
    const c = await convention()

    const res = await call(
      c.t.head,
      'patch',
      `/editions/${editionB}/shop`,
      {
        ageBands: { ...ages, seniorFromAge: 65 },
        ageBandSettings: { child: { blocked: true, message: 'Mine now.' } },
      },
      c.t.slug,
    )

    expect(res.status).toBe(404)
    expect(await storedRows('edition_age_bands', b.id)).toEqual([])
    expect(await storedRows('edition_shops', b.id)).toEqual([])
  })
})

describe('the ticket types of an edition with a blocked age band', () => {
  const block = (c: Awaited<ReturnType<typeof convention>>, band = 'child') =>
    c
      .settings({ ageBandSettings: { [band]: { blocked: true, message: 'No tickets.' } } })
      .expect(200)

  it('are not added allowing the band', async () => {
    const c = await convention()
    await block(c)

    const res = await c
      .as('post', '/ticket-types', { ...standard, ageBands: ['child', 'adult'] })
      .expect(409)

    expect(res.body).toMatchObject({ code: 'catalog.age-band-blocked', params: { bands: 'child' } })
    expect(await storedRows('ticket_types', c.t.id)).toEqual([])
    await c.as('post', '/ticket-types', standard).expect(201)
  })

  it('are not changed to allow it, whatever else changes with it', async () => {
    const c = await convention()
    const made = ticketType(await c.as('post', '/ticket-types', standard).expect(201))
    await block(c, 'child')

    const res = await c
      .as('patch', `/ticket-types/${made.id}`, { name: 'Renamed', ageBands: ['child', 'adult'] })
      .expect(409)

    expect(res.body).toMatchObject({ code: 'catalog.age-band-blocked', params: { bands: 'child' } })
    expect((await c.as('get', '/ticket-types').expect(200)).body as TicketType[]).toMatchObject([
      { name: 'Standard', ageBands: ['teen', 'adult'] },
    ])
  })

  it('name every blocked band they would allow', async () => {
    const c = await convention()
    await block(c, 'child')
    await block(c, 'senior')

    const res = await c
      .as('post', '/ticket-types', { ...standard, ageBands: ['child', 'adult', 'senior'] })
      .expect(409)

    expect(res.body).toMatchObject({
      code: 'catalog.age-band-blocked',
      params: { bands: 'child, senior' },
    })
  })

  it('change in what they leave to the band, and unblocking lets the band be allowed again', async () => {
    const c = await convention()
    const made = ticketType(await c.as('post', '/ticket-types', standard).expect(201))
    await block(c)
    await c.as('patch', `/ticket-types/${made.id}`, { name: 'Renamed' }).expect(200)

    await c
      .settings({ ageBandSettings: { child: { blocked: false, message: 'No tickets.' } } })
      .expect(200)

    const res = await c
      .as('patch', `/ticket-types/${made.id}`, { ageBands: ['child', 'adult'] })
      .expect(200)
    expect(ticketType(res).ageBands).toEqual(['child', 'adult'])
  })

  it('allow the senior band, stored apart from the adult band', async () => {
    const c = await convention()

    const res = await c
      .as('post', '/ticket-types', { ...standard, ageBands: ['senior', 'adult'] })
      .expect(201)

    expect(ticketType(res).ageBands).toEqual(['adult', 'senior'])
    expect(await storedRows('ticket_types', c.t.id)).toMatchObject([
      { allows_adult: true, allows_senior: true, allows_teen: false, allows_child: false },
    ])
    const only = await c
      .as('post', '/ticket-types', { ...standard, ageBands: ['senior'] })
      .expect(201)
    expect(ticketType(only).ageBands).toEqual(['senior'])
    const adult = await c
      .as('post', '/ticket-types', { ...standard, ageBands: ['adult'] })
      .expect(201)
    expect(await storedRows('ticket_types', c.t.id)).toMatchObject([
      { allows_senior: true },
      { allows_senior: true, allows_adult: false },
      { allows_senior: false, id: ticketType(adult).id },
    ])
  })

  it("are another convention's to leave alone: its block stops no ticket type of this one", async () => {
    const c = await convention()
    const other = await convention()
    await block(other)

    await c.as('post', '/ticket-types', { ...standard, ageBands: ['child'] }).expect(201)
  })

  it('are added allowing a band another edition of the convention blocks', async () => {
    const c = await convention()
    const sibling = await addEdition(c.t.id)
    await setAgeBand(c.t.id, sibling, 'child', { message: 'No.', blocked: true })

    await c.as('post', '/ticket-types', { ...standard, ageBands: ['child'] }).expect(201)
  })
})

// docs/ARCHITECTURE.md, Invariants: a block and a change of a ticket type each wait for the
// tenant's write lock in the database, which a request on another replica of the API may hold,
// and read what that request committed. The lock is held here on a connection of its own.
describe('a block and a ticket type changed on another replica', () => {
  it('block a band only once the change of a ticket type commits, and refuse it then', async () => {
    const c = await convention()
    const weekend = await addTicketType(c.t.id, c.edition, { name: 'Weekend', ageBands: ['adult'] })
    const holder = await openTransaction()
    await lockTenantWrites(holder.sql, c.t)
    await holder.sql`update ticket_types set allows_child = true where id = ${weekend}`

    const blocking = c
      .settings({ ageBandSettings: { child: { blocked: true, message: 'No.' } } })
      .then((res) => res)
    const waited = await untilBlocked(holder.sql, blocking, 'writeLock')
    await holder.commit()

    expect(waited).toBe(true)
    const res = await blocking
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({
      code: 'shop.age-band-allowed',
      params: { band: 'child', count: 1, ticketTypes: 'Weekend' },
    })
    expect(await storedRows('edition_age_bands', c.t.id)).toEqual([])
  })

  it('add a ticket type only once the block of its band commits, and refuse it then', async () => {
    const c = await convention()
    const holder = await openTransaction()
    await lockTenantWrites(holder.sql, c.t)
    await holder.sql`
      insert into edition_age_bands (tenant_id, edition_id, band, blocked, message)
      values (${c.t.id}, ${c.edition}, 'child', true, 'No.')
    `

    const adding = c
      .as('post', '/ticket-types', { ...standard, ageBands: ['child', 'adult'] })
      .then((res) => res)
    const waited = await untilBlocked(holder.sql, adding, 'writeLock')
    await holder.commit()

    expect(waited).toBe(true)
    const res = await adding
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ code: 'catalog.age-band-blocked', params: { bands: 'child' } })
    expect(await storedRows('ticket_types', c.t.id)).toEqual([])
  })

  it('change a ticket type to allow a band only once its block commits, and refuse it then', async () => {
    const c = await convention()
    const weekend = await addTicketType(c.t.id, c.edition, { name: 'Weekend', ageBands: ['adult'] })
    const holder = await openTransaction()
    await lockTenantWrites(holder.sql, c.t)
    await holder.sql`
      insert into edition_age_bands (tenant_id, edition_id, band, blocked, message)
      values (${c.t.id}, ${c.edition}, 'child', true, 'No.')
    `

    const changing = c
      .as('patch', `/ticket-types/${weekend}`, { ageBands: ['child', 'adult'] })
      .then((res) => res)
    const waited = await untilBlocked(holder.sql, changing, 'writeLock')
    await holder.commit()

    expect(waited).toBe(true)
    const res = await changing
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ code: 'catalog.age-band-blocked', params: { bands: 'child' } })
    expect(await storedRows('ticket_types', c.t.id)).toMatchObject([
      { allows_child: false, allows_adult: true },
    ])
  })
})

/** A convention with an open shop, a ticket type for every band and the ages set. */
async function selling(settings: Parameters<typeof setCatalogSettings>[2] = {}) {
  const d = await orderDesk(app)
  await setCatalogSettings(d.t.id, d.edition, { ...ages, seniorFromAge: 65, ...settings })
  const offer = async () =>
    (
      await request(app.getHttpServer())
        .get(`/public/tenants/${d.t.slug}/editions/${d.slug}/shop`)
        .expect(200)
    ).body as Offer
  return { d, offer }
}

describe('the public shop of an edition with age band settings', () => {
  it('tells the ages with the senior age, and the setting of every band', async () => {
    const { d, offer } = await selling()
    await setAgeBand(d.t.id, d.edition, 'child', { message: 'Children enter free.', blocked: true })
    await setAgeBand(d.t.id, d.edition, 'senior', { message: 'Take the free ticket.' })

    expect(await offer()).toMatchObject({
      ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
      ageBandSettings: {
        child: { blocked: true, message: 'Children enter free.' },
        teen: unset,
        adult: unset,
        senior: { blocked: false, message: 'Take the free ticket.' },
      },
    })
  })

  it('tells no senior age while the edition sets none, and every band unset while nothing is set', async () => {
    const { offer } = await selling({ seniorFromAge: undefined })

    expect(await offer()).toMatchObject({
      ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null },
      ageBandSettings: { child: unset, teen: unset, adult: unset, senior: unset },
    })
  })

  // A closed shop tells no ages, nor any band's setting: a block and its message may be a draft.
  it('tells every band unset while the shop is closed', async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id, { slug: 'closed', isPublished: true })
    await setCatalogSettings(t.id, edition, { ...ages, seniorFromAge: 65 })
    await setAgeBand(t.id, edition, 'child', { message: 'Draft: children free.', blocked: true })
    await setAgeBand(t.id, edition, 'senior', { message: 'Draft: seniors free.' })

    const res = await request(app.getHttpServer())
      .get(`/public/tenants/${t.slug}/editions/closed/shop`)
      .expect(200)

    expect(res.body).toMatchObject({
      open: false,
      ageBands: null,
      ageBandSettings: { child: unset, teen: unset, adult: unset, senior: unset },
    })
    expect(JSON.stringify(res.body)).not.toMatch(/Draft/)
  })

  it("never tells another edition's or convention's setting", async () => {
    const { d, offer } = await selling()
    const sibling = await addEdition(d.t.id)
    await setAgeBand(d.t.id, sibling, 'teen', { message: 'Sibling only.', blocked: true })
    await setAgeBand(b.id, editionB, 'adult', { message: 'Elsewhere.', blocked: true })

    expect(JSON.stringify(await offer())).not.toMatch(/Sibling only|Elsewhere/)
  })

  it("carry the ticket type's senior band", async () => {
    const { d, offer } = await selling()
    const free = await addTicketType(d.t.id, d.edition, {
      name: 'Senior',
      ageBands: ['senior'],
      amountMinor: 0,
    })

    const seen = (await offer()).ticketTypes
    expect(seen.find((type) => type.id === free)).toMatchObject({
      ageBands: ['senior'],
      priceMinor: 0,
    })
    expect(seen.find((type) => type.id === d.standard)!.ageBands).toEqual([
      'child',
      'teen',
      'adult',
      'senior',
    ])
  })
})

describe('placing an order for an age band', () => {
  const sale = (d: OrderDesk, changes: Record<string, unknown> = {}) => ({
    reason: 'desk',
    cart: { ticket: { ticketTypeId: d.standard } },
    ageBand: 'adult',
    ...changes,
  })
  /** What a visitor sends, as the order desk sends it. */
  const visitor = (d: OrderDesk, ageBand: string, changes: Record<string, unknown> = {}) =>
    request(app.getHttpServer())
      .post(`/public/tenants/${d.t.slug}/editions/${d.slug}/shop/orders`)
      .send({
        cart: { ticket: { ticketTypeId: d.standard } },
        holderName: 'Ada',
        ageBand,
        email: 'buyer@example.test',
        emailConfirmation: 'buyer@example.test',
        providerConsentAccepted: true,
        expectedTotalMinor: 10000,
        botCheckToken: STAND_IN_TOKEN,
        guardianConsentAcknowledged: ageBand === 'teen',
        ...changes,
      })

  it('places a senior where the edition sets a senior age and the ticket type allows the band', async () => {
    const { d } = await selling()

    const paid = await d.place({ ageBand: 'senior' })

    expect((await d.order(paid.orderId)).age_band).toBe('senior')
  })

  it('refuses a senior while the edition sets no senior age', async () => {
    const { d } = await selling({ seniorFromAge: undefined })

    const res = await d
      .as(d.t.head, 'post', '/orders/manual', sale(d, { ageBand: 'senior' }))
      .expect(400)
    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'ageBand' } })
    const placed = await visitor(d, 'senior').expect(400)
    expect(placed.body).toMatchObject({ code: 'request.invalid', params: { field: 'ageBand' } })
    expect(await d.stored('orders')).toEqual([])
  })

  it('refuses a senior on a ticket type that does not allow the band, and allows it on one that does', async () => {
    const { d } = await selling()
    const adults = await addTicketType(d.t.id, d.edition, { name: 'Adults', ageBands: ['adult'] })
    const seniors = await addTicketType(d.t.id, d.edition, {
      name: 'Seniors',
      ageBands: ['senior'],
    })

    const refused = await visitor(d, 'senior', {
      cart: { ticket: { ticketTypeId: adults } },
    }).expect(400)
    expect(refused.body).toMatchObject({ code: 'request.invalid', params: { field: 'ageBand' } })
    await visitor(d, 'adult', { cart: { ticket: { ticketTypeId: seniors } } }).expect(400)
    await visitor(d, 'senior', { cart: { ticket: { ticketTypeId: seniors } } }).expect(201)
  })

  it('has no guardian rule for a senior', async () => {
    const { d } = await selling()

    await visitor(d, 'senior', { guardianConsentAcknowledged: false }).expect(201)
    const order = (await d.stored('orders'))[0]!
    expect(order).toMatchObject({ age_band: 'senior', guardian_consent_acknowledged_at: null })
  })

  // A7: the API refuses an order for a blocked band, whichever ticket type it names.
  it.each([
    ['a ticket type that allows the band', 'child'],
    ['a ticket type that does not', 'senior'],
  ])('refuses an order for a blocked band on %s', async (_, band) => {
    const { d } = await selling()
    const only = await addTicketType(d.t.id, d.edition, { name: 'Teens', ageBands: ['teen'] })
    // The block is written past the API, as a ticket type that was allowed before it would be.
    await setAgeBand(d.t.id, d.edition, band as 'child', { message: 'No tickets.', blocked: true })

    for (const ticketTypeId of [d.standard, only]) {
      const res = await visitor(d, band, { cart: { ticket: { ticketTypeId } } }).expect(409)
      expect(res.body).toMatchObject({ code: 'checkout.age-band-blocked', params: { band } })
    }
    expect(await d.stored('orders')).toEqual([])
  })

  // A4: the shop sells a blocked band no ticket, not even a free one.
  it('refuses a free order for a blocked band', async () => {
    const { d } = await selling()
    await setAgeBand(d.t.id, d.edition, 'child', { message: 'No tickets.', blocked: true })

    const res = await d
      .as(
        d.t.head,
        'post',
        '/orders/manual',
        sale(d, { reason: 'complimentary', ageBand: 'child' }),
      )
      .expect(409)

    expect(res.body).toMatchObject({ code: 'checkout.age-band-blocked', params: { band: 'child' } })
    await d
      .as(
        d.t.head,
        'post',
        '/orders/manual',
        sale(d, { reason: 'complimentary', ageBand: 'adult' }),
      )
      .expect(201)
  })

  it('refuses a manual order for a blocked band', async () => {
    const { d } = await selling()
    await setAgeBand(d.t.id, d.edition, 'child', { message: 'No tickets.', blocked: true })

    const res = await d
      .as(d.t.head, 'post', '/orders/manual', sale(d, { ageBand: 'child' }))
      .expect(409)

    expect(res.body).toMatchObject({ code: 'checkout.age-band-blocked', params: { band: 'child' } })
    expect(await d.stored('orders')).toEqual([])
    await d.as(d.t.head, 'post', '/orders/manual', sale(d, { ageBand: 'adult' })).expect(201)
  })

  it('records a manual order of a senior, shown by the order page as a senior', async () => {
    const { d } = await selling()

    const res = await d
      .as(d.t.head, 'post', '/orders/manual', sale(d, { ageBand: 'senior' }))
      .expect(201)

    expect((res.body as OrderDetail).ageBand).toBe('senior')
    const read = await d.as(d.t.head, 'get', `/orders/${(res.body as OrderDetail).id}`).expect(200)
    expect((read.body as OrderDetail).ageBand).toBe('senior')
  })

  // A9: merchandise alone asks no age band, so a block never stops it.
  it('lets an order of merchandise alone through while every band is blocked', async () => {
    const { d } = await selling({ merchOnlyEnabled: true })
    const pin = await addMerchandiseItem(d.t.id, d.edition, { name: 'Pin', stock: 5 })
    for (const band of ['child', 'teen', 'adult', 'senior'] as const) {
      await setAgeBand(d.t.id, d.edition, band, { message: 'No tickets.', blocked: true })
    }

    await d
      .place({
        cart: { ticket: null, items: [{ variantId: pin.variantId, quantity: 1 }] },
        ageBand: null,
        expectedTotalMinor: 5000,
      })
      .then((order) => expect(order.orderId).toBeDefined())
  })

  // A11: an order keeps the band it was placed with.
  it('keeps the band of an order across every change of the settings', async () => {
    const { d } = await selling()
    const child = await d.place({ ageBand: 'child' })
    const senior = await d.place({ ageBand: 'senior', email: 'senior@example.test' })

    await d.head('patch', '/shop', { ageBands: { ...ages, seniorFromAge: null } }).expect(200)
    await d.head('patch', `/ticket-types/${d.standard}`, { ageBands: ['adult'] }).expect(200)
    await d
      .head('patch', '/shop', {
        ageBandSettings: {
          child: { blocked: true, message: 'No tickets.' },
          senior: { blocked: true, message: 'No tickets.' },
        },
      })
      .expect(200)
    await d
      .head('patch', '/shop', {
        ageBandSettings: { child: { blocked: false, message: 'Changed.' } },
      })
      .expect(200)

    expect((await d.order(child.orderId)).age_band).toBe('child')
    expect((await d.order(senior.orderId)).age_band).toBe('senior')
  })

  it("never lets another convention's block stop an order", async () => {
    const { d } = await selling()
    await setAgeBand(b.id, editionB, 'child', { message: 'Elsewhere.', blocked: true })

    await d.place({ ageBand: 'child' })
  })
})
