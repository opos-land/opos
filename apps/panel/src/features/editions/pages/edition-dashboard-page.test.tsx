import { i18n } from '@lingui/core'
import { type Edition } from '@opos/contract'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { EditionDashboardPage } from './edition-dashboard-page'

const state = vi.hoisted(() => ({ edition: undefined as Edition | undefined, pending: false }))
const access = vi.hoisted<{ tickets?: 'none' | 'read' | 'write' }>(() => ({ tickets: 'none' }))

vi.mock('../hooks/use-editions', () => ({
  useEditionBySlug: () => ({
    isPending: state.pending,
    isError: false,
    error: null,
    edition: state.edition,
  }),
}))
vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({
    access,
    time: { range: () => 'the dates of the edition' },
  }),
)
vi.mock('../../orders', () => ({
  OrdersInReview: ({ editionId, to }: { editionId: string; to: string }) => (
    <p>
      the orders in review of {editionId}, at {to}
    </p>
  ),
}))

const edition: Edition = {
  id: 'edition-1',
  slug: '2026',
  name: 'Edition 2026',
  startsAt: '2026-06-05T08:00:00.000Z',
  endsAt: '2026-06-07T16:00:00.000Z',
  isActive: true,
  isPublished: false,
  venueName: null,
  venueAddress: null,
  venueCity: null,
  venueLatitude: null,
  venueLongitude: null,
  venueNote: null,
}

const view = () =>
  renderWithProviders(<EditionDashboardPage />, {
    url: '/convention-a/editions/2026',
    path: '/:tenantSlug/editions/:editionSlug',
  })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.edition = edition
  state.pending = false
  access.tickets = 'none'
})

afterEach(cleanup)

describe('EditionDashboardPage', () => {
  it("waits in the page's skeleton, with the status section and no tile, while the edition loads", () => {
    state.pending = true
    state.edition = undefined
    view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Status', hidden: true })).toBeDefined()
    // A tile is a silent block no role sees; the loaded dashboard has none above its status.
    expect(document.querySelector('[data-slot=skeleton-tiles]')).toBeNull()
    expect(document.title).toBe('Convention A · OPOS panel')
  })

  it('shows the edition, its dates and whether it is active and published', () => {
    view()

    expect(screen.getByRole('heading', { name: 'Edition 2026', level: 1 })).toBeDefined()
    expect(screen.getByText('the dates of the edition')).toBeDefined()
    expect(screen.getByText("This is the convention's active edition.")).toBeDefined()
    expect(
      screen.getByText(
        'The edition is not published: the portal shows it to its organizers alone.',
      ),
    ).toBeDefined()
    expect(document.title).toBe('Edition 2026 · OPOS panel')
  })

  // The portal shares the panel's sign-in (docs/ARCHITECTURE.md, Sessions and sign-in): the link
  // opens the page signed in, and says nothing of a second sign-in.
  it("leads to the edition's page in the portal, in a new tab, with no word of a sign-in", () => {
    view()

    const link = screen.getByRole('link', { name: /View in the portal/ })
    expect(link.getAttribute('href')).toBe('http://opos.localhost:5174/convention-a/2026')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noreferrer')
    expect(screen.queryByText(/sign in/i)).toBeNull()
  })

  // docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md
  it('leads an org with tickets read access to the shop in the portal too', () => {
    view()
    expect(screen.queryByRole('link', { name: /View the shop in the portal/ })).toBeNull()
    cleanup()

    access.tickets = 'read'
    view()

    const link = screen.getByRole('link', { name: /View the shop in the portal/ })
    expect(link.getAttribute('href')).toBe('http://opos.localhost:5174/convention-a/2026/shop')
    expect(link.getAttribute('target')).toBe('_blank')
  })

  it('says when the edition is not the active one', () => {
    state.edition = { ...edition, isActive: false, isPublished: true }
    view()

    expect(screen.getByText("This edition is not the convention's active one.")).toBeDefined()
    expect(
      screen.getByText('The edition is published: the portal shows it to everyone.'),
    ).toBeDefined()
  })

  it('is closed for an edition the member does not see', () => {
    state.edition = undefined
    view()

    expect(screen.getByRole('heading', { name: 'No permissions' })).toBeDefined()
  })

  // How many orders wait for an org is shown on the edition
  // (docs/specs/0006-order-management.md, F3).
  it('shows the orders of the edition that need review', () => {
    view()

    expect(
      screen.getByText('the orders in review of edition-1, at /convention-a/editions/2026/orders'),
    ).toBeDefined()
  })
})
