import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { ids, offer } from '../pages/offer.fixture'
import { EditionTickets } from './edition-tickets'

const api = vi.hoisted(() => ({
  offer: vi.fn(),
  previewOffer: vi.fn(),
  /** The edition as its orgs see it before it is public, once it is known. */
  seen: { settled: true, edition: undefined as object | undefined },
}))

vi.mock('../api/shop', () => ({
  offerOptions: () => ({ queryKey: ['offer'], queryFn: api.offer }),
}))
vi.mock('../../preview', () => ({
  usePreviewEdition: () => api.seen,
  previewOfferOptions: () => ({ queryKey: ['preview-offer'], queryFn: api.previewOffer }),
}))

const view = () =>
  renderWithProviders(<EditionTickets tenantSlug="convention-a" editionSlug="2027" />)

/** The card of a ticket type, found by its name. */
const card = (name: string) => screen.getByRole('heading', { name, level: 3 }).closest('li')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.offer.mockReset().mockResolvedValue(offer())
  api.previewOffer.mockReset()
  api.seen = { settled: true, edition: undefined }
})

afterEach(cleanup)

// The tickets of an edition on its own page: what its shop sells, which the shop's tests cover.
describe('EditionTickets', () => {
  it('offers each ticket type on a card with its price on the tab, leading to its checkout', async () => {
    view()

    expect(await screen.findByRole('heading', { name: 'Tickets', level: 2 })).toBeDefined()
    const standard = within(card('Standard'))
    expect(standard.getByText(/^PLN\s?120\.00$/).className).toContain('index-tab')
    expect(standard.getByText('All three days.')).toBeDefined()
    expect(standard.getByText('Includes: A badge with your name')).toBeDefined()
    // Its notice waits for the checkout (docs/specs/0033-ticket-type-notice.md, N6).
    expect(screen.queryByRole('note')).toBeNull()
    expect(document.body.textContent).not.toContain('Wait with buying it')
    expect(standard.getByRole('link', { name: 'Choose Standard' }).getAttribute('href')).toBe(
      `/convention-a/2027/shop/checkout?ticketType=${ids.standard}`,
    )
  })

  it('shows the message of each blocked band, with its years, above the ticket types', async () => {
    const base = offer()
    api.offer.mockResolvedValue({
      ...base,
      ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
      ageBandSettings: {
        ...base.ageBandSettings,
        child: { blocked: true, message: 'Children enter free.' },
        senior: { blocked: true, message: 'Seniors are our guests.' },
        // A message alone blocks nothing: checkout shows it, not the shop.
        teen: { blocked: false, message: 'Bring the form.' },
      },
    })
    view()

    const notices = await screen.findAllByRole('status')
    expect(notices.map((notice) => notice.textContent)).toEqual([
      'Child, under 13Children enter free.',
      'Senior, 65 and overSeniors are our guests.',
    ])
    expect(screen.queryByText('Bring the form.')).toBeNull()
    const [first] = notices
    const heading = screen.getByRole('heading', { name: 'Standard', level: 3 })
    expect(first!.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows no notice where no band is blocked, or where a blocked band does not exist', async () => {
    const base = offer()
    api.offer.mockResolvedValue({
      ...base,
      ageBandSettings: {
        ...base.ageBandSettings,
        senior: { blocked: true, message: 'Seniors are our guests.' },
      },
    })
    view()

    await screen.findByRole('heading', { name: 'Tickets', level: 2 })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says why a ticket type cannot be chosen now, with no way to choose it', async () => {
    view()

    await screen.findByRole('heading', { name: 'Tickets', level: 2 })
    const supporter = within(card('Supporter'))
    expect(supporter.getByText('Sold out')).toBeDefined()
    expect(supporter.queryByRole('link')).toBeNull()
  })

  it('says that a price is gross, and leads to an order of merchandise alone where it can be placed', async () => {
    view()

    expect(await screen.findByText('Every price is a gross amount.')).toBeDefined()
    expect(screen.getByRole('link', { name: 'Order merchandise' }).getAttribute('href')).toBe(
      '/convention-a/2027/shop/checkout?ticketType=none',
    )
  })

  it("stands in for the products with the organizers' message while nothing is on sale", async () => {
    api.offer.mockResolvedValue(
      offer({ onSale: false, salesClosedMessage: 'Back after the break.' }),
    )
    view()

    expect(await screen.findByText('Back after the break.')).toBeDefined()
    expect(screen.queryByRole('link', { name: /^Choose/ })).toBeNull()
  })

  // docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md
  it('leads its orgs into the checkout at the moment the preview shows the shop at', async () => {
    api.offer.mockResolvedValue(offer({ open: false, onSale: false, ticketTypes: [] }))
    api.previewOffer.mockResolvedValue({
      ...offer({ open: false }),
      at: '2027-01-01T00:00:00.000Z',
      moments: ['2026-12-10T12:00:00.000Z', '2027-01-01T00:00:00.000Z'],
    })
    api.seen = { settled: true, edition: { id: 'e-2027', reads: { page: true, shop: true } } }
    view()

    expect(
      (await screen.findByRole('link', { name: 'Choose Standard' })).getAttribute('href'),
    ).toBe(
      `/convention-a/2027/shop/checkout?ticketType=${ids.standard}&at=2027-01-01T00%3A00%3A00.000Z`,
    )
    expect(screen.getByRole('link', { name: 'Order merchandise' }).getAttribute('href')).toBe(
      '/convention-a/2027/shop/checkout?ticketType=none&at=2027-01-01T00%3A00%3A00.000Z',
    )
  })

  it('shows nothing of a shop its organizers have not opened', async () => {
    api.offer.mockResolvedValue(offer({ open: false }))
    const { container } = view()

    await vi.waitFor(() => expect(api.offer).toHaveBeenCalled())
    expect(container.textContent).toBe('')
  })
})
