import { type NestExpressApplication } from '@nestjs/platform-express'
import { type Offer, type PreviewEdition, type PreviewOffer } from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import {
  addAddOn,
  addDiscountCode,
  addEdition,
  addEditionAccess,
  addMerchandiseItem,
  addOrder,
  addOrg,
  addPartners,
  addPartnerSection,
  addQuestions,
  addSpots,
  addTicketType,
  addTravelOptions,
  closeTenantDb,
  connectFake,
  deleteCreatedTenants,
  makeShopReady,
  member,
  type Member,
  openShop,
  setCatalogSettings,
  setPublished,
  setSellerColumn,
  startTesting,
  suspend,
  tenantWithHead,
} from './tenants'

// The orgs of an edition see it before it is published, and its shop before it opens
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md): through tenant routes of their
// own, each part under the permission that holds it in the panel. The public routes do not change.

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

type Level = 'none' | 'read' | 'write'

/**
 * A convention with an unpublished, active edition whose shop is ready but closed, with something
 * on every part of its page and in its catalog, and a published edition beside it.
 */
async function convention() {
  const t = await tenantWithHead()
  const hidden = await addEdition(t.id, { name: 'Hidden', isActive: true, startsAt: '2027-06-01' })
  const shown = await addEdition(t.id, {
    name: 'Shown',
    isPublished: true,
    startsAt: '2026-06-01',
    endsAt: '2026-06-03',
  })
  await makeShopReady(t.id, hidden)
  const ticketType = await addTicketType(t.id, hidden, { name: 'Weekend' })
  await addTicketType(t.id, hidden, { name: 'Backstage', hidden: true })
  await addAddOn(t.id, hidden, { name: 'Breakfast' })
  await addMerchandiseItem(t.id, hidden, { name: 'Mug' })
  await addDiscountCode(t.id, hidden, { code: 'early-bird' })
  await addPartners(t.id, hidden, await addPartnerSection(t.id, hidden, 'Sponsors'), 1)
  await addQuestions(t.id, hidden, 2)
  await addTravelOptions(t.id, hidden, 1)
  await addSpots(t.id, hidden, 1)
  return { t, hidden, shown, ticketType }
}

type Convention = Awaited<ReturnType<typeof convention>>

/** An org of the convention holding the given permissions, edition ones in its hidden edition. */
async function org(
  c: Convention,
  tenant: { settings?: Level; branding?: Level; shop?: Level; expired?: boolean } = {},
  edition?: { program?: Level; websiteContent?: Level; editionPage?: Level; tickets?: Level },
) {
  const who = await member()
  const id = await addOrg(c.t.id, who, tenant)
  if (edition) await addEditionAccess(c.t.id, id, c.hidden, edition)
  return who
}

const get = (path: string, slug: string, who?: Member) => {
  const req = request(app.getHttpServer()).get(path).set('X-Tenant-Slug', slug)
  return who ? req.use(session(who.token)) : req
}

const editionsOf = async (c: Convention, who: Member) =>
  (await get('/preview/editions', c.t.slug, who).expect(200)).body as PreviewEdition[]

describe('the editions an org sees', () => {
  it('are every edition to a head, published or not, with every part', async () => {
    const c = await convention()

    const editions = await editionsOf(c, c.t.head)

    expect(editions.map(({ name, isPublished, reads }) => ({ name, isPublished, reads }))).toEqual([
      { name: 'Hidden', isPublished: false, reads: { page: true, shop: true } },
      { name: 'Shown', isPublished: true, reads: { page: true, shop: true } },
    ])
  })

  it('answer the fields of a public edition, whether it is published and the parts it reads', async () => {
    const c = await convention()

    const [hidden] = await editionsOf(c, c.t.head)

    expect(Object.keys(hidden!).sort()).toEqual(
      [
        'endsAt',
        'id',
        'isActive',
        'isPublished',
        'name',
        'reads',
        'slug',
        'startsAt',
        'venueAddress',
        'venueCity',
        'venueLatitude',
        'venueLongitude',
        'venueName',
        'venueNote',
      ].sort(),
    )
    expect(hidden).toMatchObject({ id: c.hidden, isActive: true })
  })

  it('are every edition to settings read access, with none of the parts', async () => {
    const c = await convention()

    const editions = await editionsOf(c, await org(c, { settings: 'read' }))

    expect(editions.map(({ id, reads }) => ({ id, reads }))).toEqual([
      { id: c.hidden, reads: { page: false, shop: false } },
      { id: c.shown, reads: { page: false, shop: false } },
    ])
  })

  it.each([
    ['tickets', { page: false, shop: true }],
    ['editionPage', { page: true, shop: false }],
    ['websiteContent', { page: false, shop: false }],
  ] as const)(
    'are the edition an org holds %s read access to, with the parts it reads',
    async (resource, reads) => {
      const c = await convention()

      const editions = await editionsOf(c, await org(c, {}, { [resource]: 'read' }))

      expect(editions.map(({ id, reads }) => ({ id, reads }))).toEqual([{ id: c.hidden, reads }])
    },
  )

  it('are none to an org holding the programme alone, branding or the shop', async () => {
    const c = await convention()

    expect(await editionsOf(c, await org(c, {}, { program: 'write' }))).toEqual([])
    expect(await editionsOf(c, await org(c, { branding: 'write', shop: 'write' }))).toEqual([])
  })

  it('are refused to an account outside the team, an expired org and no session', async () => {
    const c = await convention()

    await get('/preview/editions', c.t.slug, await member()).expect(403)
    await get(
      '/preview/editions',
      c.t.slug,
      await org(c, { settings: 'write', expired: true }, { tickets: 'write' }),
    ).expect(403)
    await get('/preview/editions', c.t.slug).expect(401)
  })

  it('are none of a suspended convention, whose organizers learn only that it is', async () => {
    const c = await convention()
    await suspend(c.t.id)

    const res = await get('/preview/editions', c.t.slug, c.t.head).expect(403)
    expect(res.body).toMatchObject({ code: 'tenant.suspended' })
  })
})

describe("the parts of an edition's page", () => {
  const parts = ['partners', 'questions', 'getting-there'] as const

  it.each(parts)(
    '%s answer an unpublished edition as its public route answers one',
    async (part) => {
      const c = await convention()
      const preview = await get(
        `/editions/${c.hidden}/preview/${part}`,
        c.t.slug,
        await org(c, {}, { editionPage: 'read' }),
      ).expect(200)

      await setPublished(c.hidden, true)
      const editions = await request(app.getHttpServer()).get(
        `/public/tenants/${c.t.slug}/editions`,
      )
      const slug = (editions.body as { id: string; slug: string }[]).find(
        ({ id }) => id === c.hidden,
      )!.slug
      const shown = await request(app.getHttpServer())
        .get(`/public/tenants/${c.t.slug}/editions/${slug}/${part}`)
        .expect(200)

      expect(preview.body).toEqual(shown.body)
    },
  )

  it.each(parts)('%s need edition page read access', async (part) => {
    const c = await convention()

    await get(
      `/editions/${c.hidden}/preview/${part}`,
      c.t.slug,
      await org(c, { settings: 'write' }, { tickets: 'write', websiteContent: 'write' }),
    ).expect(403)
  })

  it.each(parts)('%s find no edition of another convention', async (part) => {
    const [c, other] = [await convention(), await convention()]

    await get(`/editions/${other.hidden}/preview/${part}`, c.t.slug, c.t.head).expect(404)
  })
})

describe('the offer of a shop not yet open', () => {
  const offerOf = async (c: Convention, who: Member, edition = c.hidden, query = '') =>
    (await get(`/editions/${edition}/preview/shop${query}`, c.t.slug, who).expect(200))
      .body as PreviewOffer

  it('holds the catalog as the open shop would offer it, and says the shop is not open', async () => {
    const c = await convention()

    const offer = await offerOf(c, await org(c, {}, { tickets: 'read' }))

    expect(offer.open).toBe(false)
    expect(offer.ticketTypes.map(({ id, name, state }) => ({ id, name, state }))).toEqual([
      { id: c.ticketType, name: 'Weekend', state: 'on-sale' },
    ])
    expect(offer.addOns.map(({ name }) => name)).toEqual(['Breakfast'])
    expect(offer.items.map(({ name }) => name)).toEqual(['Mug'])
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R5: its orgs see the seller as the
  // shop's buyers will, before it opens.
  it('names the seller, but not the provider, and offers no discount code', async () => {
    const c = await convention()

    const offer = await offerOf(c, await org(c, {}, { tickets: 'read' }))

    expect(offer).toMatchObject({
      seller: {
        name: 'Seller Ltd',
        address: '1 Main St',
        registrationNumber: '0000000000',
        contactEmail: 'shop@seller.test',
      },
      provider: null,
      discountCodesUsable: false,
    })
    expect(JSON.stringify(offer)).not.toMatch(/early-bird/)
  })

  it('names no seller while its details are incomplete', async () => {
    const c = await convention()
    await setSellerColumn(c.t.id, 'contact_email', null)

    expect((await offerOf(c, c.t.head)).seller).toBeNull()
  })

  it('of an open shop is the offer its buyers see, but for the discount code', async () => {
    const c = await convention()
    await setPublished(c.hidden, true)
    await openShop(c.t.id, c.hidden)
    const editions = await request(app.getHttpServer()).get(`/public/tenants/${c.t.slug}/editions`)
    const slug = (editions.body as { id: string; slug: string }[]).find(
      ({ id }) => id === c.hidden,
    )!.slug
    const shown = (
      await request(app.getHttpServer())
        .get(`/public/tenants/${c.t.slug}/editions/${slug}/shop`)
        .expect(200)
    ).body as Offer

    const { at, moments, ...offer } = await offerOf(c, c.t.head)

    expect(offer).toEqual({ ...shown, discountCodesUsable: false })
    expect(moments[0]).toBe(at)
    expect(offer.open).toBe(true)
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, O1: a shop in test mode sells to its orgs.
  it('of a shop in test mode is the one its orgs order from, through the test account', async () => {
    const c = await convention()
    await connectFake(c.t.id, 'demo-test', 'test')
    await startTesting(c.t.id, c.hidden)

    // It is ordered from now, whatever moment is asked for.
    const offer = await offerOf(c, c.t.head, c.hidden, '?at=2098-07-01T00:00:00.000Z')

    // docs/specs/0029-seller-details-on-the-shops-pages.md, R5: as the open shop will name it.
    expect(offer).toMatchObject({
      open: true,
      testing: true,
      seller: { name: 'Seller Ltd' },
      provider: { name: 'fake' },
      moments: [],
    })
    expect(Math.abs(Date.parse(offer.at) - Date.now())).toBeLessThan(60_000)
    expect(offer.ticketTypes.map(({ name }) => name)).toEqual(['Weekend'])
  })

  // docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md
  describe('at a moment', () => {
    /** An edition of the convention whose one ticket type goes on sale in 2098 at two prices. */
    async function later(c: Convention, capacity?: number) {
      const edition = await addEdition(c.t.id, {
        name: 'Later',
        startsAt: '2099-02-01',
        endsAt: '2099-02-03',
      })
      const ticketType = await addTicketType(c.t.id, edition, {
        name: 'Early',
        capacity,
        saleStartsAt: '2098-01-01T00:00:00Z',
        saleEndsAt: '2099-01-01T00:00:00Z',
        tiers: [
          { amountMinor: 8000, startsAt: '2098-01-01T00:00:00Z', endsAt: '2098-06-01T00:00:00Z' },
          { amountMinor: 9000, startsAt: '2098-06-01T00:00:00Z', endsAt: '2099-01-01T00:00:00Z' },
        ],
      })
      return { edition, ticketType }
    }
    const priced = (offer: PreviewOffer) =>
      offer.ticketTypes.map(({ name, state, priceMinor }) => [name, state, priceMinor])

    it('is, unless asked, the first one at which a ticket type is on sale', async () => {
      const c = await convention()

      const offer = await offerOf(c, c.t.head, (await later(c)).edition)

      expect(offer.at).toBe('2098-01-01T00:00:00.000Z')
      expect(offer.moments.slice(1)).toEqual([
        '2098-01-01T00:00:00.000Z',
        '2098-06-01T00:00:00.000Z',
        '2099-01-01T00:00:00.000Z',
      ])
      expect(priced(offer)).toEqual([['Early', 'on-sale', 8000]])
      expect(offer.open).toBe(false)
    })

    it('is now while a ticket type is on sale', async () => {
      const c = await convention()

      const offer = await offerOf(c, c.t.head)

      expect(offer.at).toBe(offer.moments[0])
      expect(Math.abs(Date.parse(offer.at) - Date.now())).toBeLessThan(60_000)
    })

    it('is the one asked for, with the prices and the states of then', async () => {
      const c = await convention()
      const { edition } = await later(c)

      const second = await offerOf(c, c.t.head, edition, '?at=2098-07-01T00:00:00.000Z')
      const ended = await offerOf(c, c.t.head, edition, '?at=2099-01-01T00:00:00.000Z')

      expect(second.at).toBe('2098-07-01T00:00:00.000Z')
      expect(priced(second)).toEqual([['Early', 'on-sale', 9000]])
      expect(priced(ended)).toEqual([])
    })

    it('is now for one past, as the now an address kept from a while ago names', async () => {
      const c = await convention()
      const { edition } = await later(c)

      const offer = await offerOf(c, c.t.head, edition, '?at=2020-01-01T00:00:00.000Z')

      expect(offer.at).toBe(offer.moments[0])
      expect(Math.abs(Date.parse(offer.at) - Date.now())).toBeLessThan(60_000)
      expect(offer.moments.slice(1)).toEqual([
        '2098-01-01T00:00:00.000Z',
        '2098-06-01T00:00:00.000Z',
        '2099-01-01T00:00:00.000Z',
      ])
    })

    it('counts what has been sold as it stands now, and names the pre-order deadline', async () => {
      const c = await convention()
      const { edition, ticketType } = await later(c, 1)
      await addOrder(c.t.id, edition, { ticketTypeId: ticketType })
      await setCatalogSettings(c.t.id, edition, { merchPreorderDeadline: '2098-03-01T00:00:00Z' })

      const offer = await offerOf(c, c.t.head, edition)

      expect(priced(offer)).toEqual([['Early', 'sold-out', 8000]])
      expect(offer.moments.slice(1)).toEqual([
        '2098-01-01T00:00:00.000Z',
        '2098-03-01T00:00:00.000Z',
        '2098-06-01T00:00:00.000Z',
        '2099-01-01T00:00:00.000Z',
      ])
    })

    it('is refused when it is no moment', async () => {
      const c = await convention()

      await get(`/editions/${c.hidden}/preview/shop?at=tomorrow`, c.t.slug, c.t.head).expect(400)
    })
  })

  it('needs tickets read access', async () => {
    const c = await convention()

    await get(
      `/editions/${c.hidden}/preview/shop`,
      c.t.slug,
      await org(c, { settings: 'write', shop: 'write' }, { editionPage: 'write' }),
    ).expect(403)
  })

  it('finds no edition of another convention', async () => {
    const [c, other] = [await convention(), await convention()]

    await get(`/editions/${other.hidden}/preview/shop`, c.t.slug, c.t.head).expect(404)
  })
})

describe('the public routes', () => {
  // docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, W4 and P5: what anyone reads
  // does not depend on who asks.
  it('answer an unpublished edition as unknown and a closed shop as closed, a head asking too', async () => {
    const c = await convention()
    const as = (path: string) => request(app.getHttpServer()).get(path).use(session(c.t.head.token))
    const editions = await as(`/public/tenants/${c.t.slug}/editions`).expect(200)

    expect((editions.body as { id: string }[]).map(({ id }) => id)).toEqual([c.shown])
    await as(`/public/tenants/${c.t.slug}/active-edition`).expect(404)

    await setPublished(c.hidden, true)
    const listed = await as(`/public/tenants/${c.t.slug}/editions`)
    const slug = (listed.body as { id: string; slug: string }[]).find(
      ({ id }) => id === c.hidden,
    )!.slug
    await setPublished(c.hidden, false)
    await as(`/public/tenants/${c.t.slug}/editions/${slug}`).expect(404)
    await as(`/public/tenants/${c.t.slug}/editions/${slug}/shop`).expect(404)

    await setPublished(c.hidden, true)
    const offer = (await as(`/public/tenants/${c.t.slug}/editions/${slug}/shop`).expect(200))
      .body as Offer
    expect(offer).toMatchObject({ open: false, ticketTypes: [], addOns: [], items: [] })
  })
})
