import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { ORPCError } from '@orpc/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConventionPage } from './convention-page'

const api = vi.hoisted(() => ({
  convention: vi.fn(),
  active: vi.fn(),
  editions: vi.fn(),
  shopOpen: true,
  /** Whether the offer is what only the edition's orgs see. */
  shopPreview: false,
  /** The editions the account sees before they are public, once it is known. */
  seen: { settled: true, editions: [] as object[] },
}))

vi.mock('../api/conventions', () => ({
  conventionOptions: () => ({ queryKey: ['convention'], queryFn: api.convention }),
  activeEditionOptions: () => ({ queryKey: ['active'], queryFn: api.active }),
  editionsOptions: () => ({ queryKey: ['editions'], queryFn: api.editions }),
}))

// The account's own orders are the shop's: this page only gives them their place.
vi.mock('../../shop', () => ({
  MyOrders: ({ tenantSlug, timeZone }: { tenantSlug: string; timeZone: string }) => (
    <section aria-label="Your orders">
      {tenantSlug} in {timeZone}
    </section>
  ),
  useShownOffer: () => ({
    status: 'ready',
    offer: { open: api.shopOpen },
    preview: api.shopPreview,
  }),
}))

// What its orgs see before an edition is public has tests of its own.
vi.mock('../../preview', () => ({ usePreviewEditions: () => api.seen }))

const notFound = () => new ORPCError('request.not-found', { status: 404 })

const logo = { fileId: '0e0d8f7e-8a3c-4b5e-9f60-1b2c3d4e5f60', width: 400, height: 200 }

const edition = (year: number, isActive = false) => ({
  id: String(year),
  slug: String(year),
  name: `Edition ${year}`,
  startsAt: `${year}-06-01T08:00:00.000Z`,
  endsAt: `${year}-06-03T18:00:00.000Z`,
  isActive,
  venueName: 'Congress Hall',
  venueAddress: null,
  venueCity: 'Poznań',
})

/** An edition as its orgs see it, published or not. */
const seenEdition = (year: number, isPublished: boolean, isActive = false) => ({
  ...edition(year, isActive),
  isPublished,
  reads: { page: true, shop: true },
})

const view = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/conventions/convention-a']}>
          <Routes>
            <Route path="/conventions/:tenantSlug" element={<ConventionPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-01T00:00:00.000Z'), toFake: ['Date'] })
  api.convention.mockReset().mockResolvedValue({
    name: 'Convention A',
    defaultLocale: 'pl',
    timezone: 'Europe/Warsaw',
    logo,
  })
  api.active.mockReset().mockResolvedValue(edition(2027, true))
  api.editions
    .mockReset()
    .mockResolvedValue([edition(2028), edition(2027, true), edition(2026), edition(2025)])

  api.shopOpen = true
  api.shopPreview = false
  api.seen = { settled: true, editions: [] }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('ConventionPage', () => {
  it('waits for the convention in the shape of the page, with one status', () => {
    api.convention.mockReturnValue(new Promise(() => {}))
    const { container } = view()

    // The name comes with the data, so no heading is drawn yet; the loaded page has no way back.
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    // A block for a way back would be hidden and have no role: only its slot finds it.
    expect(container.querySelector('[data-slot=skeleton-back]')).toBeNull()
  })

  it('waits for the active edition under the convention’s name, with one status', async () => {
    api.active.mockReturnValue(new Promise(() => {}))
    view()

    expect(await screen.findByRole('heading', { name: 'Convention A', level: 1 })).toBeDefined()
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('names the convention and shows its logo', async () => {
    view()

    expect(await screen.findByRole('heading', { name: 'Convention A', level: 1 })).toBeDefined()
    expect(document.title).toBe('Convention A · OPOS')
    expect(document.querySelector('img')!.getAttribute('src')).toMatch(
      /\/public\/tenants\/convention-a\/logo-files\/0e0d8f7e-8a3c-4b5e-9f60-1b2c3d4e5f60\/large$/,
    )
  })

  // docs/specs/0009-buyer-self-service.md, U1: a signed-in account sees its orders in the
  // convention on the convention's page, in the convention's time zone.
  it('gives the account’s orders in the convention their place, before its editions', async () => {
    view()

    const orders = await screen.findByRole('region', { name: 'Your orders' })
    expect(orders.textContent).toBe('convention-a in Europe/Warsaw')
    const active = await screen.findByRole('region', { name: 'Edition 2027' })
    expect(orders.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows its active edition as the page of that edition does, and leads to it', async () => {
    view()

    const active = await screen.findByRole('region', { name: 'Edition 2027' })
    expect(within(active).getByRole('link', { name: 'Edition 2027' }).getAttribute('href')).toBe(
      '/conventions/convention-a/2027',
    )
    expect(within(active).getByText('Jun 1 – 3, 2027')).toBeDefined()
    expect(within(active).getByText('Congress Hall')).toBeDefined()
    expect(within(active).getByText('Poznań')).toBeDefined()
    expect(within(active).queryByRole('link', { name: 'See the programme' })).toBeNull()
  })

  it("leads to the active edition's shop only while that shop is open", async () => {
    view()
    const active = await screen.findByRole('region', { name: 'Edition 2027' })
    expect(within(active).getByRole('link', { name: 'Go to the shop' }).getAttribute('href')).toBe(
      '/conventions/convention-a/2027/shop',
    )

    cleanup()
    api.shopOpen = false
    view()
    const closed = await screen.findByRole('region', { name: 'Edition 2027' })
    expect(within(closed).getByText('Jun 1 – 3, 2027')).toBeDefined()
    expect(within(closed).queryByRole('link', { name: 'Go to the shop' })).toBeNull()
  })

  // docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S1: as the edition's page does.
  it('leads its orgs to the shop they see before it opens', async () => {
    api.shopOpen = false
    api.shopPreview = true
    view()

    const active = await screen.findByRole('region', { name: 'Edition 2027' })
    expect(within(active).getByRole('link', { name: 'Go to the shop' }).getAttribute('href')).toBe(
      '/conventions/convention-a/2027/shop',
    )
  })

  it('links its other editions, the coming ones first, and not the active one', async () => {
    view()

    const others = await screen.findByRole('region', { name: 'Other editions' })
    const links = await within(others).findAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Edition 2028',
      'Edition 2026',
      'Edition 2025',
    ])
    expect(links[0]!.getAttribute('href')).toBe('/conventions/convention-a/2028')
  })

  it('says when no edition is active, without an error, and still lists the others', async () => {
    api.active.mockRejectedValue(notFound())
    api.editions.mockResolvedValue([edition(2025)])
    view()

    expect(await screen.findByText('No edition of this convention is active.')).toBeDefined()
    expect(screen.queryByRole('alert')).toBeNull()
    const others = await screen.findByRole('region', { name: 'Other editions' })
    expect(await within(others).findByRole('link', { name: 'Edition 2025' })).toBeDefined()
  })

  // docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, P3.
  it('lists for its organizers the editions they prepare, marked as not published', async () => {
    api.seen = {
      settled: true,
      editions: [seenEdition(2029, false), seenEdition(2028, true), seenEdition(2027, true, true)],
    }
    view()

    const others = await screen.findByRole('region', { name: 'Other editions' })
    const items = within(others).getAllByRole('listitem')
    expect(items.map((item) => within(item).getByRole('link').textContent)).toEqual([
      'Edition 2028',
      'Edition 2029',
      'Edition 2026',
      'Edition 2025',
    ])
    expect(items.map((item) => within(item).queryByText('Not published') !== null)).toEqual([
      false,
      true,
      false,
      false,
    ])
  })

  it('shows its organizers the active edition while it is not published', async () => {
    api.active.mockRejectedValue(notFound())
    api.editions.mockResolvedValue([edition(2025)])
    api.seen = { settled: true, editions: [seenEdition(2029, false, true)] }
    view()

    const active = await screen.findByRole('region', { name: 'Edition 2029 Not published' })
    expect(within(active).getByRole('link', { name: 'Edition 2029' }).getAttribute('href')).toBe(
      '/conventions/convention-a/2029',
    )
    expect(screen.queryByText('No edition of this convention is active.')).toBeNull()
  })

  it('says no edition is active only once it is known what the account sees', async () => {
    api.active.mockRejectedValue(notFound())
    api.seen = { settled: false, editions: [] }
    view()

    await screen.findByRole('region', { name: 'Other editions' })
    expect(screen.queryByText('No edition of this convention is active.')).toBeNull()
  })

  it('shows no list of other editions when the active one is the only one', async () => {
    api.editions.mockResolvedValue([edition(2027, true)])
    view()

    await screen.findByRole('region', { name: 'Edition 2027' })
    expect(screen.queryByRole('region', { name: 'Other editions' })).toBeNull()
  })

  it('shows the not-found screen for an unknown convention', async () => {
    api.convention.mockRejectedValue(notFound())
    api.active.mockRejectedValue(notFound())
    api.editions.mockRejectedValue(notFound())
    view()

    expect(await screen.findByRole('heading', { name: /not found|find/i })).toBeDefined()
    expect(document.title).toBe('Page not found · OPOS')
  })

  it('shows any other failure as an error', async () => {
    api.convention.mockRejectedValue(new ORPCError('server.error', { status: 500 }))
    view()

    expect(await screen.findByRole('alert')).toBeDefined()
  })
})
