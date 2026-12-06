import { randomUUID } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import { listedEditionSchema } from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { TenantContextService } from '../src/common/als/tenant-context.service'
import { GlobalDbService } from '../src/common/database/global-db.service'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import {
  addEdition,
  addLogo,
  addOrder,
  addTicketType,
  closeShop,
  closeTenantDb,
  deleteCreatedTenants,
  openShop,
  restore,
  setPublished,
  suspend,
  tenantWithHead,
} from './tenants'

// The list of editions on the portal's home page
// (docs/specs/0014-edition-list-and-edition-page.md): the published editions of every convention
// that is not suspended, to anyone. The database is shared with the other tests and the seed, so
// each test looks for its own rows in what the list answers.

type Tenant = Awaited<ReturnType<typeof tenantWithHead>>
type Period = 'coming' | 'past'

interface Row {
  id: string
  slug: string
  name: string
  startsAt: string
  endsAt: string
  venueCity: string | null
  venueLatitude: number | null
  venueLongitude: number | null
  tenant: { slug: string; name: string; timezone: string; logo: object | null }
  ticketSales: object | null
}

let app: NestExpressApplication
let a: Tenant

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
  a = await tenantWithHead()
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const list = (query: Record<string, string | number>) =>
  request(app.getHttpServer()).get('/public/editions').query(query)

interface Page {
  editions: Row[]
  next: string | null
}

/** One page of a part of the list. */
const page = async (query: Record<string, string | number>) =>
  (await list(query).expect(200)).body as Page

/** Every row of one part of the list, read a page at a time as the home page does. */
async function all(period: Period, limit = 50, token?: string): Promise<Row[]> {
  const rows: Row[] = []
  let after: string | null = null
  do {
    const req = list({ period, limit, ...(after ? { after } : {}) })
    const res = await (token ? req.use(session(token)) : req).expect(200)
    const { editions, next } = res.body as Page
    rows.push(...editions)
    after = next
  } while (after)
  return rows
}

/** The place in a part of the list after a row, as the list itself names it. */
const placeAfter = (moment: string, id: string) => `${Date.parse(moment)}_${id}`

const of = (tenant: Tenant, rows: Row[]) => rows.filter((row) => row.tenant.slug === tenant.slug)

const fromNow = (ms: number) => new Date(Date.now() + ms).toISOString()
const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

/** A published edition of the tenant, with its slug as its name. */
async function published(tenant: Tenant, values: Parameters<typeof addEdition>[1] = {}) {
  const slug = randomUUID().slice(0, 8)
  const id = await addEdition(tenant.id, { slug, isPublished: true, ...values })
  return { id, slug }
}

describe('the list of editions', () => {
  it('answers a row with what the home page shows of it, and nothing else', async () => {
    const t = await tenantWithHead()
    const logo = await addLogo(t.id, 400, 200)
    const startsAt = fromNow(30 * DAY)
    const endsAt = fromNow(32 * DAY)
    const edition = await published(t, {
      startsAt,
      endsAt,
      venueCity: 'Poznań',
      venuePoint: { latitude: 52.4064, longitude: 16.9252 },
    })

    const [row] = of(t, await all('coming'))

    expect(row).toEqual({
      id: edition.id,
      slug: edition.slug,
      name: edition.slug,
      startsAt,
      endsAt,
      venueCity: 'Poznań',
      venueLatitude: 52.4064,
      venueLongitude: 16.9252,
      tenant: {
        slug: t.slug,
        name: `Tenant ${t.slug}`,
        timezone: 'Europe/Warsaw',
        logo,
      },
      // An edition whose shop was never opened sells nothing yet.
      ticketSales: { state: 'not-yet' },
    })
    expect(Object.keys(row!).sort()).toEqual(Object.keys(listedEditionSchema.shape).sort())
  })

  // docs/specs/0003-catalog.md, T2: a ticket type's price at a moment is its tier's.
  // SENSITIVE: the hidden ticket type and the unopened shop of this test guard the cross-tenant
  // read of ticket sales; see the note above the tests that call listedTicketSales below.
  it('says of a coming edition from what price its tickets sell, or where their sales stand, and nothing of a past one', async () => {
    const t = await tenantWithHead()
    const coming = { startsAt: fromNow(10 * DAY), endsAt: fromNow(11 * DAY) }
    const selling = await published(t, coming)
    await openShop(t.id, selling.id)
    await addTicketType(t.id, selling.id, { amountMinor: 12000 })
    await addTicketType(t.id, selling.id, { amountMinor: 6000 })
    await addTicketType(t.id, selling.id, { amountMinor: 1000, hidden: true })
    const free = await published(t, coming)
    await openShop(t.id, free.id)
    await addTicketType(t.id, free.id, { amountMinor: 0 })
    const unopened = await published(t, coming)
    await addTicketType(t.id, unopened.id, { amountMinor: 12000 })
    const soldOut = await published(t, coming)
    await openShop(t.id, soldOut.id)
    const last = await addTicketType(t.id, soldOut.id, { amountMinor: 12000, capacity: 1 })
    await addOrder(t.id, soldOut.id, { ticketTypeId: last, holds: true })
    const over = await published(t, coming)
    await openShop(t.id, over.id)
    await addTicketType(t.id, over.id, { amountMinor: 12000, saleEndsAt: fromNow(-DAY) })
    const past = await published(t, { startsAt: fromNow(-3 * DAY), endsAt: fromNow(-2 * DAY) })
    await openShop(t.id, past.id)
    await addTicketType(t.id, past.id, { amountMinor: 12000 })

    const rows = of(t, await all('coming'))
    const sales = (id: string) => rows.find((row) => row.id === id)?.ticketSales

    expect(sales(selling.id)).toEqual({ state: 'on-sale', fromMinor: 6000, toMinor: 12000 })
    expect(sales(free.id)).toEqual({ state: 'on-sale', fromMinor: 0, toMinor: 0 })
    expect(sales(unopened.id)).toEqual({ state: 'not-yet' })
    expect(sales(soldOut.id)).toEqual({ state: 'sold-out' })
    expect(sales(over.id)).toEqual({ state: 'closed' })
    expect(of(t, await all('past')).map((row) => row.ticketSales)).toEqual([null])
  })

  // SENSITIVE: the tests from here to the end of the ones that call listedTicketSales guard the one
  // read that crosses tenants into what a tenant sells and what its orders hold, past row security
  // (docs/ARCHITECTURE.md, Tenant isolation;
  // docs/adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md). A mistake there lets a
  // tenant's commercial data out for every convention at once.
  // - Never loosen, skip or delete one of them, and never change what one expects, to make a
  //   change pass: a test that fails here says the change widens the exception.
  // - Stop and tell the user so, plainly, before anything else; go on only after a clear yes to
  //   that very change, which also gets a decision record superseding 0112.
  // - Adding a test that pins the read further is always welcome.

  // The sales of every edition of a page are told from one read across tenants, so the home page
  // waits for no tenant's transaction, and from the same rows as the shop's offer, so a card says
  // what the shop says now.
  it("reads the sales across tenants, opening no tenant's transaction, and shows a change at once", async () => {
    const t = await tenantWithHead()
    const edition = await published(t, { startsAt: fromNow(10 * DAY), endsAt: fromNow(11 * DAY) })
    await openShop(t.id, edition.id)
    await addTicketType(t.id, edition.id, { amountMinor: 12000 })
    const sales = async () =>
      of(t, await all('coming')).find((row) => row.id === edition.id)?.ticketSales

    const opened = vi.spyOn(app.get(TenantContextService), 'withTenant')
    try {
      expect(await sales()).toEqual({ state: 'on-sale', fromMinor: 12000, toMinor: 12000 })
      await addTicketType(t.id, edition.id, { amountMinor: 6000 })
      expect(await sales()).toEqual({ state: 'on-sale', fromMinor: 6000, toMinor: 12000 })
      expect(opened).not.toHaveBeenCalled()
    } finally {
      opened.mockRestore()
    }
  })

  // SENSITIVE, as above: a join of the read that mixed two editions or two tenants would tell one
  // convention's sales from another's rows.
  it('tells the sales of each edition from its own ticket types and the places its own orders hold', async () => {
    const [t, other] = [await tenantWithHead(), await tenantWithHead()]
    const coming = { startsAt: fromNow(10 * DAY), endsAt: fromNow(11 * DAY) }
    const [mine, sibling, theirs] = [
      await published(t, coming),
      await published(t, coming),
      await published(other, coming),
    ]
    for (const [tenant, edition, amountMinor] of [
      [t, mine, 5000],
      [t, sibling, 7000],
      [other, theirs, 9000],
    ] as const) {
      await openShop(tenant.id, edition.id)
      const last = await addTicketType(tenant.id, edition.id, { amountMinor, capacity: 1 })
      // The sibling's and the other convention's last places are held; this edition's order
      // holds none.
      await addOrder(tenant.id, edition.id, { ticketTypeId: last, holds: edition !== mine })
    }

    const rows = await all('coming')
    const sales = (id: string) => rows.find((row) => row.id === id)?.ticketSales

    expect(sales(mine.id)).toEqual({ state: 'on-sale', fromMinor: 5000, toMinor: 5000 })
    expect(sales(sibling.id)).toEqual({ state: 'sold-out' })
    expect(sales(theirs.id)).toEqual({ state: 'sold-out' })
  })

  it('prices a ticket type at the tier in force and tells one shown before its sale window as to come', async () => {
    const t = await tenantWithHead()
    const coming = { startsAt: fromNow(10 * DAY), endsAt: fromNow(11 * DAY) }
    const tiered = await published(t, coming)
    await openShop(t.id, tiered.id)
    await addTicketType(t.id, tiered.id, {
      tiers: [
        { amountMinor: 8000, startsAt: fromNow(-DAY), endsAt: fromNow(DAY) },
        { amountMinor: 9000, startsAt: fromNow(DAY), endsAt: fromNow(5 * DAY) },
      ],
    })
    const later = await published(t, coming)
    await openShop(t.id, later.id)
    await addTicketType(t.id, later.id, {
      amountMinor: 3000,
      saleStartsAt: fromNow(DAY),
      shownOutsideSaleWindow: true,
    })

    const rows = of(t, await all('coming'))
    const sales = (id: string) => rows.find((row) => row.id === id)?.ticketSales

    expect(sales(tiered.id)).toEqual({ state: 'on-sale', fromMinor: 8000, toMinor: 8000 })
    expect(sales(later.id)).toEqual({ state: 'not-yet' })
  })

  // SENSITIVE, as above, and the most of all: these two tests pin what the read itself may read,
  // whoever calls it and whatever it is asked for. The first holds its bound, publication and no
  // suspension; the second holds the exact shape of what it answers, so a column added to the
  // read fails it. Neither is ever changed to fit the code: the code is changed to fit them, or
  // the user says a clear yes to widening the exception, with a decision record.
  it('reads the sales of published editions of conventions that are not suspended alone, whatever it is asked for', async () => {
    const [t, gone] = [await tenantWithHead(), await tenantWithHead()]
    const coming = { startsAt: fromNow(10 * DAY), endsAt: fromNow(11 * DAY) }
    const listed = await published(t, coming)
    const draft = await addEdition(t.id, coming)
    const suspended = await published(gone, coming)
    for (const [tenant, edition] of [
      [t, listed.id],
      [t, draft],
      [gone, suspended.id],
    ] as const) {
      await openShop(tenant.id, edition)
      await addTicketType(tenant.id, edition, { amountMinor: 12000 })
    }
    const read = (ids: string[]) => app.get(GlobalDbService).listedTicketSales(ids)

    await suspend(gone.id)
    try {
      const sales = await read([listed.id, draft, suspended.id, randomUUID()])
      expect([...sales.keys()]).toEqual([listed.id])
    } finally {
      await restore(gone.id)
    }
    expect(await read([])).toEqual(new Map())
  })

  it('reads of a ticket type what its state depends on alone, none that is hidden and none of a closed shop', async () => {
    const t = await tenantWithHead()
    const coming = { startsAt: fromNow(10 * DAY), endsAt: fromNow(11 * DAY) }
    const open = await published(t, coming)
    await openShop(t.id, open.id)
    const saleStartsAt = fromNow(-DAY)
    const saleEndsAt = fromNow(DAY)
    const shown = await addTicketType(t.id, open.id, {
      name: 'A name the list never reads',
      amountMinor: 12000,
      capacity: 3,
      saleStartsAt,
      saleEndsAt,
      supporterPrices: [20000],
      perks: ['A perk the list never reads'],
    })
    await addTicketType(t.id, open.id, { amountMinor: 1000, hidden: true })
    await addOrder(t.id, open.id, { ticketTypeId: shown, holds: true })
    await addOrder(t.id, open.id, { ticketTypeId: shown, holds: false })
    const closed = await published(t, coming)
    await addTicketType(t.id, closed.id, { amountMinor: 12000 })
    // A shop closed again holds its row, and its ticket types are no more read than before.
    const closedAgain = await published(t, coming)
    await openShop(t.id, closedAgain.id)
    await closeShop(closedAgain.id)
    await addTicketType(t.id, closedAgain.id, { amountMinor: 12000 })

    const sales = await app
      .get(GlobalDbService)
      .listedTicketSales([open.id, closed.id, closedAgain.id])

    expect(sales.get(open.id)).toEqual({
      open: true,
      ticketTypes: [
        {
          id: shown,
          capacity: 3,
          saleStartsAt,
          saleEndsAt,
          shownOutsideSaleWindow: false,
          tiers: [{ amountMinor: 12000, startsAt: saleStartsAt, endsAt: saleEndsAt }],
          held: 1,
        },
      ],
    })
    expect(sales.get(closed.id)).toEqual({ open: false, ticketTypes: [] })
    expect(sales.get(closedAgain.id)).toEqual({ open: false, ticketTypes: [] })
  })

  it('answers a convention with no logo and an edition with no city and no point as having none', async () => {
    const t = await tenantWithHead()
    await published(t, { startsAt: fromNow(DAY), endsAt: fromNow(2 * DAY) })

    const [row] = of(t, await all('coming'))

    expect(row).toMatchObject({
      venueCity: null,
      venueLatitude: null,
      venueLongitude: null,
      tenant: { logo: null },
    })
  })

  it('leaves out an unpublished edition, lists it once published and drops it once taken back', async () => {
    const t = await tenantWithHead()
    const id = await addEdition(t.id, { startsAt: fromNow(DAY), endsAt: fromNow(2 * DAY) })
    expect(of(t, await all('coming'))).toEqual([])
    expect(of(t, await all('past'))).toEqual([])

    await setPublished(id, true)
    expect(of(t, await all('coming')).map((row) => row.id)).toEqual([id])

    await setPublished(id, false)
    expect(of(t, await all('coming'))).toEqual([])
  })

  it('leaves out the editions of a suspended convention, and lists them again once restored', async () => {
    const t = await tenantWithHead()
    const coming = await published(t, { startsAt: fromNow(DAY), endsAt: fromNow(2 * DAY) })
    const past = await published(t, { startsAt: fromNow(-3 * DAY), endsAt: fromNow(-2 * DAY) })

    await suspend(t.id)
    try {
      expect(of(t, await all('coming'))).toEqual([])
      expect(of(t, await all('past'))).toEqual([])
    } finally {
      await restore(t.id)
    }

    expect(of(t, await all('coming')).map((row) => row.id)).toEqual([coming.id])
    expect(of(t, await all('past')).map((row) => row.id)).toEqual([past.id])
  })

  it('leaves out an edition with an open shop once its convention is suspended', async () => {
    const t = await tenantWithHead()
    const coming = await published(t, { startsAt: fromNow(DAY), endsAt: fromNow(2 * DAY) })
    await openShop(t.id, coming.id)
    await addTicketType(t.id, coming.id, { amountMinor: 12000 })
    expect(of(t, await all('coming')).map((row) => row.id)).toEqual([coming.id])

    await suspend(t.id)
    try {
      expect(of(t, await all('coming'))).toEqual([])
    } finally {
      await restore(t.id)
    }
    expect(of(t, await all('coming')).map((row) => row.id)).toEqual([coming.id])
  })

  it('counts an edition under way and one about to end as coming, and one just ended as past', async () => {
    const t = await tenantWithHead()
    const underWay = await published(t, { startsAt: fromNow(-DAY), endsAt: fromNow(DAY) })
    const ending = await published(t, { startsAt: fromNow(-2 * DAY), endsAt: fromNow(MINUTE) })
    const ended = await published(t, { startsAt: fromNow(-3 * DAY), endsAt: fromNow(-MINUTE) })

    const coming = of(t, await all('coming')).map((row) => row.id)
    const past = of(t, await all('past')).map((row) => row.id)

    expect(coming.sort()).toEqual([underWay.id, ending.id].sort())
    expect(past).toEqual([ended.id])
  })

  it('lists the coming editions from the one that starts soonest', async () => {
    const t = await tenantWithHead()
    const third = await published(t, { startsAt: fromNow(30 * DAY), endsAt: fromNow(31 * DAY) })
    const first = await published(t, { startsAt: fromNow(-DAY), endsAt: fromNow(40 * DAY) })
    const second = await published(t, { startsAt: fromNow(10 * DAY), endsAt: fromNow(11 * DAY) })

    const rows = of(t, await all('coming')).map((row) => row.id)

    expect(rows).toEqual([first.id, second.id, third.id])
  })

  it('lists the past editions from the one that ended last', async () => {
    const t = await tenantWithHead()
    const oldest = await published(t, { startsAt: fromNow(-40 * DAY), endsAt: fromNow(-30 * DAY) })
    const latest = await published(t, { startsAt: fromNow(-50 * DAY), endsAt: fromNow(-DAY) })
    const middle = await published(t, { startsAt: fromNow(-20 * DAY), endsAt: fromNow(-10 * DAY) })

    const rows = of(t, await all('past')).map((row) => row.id)

    expect(rows).toEqual([latest.id, middle.id, oldest.id])
  })

  it.each(['coming', 'past'] as const)(
    'continues the %s editions page after page, with no row twice and none missing',
    async (period) => {
      const t = await tenantWithHead()
      /** A day-long edition `days` ahead in the coming part, or as far behind in the past one. */
      const window = (days: number) =>
        period === 'coming'
          ? { startsAt: fromNow(days * DAY), endsAt: fromNow((days + 1) * DAY) }
          : { startsAt: fromNow(-(days + 1) * DAY), endsAt: fromNow(-days * DAY) }
      // Two editions share their moments, so the order falls back to something that never ties.
      const shared = window(5)
      const twins = await Promise.all([published(t, shared), published(t, shared)])
      const others = await Promise.all([10, 20, 30].map((days) => published(t, window(days))))

      // The other tests add and remove rows of their own meanwhile: only this tenant's compare.
      const whole = of(t, await all(period)).map((row) => row.id)
      const paged = of(t, await all(period, 2)).map((row) => row.id)

      expect(paged).toEqual(whole)
      expect(new Set(paged).size).toBe(paged.length)
      expect([...paged].sort()).toEqual([...twins, ...others].map((edition) => edition.id).sort())
    },
  )

  it('answers at most as many rows as asked for, and 20 when not asked', async () => {
    const t = await tenantWithHead()
    await Promise.all(
      Array.from({ length: 21 }, (_, n) =>
        published(t, { startsAt: fromNow((n + 1) * DAY), endsAt: fromNow((n + 2) * DAY) }),
      ),
    )

    expect((await page({ period: 'coming', limit: 3 })).editions).toHaveLength(3)
    expect((await page({ period: 'coming' })).editions).toHaveLength(20)
  })

  it('names the place the next page continues from, and none after a page that came short', async () => {
    const t = await tenantWithHead()
    // Further ahead than any other test's editions, so these two end the coming part.
    const far = (years: number) => ({
      startsAt: fromNow(years * 365 * DAY),
      endsAt: fromNow(years * 365 * DAY + DAY),
    })
    const [firstAt, lastAt] = [far(40), far(41)]
    const [first, last] = [await published(t, firstAt), await published(t, lastAt)]

    // A moment before the first of the two rather than after the last row of the others, which
    // another file may pass with an edition of its own between the two reads.
    const full = await page({
      period: 'coming',
      limit: 1,
      after: placeAfter(new Date(Date.parse(firstAt.startsAt) - 1).toISOString(), first.id),
    })
    expect(full.editions.map((row) => row.id)).toEqual([first.id])
    expect(full.next).toBe(placeAfter(full.editions[0]!.startsAt, first.id))

    const short = await page({ period: 'coming', limit: 2, after: full.next! })
    expect(short.editions.map((row) => row.id)).toEqual([last.id])
    expect(short.next).toBeNull()
  })

  it('continues from the place it was given when the row it came from is taken back meanwhile', async () => {
    const t = await tenantWithHead()
    const window = (days: number) => ({
      startsAt: fromNow(days * DAY),
      endsAt: fromNow((days + 1) * DAY),
    })
    const [one, two, three] = [
      await published(t, window(3)),
      await published(t, window(6)),
      await published(t, window(9)),
    ]
    const rows = of(t, await all('coming'))
    const second = rows.find((row) => row.id === two.id)!

    await setPublished(two.id, false)
    const rest = of(
      t,
      (await page({ period: 'coming', limit: 50, after: placeAfter(second.startsAt, two.id) }))
        .editions,
    )

    expect(rows.map((row) => row.id)).toEqual([one.id, two.id, three.id])
    expect(rest.map((row) => row.id)).toEqual([three.id])
  })

  // The place is the client's to give back, never looked up: an edition that is not listed
  // answers nothing of itself through it, not even that it is there.
  it.each([
    [
      'an unpublished edition',
      async (t: Tenant) => addEdition(t.id, { startsAt: fromNow(DAY), endsAt: fromNow(2 * DAY) }),
    ],
    [
      'an edition of a suspended convention',
      async (t: Tenant) => {
        const { id } = await published(t, { startsAt: fromNow(DAY), endsAt: fromNow(2 * DAY) })
        await suspend(t.id)
        return id
      },
    ],
  ])('answers the same after %s as after an edition that was never there', async (_, make) => {
    const t = await tenantWithHead()
    const mine = await tenantWithHead()
    await published(mine, { startsAt: fromNow(5 * DAY), endsAt: fromNow(6 * DAY) })
    const hidden = await make(t)
    const moment = fromNow(DAY)

    const [real, unknown] = await Promise.all([
      page({ period: 'coming', limit: 50, after: placeAfter(moment, hidden) }),
      page({ period: 'coming', limit: 50, after: placeAfter(moment, randomUUID()) }),
    ])

    expect(of(mine, real.editions)).toEqual(of(mine, unknown.editions))
    expect(of(mine, real.editions)).toHaveLength(1)
    expect(of(t, real.editions)).toEqual([])
  })

  it.each([
    ['no period', {}],
    ['an unknown period', { period: 'soon' }],
    ['a page of none', { period: 'past', limit: 0 }],
    ['a page of more than 50', { period: 'past', limit: 51 }],
    ['a place the list never named', { period: 'past', after: 'last' }],
    ['an edition alone as the place', { period: 'past', after: randomUUID() }],
    ['a field of its own', { period: 'past', tenant: 'convention-a' }],
  ])('refuses %s', async (_, query) => {
    const res = await list(query)

    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ code: 'request.invalid' })
  })

  it('answers the same to a visitor and to a signed-in account', async () => {
    await published(a, { startsAt: fromNow(DAY), endsAt: fromNow(2 * DAY) })

    const visitor = of(a, await all('coming'))
    const head = of(a, await all('coming', 50, a.head.token))

    expect(head).toEqual(visitor)
    expect(visitor).toHaveLength(1)
  })
})

// One page of coming editions may read many rows on the pool every tenant's public pages share:
// a process reads a few at once, and two of one client address.
describe('the coming editions read at once', () => {
  it('are two of one client address, while another address reads beside them', async () => {
    let running = 0
    let most = 0
    const ends: (() => void)[] = []
    const global = app.get(GlobalDbService)
    const read = global.listedTicketSales.bind(global)
    const spy = vi.spyOn(global, 'listedTicketSales').mockImplementation(async (ids) => {
      running++
      most = Math.max(most, running)
      await new Promise<void>((resolve) => ends.push(resolve))
      running--
      return read(ids)
    })
    const from = (ip: string) =>
      request(app.getHttpServer())
        .get('/public/editions')
        .set('X-Forwarded-For', ip)
        .query({ period: 'coming', limit: 1 })
    try {
      const answers = [1, 2, 3].map(() => from('198.51.100.7').then((res) => res.status))
      await vi.waitFor(() => expect(running).toBe(2))
      const other = from('198.51.100.8').then((res) => res.status)
      await vi.waitFor(() => expect(running).toBe(3))
      while (ends.length > 0 || running > 0) {
        ends.shift()?.()
        await new Promise((resolve) => setTimeout(resolve, 10))
      }

      expect(await Promise.all([...answers, other])).toEqual([200, 200, 200, 200])
      expect(most).toBe(3)
    } finally {
      // A failed expectation leaves no read waiting, or the app would never close.
      const release = setInterval(() => ends.shift()?.(), 5)
      await vi.waitFor(() => expect(running).toBe(0))
      clearInterval(release)
      spy.mockRestore()
    }
  })
})
