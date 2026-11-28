import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ids, offer } from '../pages/offer.fixture'
import { EditionTickets } from './edition-tickets'

const api = vi.hoisted(() => ({ offer: vi.fn() }))

vi.mock('../api/shop', () => ({
  offerOptions: () => ({ queryKey: ['offer'], queryFn: api.offer }),
}))

const view = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter>
          <EditionTickets tenantSlug="convention-a" editionSlug="2027" />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

/** The card of a ticket type, found by its name. */
const card = (name: string) => screen.getByRole('heading', { name, level: 3 }).closest('li')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.offer.mockReset().mockResolvedValue(offer())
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
    expect(standard.getByRole('link', { name: 'Choose Standard' }).getAttribute('href')).toBe(
      `/conventions/convention-a/2027/shop/checkout?ticketType=${ids.standard}`,
    )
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
      '/conventions/convention-a/2027/shop/checkout?ticketType=none',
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

  it('shows nothing of a shop its organizers have not opened', async () => {
    api.offer.mockResolvedValue(offer({ open: false }))
    const { container } = view()

    await vi.waitFor(() => expect(api.offer).toHaveBeenCalled())
    expect(container.textContent).toBe('')
  })
})
