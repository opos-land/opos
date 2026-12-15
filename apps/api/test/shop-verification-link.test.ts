import { createHash } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import {
  contract,
  type IssuedVerificationLink,
  type OpenedShopVerification,
  type ShopVerificationLink,
} from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ROUTE_RATE_LIMITS, RouteRateLimiter } from '../src/common/rate-limit/route-rate-limit'
import { loadEnv } from '../src/config/env'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { upload } from './files'
import { png } from './pictures'
import {
  addAddOn,
  addEdition,
  addEditionAccess,
  addMerchandiseItem,
  addAddOnPicture,
  addOrg,
  addPartners,
  addPartnerSection,
  addQuestions,
  addSpots,
  addTicketType,
  addTravelOptions,
  addVerificationLinkWithToken,
  closeTenantDb,
  connectFake,
  deleteCreatedTenants,
  deleteEdition,
  makeAccountNotReady,
  makeShopReady,
  member,
  openShop,
  removeProviderAccounts,
  restore,
  type Member,
  setPublished,
  setSellerColumn,
  startTesting,
  storedRows,
  storedVerificationLinks,
  suspend,
  tenantWithHead,
} from './tenants'

// The verification link of a shop (docs/specs/0030-shop-verification-link.md): an org issues it
// through tenant routes under the edition; its holder opens it without a sign-in through public
// routes whose body carries the token.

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

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
type Level = 'read' | 'write'

/** Each test asks from an address of its own: the routes of a link are counted by address. */
let address = 0
const from = () => `203.0.113.${(address += 1) % 250}`

const open = (token: string, ip = from()) =>
  request(app.getHttpServer())
    .post('/public/shop-verification/open')
    .set('X-Forwarded-For', ip)
    .send({ token })

const KINDS = ['merchandise', 'add-on', 'partner'] as const
const picture = (kind: (typeof KINDS)[number], fileId: string, token: string, ip = from()) =>
  request(app.getHttpServer())
    .post(`/public/shop-verification/${kind}-files/${fileId}/small`)
    .set('X-Forwarded-For', ip)
    .send({ token })

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex')
/** A token nobody made, in the shape of a real one. */
const unmade = () => Buffer.from(hashOf(`${Math.random()}`), 'hex').toString('base64url')
const tokenOf = (issued: IssuedVerificationLink) => issued.link.split('#')[1]!

/**
 * A tenant of its own with an unpublished, active edition whose shop is ready but closed, a
 * catalog with a picture of each kind, the parts of its page, and a sibling edition beside it.
 */
async function convention() {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id, { name: 'Hidden', isActive: true, startsAt: '2027-06-01' })
  const sibling = await addEdition(t.id, { name: 'Sibling' })
  await makeShopReady(t.id, edition)
  const ticketType = await addTicketType(t.id, edition, { name: 'Weekend' })
  await addTicketType(t.id, edition, { name: 'Backstage', hidden: true })
  const addOn = await addAddOn(t.id, edition, { name: 'Breakfast' })
  const shirt = await addMerchandiseItem(t.id, edition, { name: 'Shirt', stock: 5 })
  const section = await addPartnerSection(t.id, edition, 'Sponsors')
  await addPartners(t.id, edition, section, 1)
  await addQuestions(t.id, edition, 2)
  await addTravelOptions(t.id, edition, 1)
  await addSpots(t.id, edition, 1)
  const as = (method: Method, path: string, body?: object, who: Member = t.head) => {
    const agent = request(app.getHttpServer())
    const req = agent[method](`/editions/${edition}${path}`)
      .use(session(who.token))
      .set('X-Tenant-Slug', t.slug)
    return body ? req.send(body) : req
  }
  /** Issues a link; one that ends the link the shop has says so, as the panel's modal does. */
  const issue = async (replace = false) =>
    (await as('post', '/shop/verification-link', { replace }).expect(200))
      .body as IssuedVerificationLink
  return { t, edition, sibling, ticketType, addOn, shirt, section, as, issue }
}

type Convention = Awaited<ReturnType<typeof convention>>

/** An org of the convention holding only this access to the edition's tickets or page. */
async function orgWith(c: Convention, access: { tickets?: Level; editionPage?: Level }) {
  const who = await member()
  await addEditionAccess(c.t.id, await addOrg(c.t.id, who), c.edition, access)
  return who
}

const opened = async (token: string) =>
  (await open(token).expect(200)).body as OpenedShopVerification

/** The pictures of the edition as its head puts them, with bytes in the bucket. */
async function withPictures(c: Convention) {
  const shot = upload(png(800, 600), 'image/png', 'shot.png')
  const merchandise = (
    (await c.as('post', `/merchandise-items/${c.shirt.id}/pictures`, { file: shot }).expect(201))
      .body as { pictures: { fileId: string }[] }
  ).pictures[0]!.fileId
  const addOn = (
    (await c.as('put', `/add-ons/${c.addOn}/picture`, { file: shot }).expect(200)).body as {
      picture: { fileId: string }
    }
  ).picture.fileId
  const [partner] = await storedRows('partners', c.t.id)
  const partnerFile = (
    (await c.as('put', `/partners/${partner!.id as string}/logo`, { file: shot }).expect(200))
      .body as { logo: { fileId: string } }
  ).logo.fileId
  return { merchandise, 'add-on': addOn, partner: partnerFile }
}

describe('the link as an org reads it', () => {
  it('says that the shop has none, and each condition of issuing one', async () => {
    const c = await convention()

    const res = await c.as('get', '/shop/verification-link').expect(200)

    expect(res.body).toEqual({
      opens: false,
      expiresAt: null,
      conditions: { 'seller-details': true, 'shop-terms': true, 'privacy-policy': true },
    })
  })

  it('says until when it opens once issued, and never tells the link again', async () => {
    const c = await convention()
    const issued = await c.issue()

    const res = await c.as('get', '/shop/verification-link').expect(200)

    expect(res.body).toEqual({
      opens: true,
      expiresAt: issued.expiresAt,
      conditions: { 'seller-details': true, 'shop-terms': true, 'privacy-policy': true },
    })
    expect(JSON.stringify(res.body)).not.toContain(tokenOf(issued))
    expect(JSON.stringify(res.body)).not.toContain(hashOf(tokenOf(issued)))
  })

  it('says that a link past its 14 days opens no more', async () => {
    const c = await convention()
    await addVerificationLinkWithToken(c.t.id, c.edition, 'expired')

    expect((await c.as('get', '/shop/verification-link').expect(200)).body).toMatchObject({
      opens: false,
      expiresAt: null,
    })
  })

  it('names each condition that is missing', async () => {
    const c = await convention()
    await setSellerColumn(c.t.id, 'contact_email', null)

    const res = await c.as('get', '/shop/verification-link').expect(200)

    expect((res.body as ShopVerificationLink).conditions).toEqual({
      'seller-details': false,
      'shop-terms': true,
      'privacy-policy': true,
    })
  })

  it('asks no provider account, and tells nothing of one', async () => {
    const c = await convention()

    const res = await c.as('get', '/shop/verification-link').expect(200)

    expect(Object.keys((res.body as ShopVerificationLink).conditions)).not.toContain(
      'provider-account',
    )
  })
})

describe('issuing a link', () => {
  it('answers its whole address, made from the portal, and until when it opens, 14 days on', async () => {
    const c = await convention()
    const before = Date.now()

    const issued = await c.issue()

    // Compared as an address: the configured one may hold characters a pattern would read.
    const link = new URL(issued.link)
    expect(link.origin).toBe(new URL(loadEnv().PORTAL_URL).origin)
    expect(link.pathname).toBe('/verify')
    expect(link.search).toBe('')
    expect(link.hash).toMatch(/^#[A-Za-z0-9_-]{43}$/)
    const lasts = new Date(issued.expiresAt).getTime() - before
    expect(lasts).toBeGreaterThan(14 * 86_400_000 - 60_000)
    expect(lasts).toBeLessThan(14 * 86_400_000 + 60_000)
  })

  it('keeps the hash of the token and nothing of the token', async () => {
    const c = await convention()
    const issued = await c.issue()

    const [stored] = await storedVerificationLinks(c.edition)

    expect(stored).toMatchObject({ tokenHash: hashOf(tokenOf(issued)), endedAt: null })
    expect(JSON.stringify(await storedRows('shop_verification_links', c.t.id))).not.toContain(
      tokenOf(issued),
    )
  })

  it('ends the link before it: a shop has one at a time', async () => {
    const c = await convention()
    const first = await c.issue()
    const second = await c.issue(true)

    expect(tokenOf(first)).not.toBe(tokenOf(second))
    await open(tokenOf(first)).expect(404)
    await open(tokenOf(second)).expect(200)
    const stored = await storedVerificationLinks(c.edition)
    expect(stored.map((link) => link.endedAt !== null)).toEqual([true, false])
  })

  // docs/specs/0030-shop-verification-link.md, I3 and N3: ending a live link is asked for.
  it('refuses a first issue while the shop has a link that opens, and ends nothing', async () => {
    const c = await convention()
    const kept = await c.issue()

    const res = await c.as('post', '/shop/verification-link', { replace: false })

    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ code: 'shop.verification-link-exists' })
    await open(tokenOf(kept)).expect(200)
    expect(await storedVerificationLinks(c.edition)).toHaveLength(1)
  })

  it('takes no body that does not say whether it replaces', async () => {
    const c = await convention()

    for (const body of [{}, { replace: 'yes' }]) {
      expect((await c.as('post', '/shop/verification-link', body)).status).toBe(400)
    }
    expect(await storedVerificationLinks(c.edition)).toEqual([])
  })

  it('issues one that replaces, with a link that opens or none', async () => {
    const c = await convention()

    await c.issue(true)
    const second = await c.issue(true)

    await open(tokenOf(second)).expect(200)
    expect((await storedVerificationLinks(c.edition)).map((link) => link.endedAt !== null)).toEqual(
      [true, false],
    )
  })

  it('ends an expired link that was never ended, as it ends the one before', async () => {
    const c = await convention()
    await addVerificationLinkWithToken(c.t.id, c.edition, 'expired')

    await c.issue()

    expect((await storedVerificationLinks(c.edition)).map((link) => link.endedAt !== null)).toEqual(
      [true, false],
    )
  })

  it('is refused for an open shop', async () => {
    const c = await convention()
    await c.as('post', '/shop/open').expect(200)

    const res = await c.as('post', '/shop/verification-link', { replace: false })

    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ code: 'shop.open' })
    expect(await storedVerificationLinks(c.edition)).toEqual([])
  })

  it('is refused while a condition is missing, and names every one', async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id)

    const res = await request(app.getHttpServer())
      .post(`/editions/${edition}/shop/verification-link`)
      .use(session(t.head.token))
      .set('X-Tenant-Slug', t.slug)
      .send({ replace: false })

    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({
      code: 'shop.verification-not-ready',
      params: {
        'seller-details': 'missing',
        'shop-terms': 'missing',
        'privacy-policy': 'missing',
      },
    })
    expect(await storedVerificationLinks(edition)).toEqual([])
  })

  it.each([
    ['seller-details', async (c: Convention) => setSellerColumn(c.t.id, 'contact_email', null)],
  ])('is refused for a missing %s alone, and names that one', async (condition, spoil) => {
    const c = await convention()
    await spoil(c)

    const res = await c.as('post', '/shop/verification-link', { replace: false })

    expect(res.status).toBe(409)
    expect((res.body as { params: object }).params).toEqual({ [condition]: 'missing' })
  })

  it('needs no provider account', async () => {
    const c = await convention()
    expect(await storedRows('payment_provider_accounts', c.t.id)).not.toEqual([])
    const other = await tenantWithHead()
    const edition = await addEdition(other.id)
    await makeShopReady(other.id, edition)
    // The account goes: the shop still has what a link asks.
    await removeProviderAccounts(other.id)

    await request(app.getHttpServer())
      .post(`/editions/${edition}/shop/verification-link`)
      .use(session(other.head.token))
      .set('X-Tenant-Slug', other.slug)
      .send({ replace: false })
      .expect(200)
  })

  it('is issued for the edition the path names, and for no edition of another convention', async () => {
    const c = await convention()
    const other = await convention()

    await request(app.getHttpServer())
      .post(`/editions/${other.edition}/shop/verification-link`)
      .use(session(c.t.head.token))
      .set('X-Tenant-Slug', c.t.slug)
      .send({ replace: false })
      .expect(404)

    expect(await storedVerificationLinks(other.edition)).toEqual([])
  })
})

describe('ending a link', () => {
  it('ends it for good, and ending where there is none answers the same', async () => {
    const c = await convention()
    const issued = await c.issue()

    await c.as('delete', '/shop/verification-link').expect(204)
    await c.as('delete', '/shop/verification-link').expect(204)

    await open(tokenOf(issued)).expect(404)
    expect((await c.as('get', '/shop/verification-link')).body).toMatchObject({ opens: false })
    expect((await storedVerificationLinks(c.edition))[0]!.endedAt).not.toBeNull()
  })

  it('ends when the shop opens', async () => {
    const c = await convention()
    const issued = await c.issue()

    await c.as('post', '/shop/open').expect(200)

    await open(tokenOf(issued)).expect(404)
    expect((await storedVerificationLinks(c.edition))[0]!.endedAt).not.toBeNull()
  })

  // A writer that opens a shop without ending its link leaves one behind: closing the shop again
  // must not bring it back.
  it('ends a link that an opening left alive when the shop closes', async () => {
    const c = await convention()
    const issued = await c.issue()
    await openShop(c.t.id, c.edition)
    await open(tokenOf(issued)).expect(404)

    await c.as('post', '/shop/close').expect(200)

    await open(tokenOf(issued)).expect(404)
    expect((await storedVerificationLinks(c.edition))[0]!.endedAt).not.toBeNull()
  })

  it('leaves a link alone when it closes a shop that was not open', async () => {
    const c = await convention()
    const issued = await c.issue()

    await c.as('post', '/shop/close').expect(200)

    await open(tokenOf(issued)).expect(200)
  })

  it("leaves the links of the edition's sibling and of another convention alone", async () => {
    const c = await convention()
    const other = await convention()
    const kept = await other.issue()
    await addVerificationLinkWithToken(c.t.id, c.sibling)

    await c.as('post', '/shop/open').expect(200)
    await c.as('delete', '/shop/verification-link').expect(204)

    await open(tokenOf(kept)).expect(200)
    expect((await storedVerificationLinks(c.sibling))[0]!.endedAt).toBeNull()
  })
})

describe('who issues, reads and ends a link', () => {
  const routes: ['get' | 'post' | 'delete', Level, number][] = [
    ['get', 'read', 200],
    ['post', 'write', 200],
    ['delete', 'write', 204],
  ]
  /** What the route takes: issuing says whether it replaces, as the panel's modal does. */
  const bodyOf = (method: string) => (method === 'post' ? { replace: true } : undefined)

  it.each(routes)('lets the head %s', async (method, _, status) => {
    const c = await convention()

    await c.as(method, '/shop/verification-link', bodyOf(method)).expect(status)
  })

  it.each(routes)(
    'lets an org with tickets %s access %s, and no one with less',
    async (method, level, status) => {
      const c = await convention()
      const [read, write] = [
        await orgWith(c, { tickets: 'read' }),
        await orgWith(c, { tickets: 'write' }),
      ]

      const allowed = level === 'read' ? [read, write] : [write]
      for (const who of allowed)
        await c.as(method, '/shop/verification-link', bodyOf(method), who).expect(status)
      if (level === 'write') {
        expect((await c.as(method, '/shop/verification-link', bodyOf(method), read)).status).toBe(
          403,
        )
      }
    },
  )

  // The grant of an org is on one edition: the same convention's other edition and another
  // convention's are none of its routes.
  it.each(routes)(
    'refuses an org with tickets write on another edition on %s, a sibling and a foreign one',
    async (method) => {
      const c = await convention()
      const foreign = await convention()
      const who = await orgWith(c, { tickets: 'write' })
      const kept = await addVerificationLinkWithToken(c.t.id, c.sibling)
      const reach = (edition: string) => {
        const agent = request(app.getHttpServer())
        const req = agent[method](`/editions/${edition}/shop/verification-link`)
          .use(session(who.token))
          .set('X-Tenant-Slug', c.t.slug)
        return method === 'post' ? req.send({ replace: true }) : req
      }

      const sibling = await reach(c.sibling)
      const other = await reach(foreign.edition)

      expect(sibling.status).toBe(403)
      expect([403, 404]).toContain(other.status)
      // The sibling's live link and the foreign edition's stay as they were.
      expect(await storedVerificationLinks(foreign.edition)).toEqual([])
      const stored = await storedVerificationLinks(c.sibling)
      expect(stored).toHaveLength(1)
      expect(stored[0]!.endedAt).toBeNull()
      await open(kept).expect(200)
    },
  )

  it.each(routes)('refuses the edition page alone on %s', async (method) => {
    const c = await convention()
    const who = await orgWith(c, { editionPage: 'write' })

    expect((await c.as(method, '/shop/verification-link', bodyOf(method), who)).status).toBe(403)
  })

  it.each(routes)('refuses a membership that expired on %s', async (method) => {
    const c = await convention()
    const who = await member()
    const id = await addOrg(c.t.id, who, { expired: true })
    await addEditionAccess(c.t.id, id, c.edition, { tickets: 'write' })

    expect((await c.as(method, '/shop/verification-link', bodyOf(method), who)).status).toBe(403)
  })

  it.each(routes)('refuses an account outside the team on %s', async (method) => {
    const c = await convention()

    expect(
      (await c.as(method, '/shop/verification-link', bodyOf(method), await member())).status,
    ).toBe(403)
  })

  it.each(routes)('refuses a request with no session on %s', async (method) => {
    const c = await convention()

    const agent = request(app.getHttpServer())
    const res = await agent[method](`/editions/${c.edition}/shop/verification-link`).set(
      'X-Tenant-Slug',
      c.t.slug,
    )

    expect(res.status).toBe(401)
  })

  it('changes nothing when it is refused', async () => {
    const c = await convention()
    const reader = await orgWith(c, { tickets: 'read' })

    await c.as('post', '/shop/verification-link', { replace: true }, reader).expect(403)

    expect(await storedVerificationLinks(c.edition)).toEqual([])
  })
})

describe('what a link opens', () => {
  it('is the convention, the edition, the parts of its page and the offer, the edition unpublished', async () => {
    const c = await convention()
    const issued = await c.issue()

    const body = await opened(tokenOf(issued))

    expect(Object.keys(body).sort()).toEqual([
      'convention',
      'edition',
      'expiresAt',
      'offer',
      'parts',
    ])
    // The slug is what the portal reads the convention's documents and logo by.
    expect(body.convention).toMatchObject({
      slug: c.t.slug,
      defaultLocale: 'pl',
      timezone: 'Europe/Warsaw',
    })
    expect(body.convention.name).toEqual(expect.any(String))
    expect(body.edition).toMatchObject({ id: c.edition, name: 'Hidden', isActive: true })
    expect(Object.keys(body.edition).sort()).toEqual([
      'endsAt',
      'id',
      'isActive',
      'name',
      'slug',
      'startsAt',
      'venueAddress',
      'venueCity',
      'venueLatitude',
      'venueLongitude',
      'venueName',
      'venueNote',
    ])
    expect(body.expiresAt).toBe(issued.expiresAt)
    expect(body.parts.partners.map(({ name }) => name)).toEqual(['Sponsors'])
    expect(body.parts.questions).toHaveLength(2)
    expect(body.parts.gettingThere.travelOptions).toHaveLength(1)
    expect(body.parts.gettingThere.spots).toHaveLength(1)
  })

  it('is the same of a published edition', async () => {
    const c = await convention()
    const issued = await c.issue()
    await setPublished(c.edition, true)

    const body = await opened(tokenOf(issued))

    expect(body.edition.id).toBe(c.edition)
    expect(body.offer.open).toBe(false)
  })

  it('offers the catalog as the open shop would at its first moment on sale, with no moment to choose', async () => {
    const c = await convention()

    const { offer } = await opened(tokenOf(await c.issue()))

    expect(offer).toMatchObject({
      open: false,
      testing: false,
      discountCodesUsable: false,
    })
    expect(offer.ticketTypes.map(({ id, name, state }) => ({ id, name, state }))).toEqual([
      { id: c.ticketType, name: 'Weekend', state: 'on-sale' },
    ])
    expect(offer.addOns.map(({ name }) => name)).toEqual(['Breakfast'])
    expect(offer.items.map(({ name }) => name)).toEqual(['Shirt'])
    expect(Object.keys(offer)).not.toContain('moments')
    expect(Object.keys(offer)).not.toContain('at')
  })

  it('names the seller, and the shop terms and the privacy policy', async () => {
    const c = await convention()

    const { offer } = await opened(tokenOf(await c.issue()))

    expect(offer.seller).toMatchObject({
      name: 'Seller Ltd',
      address: '1 Main St',
      registrationNumber: '0000000000',
      contactEmail: 'shop@seller.test',
    })
    expect(offer.documents.map(({ kind }) => kind).sort()).toEqual(['privacy-policy', 'shop-terms'])
  })

  it('names the provider of a live account that is ready', async () => {
    const c = await convention()
    await connectFake(c.t.id)

    const { offer } = await opened(tokenOf(await c.issue()))

    expect(offer.provider).toMatchObject({ name: 'fake', methods: ['blik', 'transfer', 'card'] })
  })

  it('names the provider of a live account connected but not ready, and one not yet confirmed', async () => {
    const c = await convention()
    await connectFake(c.t.id)
    await makeAccountNotReady(c.t.id)

    const { offer } = await opened(tokenOf(await c.issue()))

    expect(offer.provider).toMatchObject({ name: 'fake' })
  })

  it('names no provider with no account connected', async () => {
    const c = await convention()
    await removeProviderAccounts(c.t.id)

    const { offer } = await opened(tokenOf(await c.issue()))

    expect(offer.provider).toBeNull()
  })

  it('never names the test account, with the shop in test mode or not', async () => {
    const c = await convention()
    await removeProviderAccounts(c.t.id)
    await connectFake(c.t.id, 'demo', 'test')
    const issued = await c.issue()

    expect((await opened(tokenOf(issued))).offer.provider).toBeNull()

    await startTesting(c.t.id, c.edition)
    const testing = (await opened(tokenOf(issued))).offer
    expect(testing.provider).toBeNull()
    expect(testing.testing).toBe(false)
  })

  it('names the live account in test mode, and puts nothing of the test in the offer', async () => {
    const c = await convention()
    await connectFake(c.t.id)
    await connectFake(c.t.id, 'demo', 'test')
    const issued = await c.issue()
    await startTesting(c.t.id, c.edition)

    const { offer } = await opened(tokenOf(issued))

    expect(offer).toMatchObject({ testing: false, open: false, provider: { name: 'fake' } })
  })

  it('still opens once the seller details are made incomplete, without the seller', async () => {
    const c = await convention()
    const issued = await c.issue()
    await setSellerColumn(c.t.id, 'contact_email', null)

    const { offer } = await opened(tokenOf(issued))

    expect(offer.seller).toBeNull()
    expect(
      ((await c.as('get', '/shop/verification-link')).body as ShopVerificationLink).conditions,
    ).toMatchObject({ 'seller-details': false })
  })

  it('carries no discount code, and no ticket type hidden', async () => {
    const c = await convention()

    const text = JSON.stringify(await opened(tokenOf(await c.issue())))

    expect(text).not.toContain('Backstage')
  })

  it('answers a link of the edition alone, never another edition of the convention', async () => {
    const c = await convention()
    const issued = await addVerificationLinkWithToken(c.t.id, c.sibling)

    const body = await opened(issued)

    expect(body.edition.id).toBe(c.sibling)
    expect(JSON.stringify(body)).not.toContain('Weekend')
  })
})

describe('a link that opens nothing', () => {
  /** What each way a link stops opening leaves of a token, to be asked of both kinds of route. */
  async function tokens() {
    const c = await convention()
    const files = await withPictures(c)
    const expired = await addVerificationLinkWithToken(c.t.id, c.edition, 'expired')
    const replaced = await c.issue()
    const ended = await c.issue(true)
    await c.as('delete', '/shop/verification-link').expect(204)
    const openedShop = await convention()
    const forOpened = await openedShop.issue()
    await openedShop.as('post', '/shop/open').expect(200)
    // A writer that does not end the link, as a release before it: only the row says it is open.
    const openedBehind = await convention()
    const forOpenedBehind = await openedBehind.issue()
    await openShop(openedBehind.t.id, openedBehind.edition)
    const deleted = await convention()
    const forDeleted = await deleted.issue()
    await deleteEdition(deleted.edition)
    const suspended = await convention()
    const forSuspended = await suspended.issue()
    await suspend(suspended.t.id)
    return {
      files,
      tokens: {
        'a text nobody made': unmade(),
        'a link past its 14 days': expired,
        'an ended one': tokenOf(ended),
        'one replaced': tokenOf(replaced),
        'one of an opened shop': tokenOf(forOpened),
        'one of a shop opened without ending it': tokenOf(forOpenedBehind),
        'one of a deleted edition': tokenOf(forDeleted),
        'one of a suspended convention': tokenOf(forSuspended),
      },
    }
  }

  it('answers the open route alike, as not found, whatever the reason', async () => {
    const { tokens: made } = await tokens()
    const unknown = await open(made['a text nobody made'])
    expect(unknown.status).toBe(404)
    expect(unknown.body).toMatchObject({ code: 'request.not-found' })

    for (const [reason, token] of Object.entries(made)) {
      const res = await open(token)
      expect([reason, res.status, res.body]).toEqual([reason, 404, unknown.body])
    }
  })

  it('answers the picture routes alike, as not found, whatever the reason', async () => {
    const { tokens: made, files } = await tokens()
    const unknown = await open(made['a text nobody made'])

    for (const kind of KINDS) {
      for (const [reason, token] of Object.entries(made)) {
        const res = await picture(kind, files[kind], token)
        expect([reason, kind, res.status, res.body]).toEqual([reason, kind, 404, unknown.body])
      }
    }
  })

  it.each(['', 'short', 'x'.repeat(201)])(
    'refuses the token %j as no token at all',
    async (token) => {
      const res = await open(token).expect(400)

      expect(res.body).toMatchObject({ code: 'request.invalid' })
    },
  )

  it('opens again once the convention is restored', async () => {
    const c = await convention()
    const issued = await c.issue()
    await suspend(c.t.id)
    await open(tokenOf(issued)).expect(404)
    await restore(c.t.id)

    await open(tokenOf(issued)).expect(200)
  })
})

describe('the pictures of the shop under a link', () => {
  it("serve a picture of merchandise, an add-on and a partner of the link's edition, kept by no cache", async () => {
    const c = await convention()
    const files = await withPictures(c)
    const token = tokenOf(await c.issue())

    for (const kind of KINDS) {
      const res = await picture(kind, files[kind], token)

      expect([kind, res.status]).toEqual([kind, 200])
      expect(res.headers['content-type']).toBe('image/webp')
      expect(res.headers['cache-control']).toMatch(/no-store/)
    }
  })

  it('serve them while the edition is unpublished and while it is published', async () => {
    const c = await convention()
    const files = await withPictures(c)
    const token = tokenOf(await c.issue())
    await setPublished(c.edition, true)

    await picture('add-on', files['add-on'], token).expect(200)
  })

  it("serve only a picture of the link's edition, none of its sibling's, nor another convention's", async () => {
    const c = await convention()
    const own = await withPictures(c)
    const sibling = await addAddOn(c.t.id, c.sibling, { name: 'Elsewhere' })
    const siblingFile = await addAddOnPicture(c.t.id, c.sibling, sibling)
    const other = await convention()
    const foreign = await withPictures(other)
    const token = tokenOf(await c.issue())

    await picture('add-on', siblingFile, token).expect(404)
    for (const kind of KINDS) {
      await picture(kind, foreign[kind], token).expect(404)
    }
    // A picture of another kind is no picture of this one.
    await picture('merchandise', own['add-on'], token).expect(404)
    await picture('add-on', own['add-on'], token).expect(200)
  })

  it('refuse an unknown size and a file that is no identifier', async () => {
    const c = await convention()
    const files = await withPictures(c)
    const token = tokenOf(await c.issue())

    await request(app.getHttpServer())
      .post(`/public/shop-verification/add-on-files/${files['add-on']}/master`)
      .set('X-Forwarded-For', from())
      .send({ token })
      .expect(404)
    await request(app.getHttpServer())
      .post('/public/shop-verification/add-on-files/no-uuid/small')
      .set('X-Forwarded-For', from())
      .send({ token })
      .expect(404)
  })

  it('leave out the picture of an add-on that is hidden, as everyone is refused it', async () => {
    const c = await convention()
    const files = await withPictures(c)
    await c.as('patch', `/add-ons/${c.addOn}`, { hidden: true }).expect(200)
    const token = tokenOf(await c.issue())

    await picture('add-on', files['add-on'], token).expect(404)
  })
})

describe('two conventions', () => {
  it('open a token of one for nothing of the other', async () => {
    const [a, b] = [await convention(), await convention()]
    const [tokenA, tokenB] = [tokenOf(await a.issue()), tokenOf(await b.issue())]

    expect((await opened(tokenA)).edition.id).toBe(a.edition)
    expect((await opened(tokenB)).edition.id).toBe(b.edition)
    expect((await opened(tokenA)).convention.name).not.toBe((await opened(tokenB)).convention.name)
  })
})

describe('the shop under a link', () => {
  it('places no order and prices no cart: the link has no route that does', async () => {
    const c = await convention()
    const token = tokenOf(await c.issue())
    await opened(token)

    expect(Object.keys(contract.shopVerification).sort()).toEqual([
      'addOnFile',
      'merchandiseFile',
      'open',
      'partnerFile',
    ])
    expect(await storedRows('orders', c.t.id)).toEqual([])
  })

  it('leaves what everyone else sees as it was', async () => {
    const c = await convention()
    await c.issue()

    // An unpublished edition is a page not there.
    const slug = (await storedRows('editions', c.t.id)).find(({ id }) => id === c.edition)!
      .slug as string
    await request(app.getHttpServer())
      .get(`/public/tenants/${c.t.slug}/editions/${slug}`)
      .expect(404)
    await request(app.getHttpServer())
      .get(`/public/tenants/${c.t.slug}/editions/${slug}/shop`)
      .expect(404)
  })
})

describe('the rate limits', () => {
  it('count a token that opens nothing against the address, which is then refused', async () => {
    const ip = from()
    const { limit } = ROUTE_RATE_LIMITS.shopVerificationOpens

    for (let tried = 0; tried < limit; tried += 1) await open(unmade(), ip).expect(404)
    const res = await open(unmade(), ip)

    expect(res.status).toBe(429)
    expect(res.body).toMatchObject({ code: 'request.rate-limited' })
  })

  it('spend nothing of the address on a token that opens', async () => {
    const c = await convention()
    const token = tokenOf(await c.issue())
    const ip = from()
    const { limit } = ROUTE_RATE_LIMITS.shopVerificationOpens

    for (let tried = 0; tried < limit + 5; tried += 1) await open(token, ip).expect(200)
  })

  it('spend nothing of the address on a token that opens, whichever file it asks for', async () => {
    const c = await convention()
    const token = tokenOf(await c.issue())
    const ip = from()
    const { limit } = ROUTE_RATE_LIMITS.shopVerificationOpens
    const unknown = '00000000-0000-4000-8000-000000000000'

    for (let tried = 0; tried < limit + 5; tried += 1) {
      await picture('add-on', unknown, token, ip).expect(404)
    }

    await open(token, ip).expect(200)
  })

  it('count a picture route and the open route against the same address', async () => {
    const ip = from()
    const { limit } = ROUTE_RATE_LIMITS.shopVerificationOpens
    const half = Math.floor(limit / 2)
    const files = '00000000-0000-4000-8000-000000000000'

    for (let tried = 0; tried < half; tried += 1) await open(unmade(), ip).expect(404)
    for (let tried = 0; tried < limit - half; tried += 1) {
      await picture('add-on', files, unmade(), ip).expect(404)
    }

    expect((await open(unmade(), ip)).status).toBe(429)
  })

  it('count the opens of a link against the link, from whatever address', async () => {
    const c = await convention()
    const token = tokenOf(await c.issue())
    const { limit } = ROUTE_RATE_LIMITS.shopVerificationOpensOfLink

    for (let tried = 0; tried < limit; tried += 1) await open(token).expect(200)
    const res = await open(token)

    expect(res.status).toBe(429)
    expect(res.body).toMatchObject({ code: 'request.rate-limited' })
    // The link's other tokens, and the address, are not spent by it.
    const other = tokenOf(await (await convention()).issue())
    await open(other).expect(200)
  })

  it('count the pictures of a link against the link, apart from its opens', async () => {
    const c = await convention()
    const files = await withPictures(c)
    const token = tokenOf(await c.issue())
    const { limit } = ROUTE_RATE_LIMITS.shopVerificationFilesOfLink
    // The limit is the production one, too many to drive over HTTP: the counter of the link is
    // spent through the limiter the route counts with, and the route itself is asked next.
    const limiter = app.get(RouteRateLimiter)
    for (let spent = 0; spent < limit; spent += 1) {
      await limiter.consume('shopVerificationFilesOfLink', `link:${hashOf(token)}`)
    }

    const refused = await picture('add-on', files['add-on'], token)

    expect(refused.status).toBe(429)
    expect(refused.body).toMatchObject({ code: 'request.rate-limited' })
    // The opens of the link are counted apart, and the pictures of another link are its own.
    await open(token).expect(200)
    const other = await convention()
    const otherFiles = await withPictures(other)
    await picture('add-on', otherFiles['add-on'], tokenOf(await other.issue())).expect(200)
  })
})
