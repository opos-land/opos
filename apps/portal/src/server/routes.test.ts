// @vitest-environment node
import { setupI18n } from '@lingui/core'
import { type Locale } from '@opos/i18n'
import { describe, expect, it, vi } from 'vitest'
import { type PublicReads } from './reads'
import { type HeadContext, matchRoute, pageHead, plainHead } from './routes'

const API = 'https://api.opos.example'
const LOGO = '11111111-1111-4111-8111-111111111111'
const AVATAR = '22222222-2222-4222-8222-222222222222'
const ITEM = '33333333-3333-4333-8333-333333333333'
const PROFILE = '44444444-4444-4444-8444-444444444444'
const CARD = '66666666-6666-4666-8666-666666666666'
const EDITION_CARD = '77777777-7777-4777-8777-777777777777'
const SHOP_CARD = '88888888-8888-4888-8888-888888888888'
const nothing = { description: null, image: null }
const BLURB =
  'See what is coming, find a convention near you and buy a ticket. One account for every convention.'

const convention = {
  name: 'Convention A',
  defaultLocale: 'en',
  timezone: 'Europe/Warsaw',
  logo: { fileId: LOGO, width: 800, height: 400 },
  linkPreview: nothing,
}

// It starts half an hour after midnight in Warsaw, which is still the day before in UTC.
const edition = {
  id: '55555555-5555-4555-8555-555555555555',
  slug: '2027',
  name: 'Convention A 2027',
  startsAt: '2027-03-11T23:30:00.000Z',
  endsAt: '2027-03-14T17:00:00.000Z',
  isActive: true,
  venueName: 'Fair Hall',
  venueAddress: 'Street 1',
  venueCity: 'Poznań',
  linkPreview: nothing,
  shopLinkPreview: nothing,
}

const profile = {
  profileId: PROFILE,
  publicName: 'Lisek z lasu',
  avatar: { fileId: AVATAR },
  description: 'I run games.\nMostly horror.',
  pronouns: null,
  city: null,
  links: [],
  interests: [],
}

// The source messages stand in for both catalogs: what is told apart here is the language chosen.
const translator = (locale: Locale) => {
  const i18n = setupI18n()
  i18n.loadAndActivate({ locale, messages: {} })
  return i18n
}

function setup(changes: Partial<PublicReads> = {}) {
  const reads: PublicReads = {
    convention: vi.fn().mockResolvedValue(convention),
    edition: vi.fn().mockResolvedValue(edition),
    profile: vi.fn().mockResolvedValue(profile),
    ...changes,
  }
  const context: HeadContext = {
    reads,
    translators: { en: translator('en'), pl: translator('pl') },
    apiUrl: `${API}/`,
  }
  return { reads, context, head: (pathname: string) => pageHead(pathname, context) }
}

const dates = (locale: string, options: Intl.DateTimeFormatOptions, start: string, end: string) =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: 'Europe/Warsaw' }).formatRange(
    new Date(start),
    new Date(end),
  )

const missing = { status: 404, parts: ['Page not found'], path: null, image: null, noIndex: true }

describe('matchRoute', () => {
  it('finds the route of an address, with what the address holds', () => {
    expect(matchRoute('/con-a/2027/shop')).toEqual({
      path: '/:tenantSlug/:editionSlug/shop',
      params: { tenantSlug: 'con-a', editionSlug: '2027' },
    })
  })

  it("puts a fixed part above a convention's slug, as the portal's router does", () => {
    expect(matchRoute('/order')?.path).toBe('/order')
    expect(matchRoute('/privacy')?.path).toBe('/privacy')
    expect(matchRoute('/auth/mfa')?.path).toBe('/auth/mfa')
    expect(matchRoute(`/profiles/${PROFILE}`)?.path).toBe('/profiles/:profileId')
    expect(matchRoute('/con-a')?.path).toBe('/:tenantSlug')
  })

  it('reads an address with or without a slash at its end, in any case', () => {
    expect(matchRoute('/Login/')?.path).toBe('/login')
    expect(matchRoute('/')?.path).toBe('/')
  })

  it('decodes what an address holds', () => {
    expect(matchRoute('/a%20b')?.params).toEqual({ tenantSlug: 'a b' })
  })

  it('finds none for an address of no route, an empty part or a broken encoding', () => {
    expect(matchRoute('/nowhere/at/all')).toBeNull()
    expect(matchRoute('//2027')).toBeNull()
    expect(matchRoute('/%E0%A4%A')).toBeNull()
  })

  it('finds none for the former address of a shop under /conventions', () => {
    expect(matchRoute('/conventions/con-a/2027/shop')).toBeNull()
  })
})

describe('pageHead', () => {
  it('names the home page as the page does, in the default language', async () => {
    const { head } = setup()

    expect(await head('/')).toEqual({
      status: 200,
      locale: 'pl',
      application: 'OPOS',
      parts: ['Fantasy conventions, in one place'],
      description: BLURB,
      path: '/',
      image: null,
      noIndex: false,
    })
  })

  it('names the privacy policy and the terms', async () => {
    const { head } = setup()

    expect((await head('/privacy')).parts).toEqual(['Privacy policy'])
    expect((await head('/terms')).parts).toEqual(['Terms'])
  })

  it('names the page for organizers, which says of itself what OPOS gives a convention', async () => {
    const { head } = setup()

    const organizers = await head('/for-organizers')
    expect(organizers.parts).toEqual(['Running a convention?'])
    expect(organizers.description).toBe(
      'OPOS is free for conventions: your team runs its editions and ticket sales in one panel, and your attendees find them in the portal, on a phone too.',
    )
    expect(organizers.noIndex).toBe(false)
  })

  it.each([
    ['/login', 'Sign in'],
    ['/register', 'Create an account'],
    ['/forgot-password', 'Reset your password'],
  ])('names %s as the page does, and says what the portal is', async (pathname, title) => {
    const { head } = setup()

    expect(await head(pathname)).toEqual({
      ...plainHead({ en: translator('en'), pl: translator('pl') }, pathname),
      parts: [title],
    })
  })

  it.each([
    ['/auth/confirm', 'Confirmation link'],
    ['/auth/mfa', 'Two-factor authentication'],
    ['/account', 'Your account'],
    ['/account/profile', 'Your profile'],
    ['/con-a/2027/shop/checkout', 'Checkout'],
    [`/con-a/2027/shop/result/${ITEM}`, 'Your order'],
    ['/order', 'Your order'],
    // docs/specs/0031-shop-verification-link.md: a title that names nothing of the edition.
    ['/verify', 'Shop verification'],
    ['/verify/shop', 'Shop verification'],
    ['/verify/checkout', 'Shop verification'],
  ])(
    'names %s, which shows a stranger nothing, and keeps it out of search engines',
    async (pathname, title) => {
      const { head, reads } = setup()

      expect(await head(pathname)).toEqual({
        ...plainHead({ en: translator('en'), pl: translator('pl') }, pathname),
        parts: [title],
        noIndex: true,
      })
      // In the default language, a convention's checkout too: nothing is asked of the API
      expect(reads.convention).not.toHaveBeenCalled()
      expect(reads.edition).not.toHaveBeenCalled()
    },
  )

  it("names a convention in its own language, with its logo as the page's picture", async () => {
    const { head, reads } = setup()

    expect(await head('/con-a')).toEqual({
      status: 200,
      locale: 'en',
      application: 'OPOS',
      parts: ['Convention A'],
      description: BLURB,
      path: '/con-a',
      image: {
        url: `${API}/public/tenants/con-a/logo-files/${LOGO}/preview`,
        alt: 'Convention A',
        type: 'image/jpeg',
      },
      noIndex: false,
    })
    expect(reads.convention).toHaveBeenCalledWith('con-a')
  })

  it('falls back to the default language for a convention in one the portal lacks', async () => {
    const { head } = setup({
      convention: vi.fn().mockResolvedValue({ ...convention, defaultLocale: 'de' }),
    })

    expect((await head('/con-a')).locale).toBe('pl')
  })

  it('shows no picture for a convention with no logo', async () => {
    const { head } = setup({ convention: vi.fn().mockResolvedValue({ ...convention, logo: null }) })

    expect((await head('/con-a')).image).toBeNull()
  })

  it("says when and where an edition takes place, in the convention's time zone", async () => {
    const { head, reads } = setup()
    const when = dates('en', { dateStyle: 'medium' }, edition.startsAt, edition.endsAt)

    const answer = await head('/con-a/2027')

    expect(answer).toMatchObject({
      status: 200,
      locale: 'en',
      parts: ['Convention A 2027'],
      description: `${when} · Fair Hall, Street 1, Poznań`,
      path: '/con-a/2027',
      noIndex: false,
    })
    expect(answer.description).toContain('12')
    expect(answer.description).not.toContain('11')
    expect(answer.image?.url).toContain(`/logo-files/${LOGO}/preview`)
    expect(reads.edition).toHaveBeenCalledWith('con-a', '2027')
  })

  it('says only when for an edition with no venue', async () => {
    const { head } = setup({
      edition: vi
        .fn()
        .mockResolvedValue({ ...edition, venueName: null, venueAddress: null, venueCity: null }),
    })

    expect((await head('/con-a/2027')).description).toBe(
      dates('en', { dateStyle: 'medium' }, edition.startsAt, edition.endsAt),
    )
  })

  it("names the shop of an edition, in the convention's language", async () => {
    const { head } = setup()
    const when = dates('en', { dateStyle: 'medium' }, edition.startsAt, edition.endsAt)

    expect(await head('/con-a/2027/shop')).toMatchObject({
      locale: 'en',
      parts: ['Shop', 'Convention A 2027'],
      description: `${when} · Fair Hall, Street 1, Poznań`,
      path: '/con-a/2027/shop',
    })
  })

  // docs/specs/0024-link-previews.md, L4 to L6.
  describe('what a shared link shows', () => {
    const card = (fileId: string, alt: string) => ({
      url: `${API}/public/tenants/con-a/link-preview-files/${fileId}/large`,
      alt,
      type: 'image/jpeg',
      width: 1200,
      height: 630,
      large: true,
    })
    const withPreviews = (
      conventionPreview: typeof nothing | object,
      editionPreview: typeof nothing | object = nothing,
      shopPreview: typeof nothing | object = nothing,
    ) =>
      setup({
        convention: vi.fn().mockResolvedValue({ ...convention, linkPreview: conventionPreview }),
        edition: vi.fn().mockResolvedValue({
          ...edition,
          linkPreview: editionPreview,
          shopLinkPreview: shopPreview,
        }),
      })

    it("shows the convention's own description and picture, large", async () => {
      const { head } = withPreviews({ description: 'Fantasy in Poznań', image: { fileId: CARD } })

      expect(await head('/con-a')).toMatchObject({
        description: 'Fantasy in Poznań',
        image: card(CARD, 'Convention A'),
      })
    })

    it("shows on an edition's page the convention's picture, never its description", async () => {
      const { head } = withPreviews({ description: 'Fantasy in Poznań', image: { fileId: CARD } })
      const when = dates('en', { dateStyle: 'medium' }, edition.startsAt, edition.endsAt)

      expect(await head('/con-a/2027')).toMatchObject({
        description: `${when} · Fair Hall, Street 1, Poznań`,
        image: card(CARD, 'Convention A 2027'),
      })
    })

    it("shows on the shop the edition's page's, and its own first", async () => {
      const editionPreview = { description: 'Three days of games', image: { fileId: EDITION_CARD } }
      const { head } = withPreviews(nothing, editionPreview)

      expect(await head('/con-a/2027')).toMatchObject({
        description: 'Three days of games',
        image: card(EDITION_CARD, 'Convention A 2027'),
      })
      expect(await head('/con-a/2027/shop')).toMatchObject({
        description: 'Three days of games',
        image: card(EDITION_CARD, 'Shop · Convention A 2027'),
      })

      const own = withPreviews(nothing, editionPreview, {
        description: 'Tickets are on sale',
        image: { fileId: SHOP_CARD },
      })
      expect(await own.head('/con-a/2027/shop')).toMatchObject({
        description: 'Tickets are on sale',
        image: card(SHOP_CARD, 'Shop · Convention A 2027'),
      })
    })
  })

  it('knows neither the programme of an edition nor a programme item', async () => {
    const { head } = setup()

    expect(await head('/con-a/2027/program')).toMatchObject(missing)
    expect(await head(`/con-a/2027/program/${ITEM}`)).toMatchObject(missing)
  })

  it.each([
    ['a convention', '/nobody', { convention: vi.fn().mockResolvedValue(null) }],
    ['an edition', '/con-a/1999', { edition: vi.fn().mockResolvedValue(null) }],
    ["an edition's shop", '/con-a/1999/shop', { edition: vi.fn().mockResolvedValue(null) }],
    ['a profile', `/profiles/${PROFILE}`, { profile: vi.fn().mockResolvedValue(null) }],
  ])('answers that %s the API does not find is not there', async (_what, pathname, changes) => {
    const { head } = setup(changes)

    expect(await head(pathname)).toMatchObject(missing)
  })

  it('answers that an address of no route is not there', async () => {
    const { head } = setup()

    expect(await head('/nowhere/at/all')).toMatchObject({
      ...missing,
      description: BLURB,
      locale: 'pl',
    })
  })

  it.each(['/robots.txt', '/ab', '/Con-A', '/robots.txt/2027', '/con-a/Edition_1/shop'])(
    'answers that %s, which no convention or edition can hold, is not there and asks the API nothing',
    async (pathname) => {
      const { head, reads } = setup()

      expect(await head(pathname)).toMatchObject(missing)
      expect(reads.convention).not.toHaveBeenCalled()
      expect(reads.edition).not.toHaveBeenCalled()
    },
  )

  it('names a published profile by its public name, and keeps it out of search engines', async () => {
    const { head, reads } = setup()

    expect(await head(`/profiles/${PROFILE}`)).toEqual({
      status: 200,
      locale: 'pl',
      application: 'OPOS',
      parts: ['Lisek z lasu'],
      description: 'I run games. Mostly horror.',
      path: `/profiles/${PROFILE}`,
      image: {
        url: `${API}/public/avatar-files/${AVATAR}/large`,
        alt: 'Avatar of Lisek z lasu',
      },
      noIndex: true,
    })
    expect(reads.profile).toHaveBeenCalledWith(PROFILE)
  })

  it('says what the portal is for a profile that describes nothing, and shows no avatar it lacks', async () => {
    const { head } = setup({
      profile: vi.fn().mockResolvedValue({ ...profile, description: null, avatar: null }),
    })

    expect(await head(`/profiles/${PROFILE}`)).toMatchObject({ description: BLURB, image: null })
  })

  it('keeps the page that reports a profile out of search engines, and asks the API nothing', async () => {
    const { head, reads } = setup()

    expect(await head(`/profiles/${PROFILE}/report`)).toMatchObject({
      status: 200,
      parts: [],
      noIndex: true,
    })
    expect(reads.profile).not.toHaveBeenCalled()
  })

  it("gives a page's address without the slash at its end", async () => {
    const { head } = setup()

    expect((await head('/con-a/')).path).toBe('/con-a')
  })

  it('fails when a read fails, so that the caller decides what a page gets instead', async () => {
    const { head } = setup({ convention: vi.fn().mockRejectedValue(new Error('down')) })

    await expect(head('/con-a')).rejects.toThrow('down')
  })
})
