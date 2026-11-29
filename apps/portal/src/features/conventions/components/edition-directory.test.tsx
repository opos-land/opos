import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { ORPCError } from '@orpc/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditionDirectory } from './edition-directory'

const api = vi.hoisted(() => ({
  coming: vi.fn<(after: string | undefined) => Promise<unknown>>(),
  past: vi.fn<(after: string | undefined) => Promise<unknown>>(),
  prefetchEdition: vi.fn(),
  prefetchProgram: vi.fn(),
}))

vi.mock('../api/prefetch', () => ({
  prefetchEdition: api.prefetchEdition,
  prefetchProgram: api.prefetchProgram,
}))

vi.mock('../api/conventions', () => ({
  editionListOptions: (period: 'coming' | 'past') => ({
    queryKey: ['edition-list', period],
    queryFn: ({ pageParam }: { pageParam: string | undefined }) => api[period](pageParam),
    initialPageParam: undefined,
    getNextPageParam: (page: { next: string | null }) => page.next ?? undefined,
  }),
}))

/** A page of the list as the API answers it: its rows, and the place the next one continues from. */
const page = (editions: object[], next: string | null = null) => ({ editions, next })

const logo = { fileId: '0e0d8f7e-8a3c-4b5e-9f60-1b2c3d4e5f60', width: 400, height: 200 }

const row = (slug: string, values: object = {}) => ({
  id: slug,
  slug,
  name: `Edition ${slug}`,
  startsAt: '2027-06-01T08:00:00.000Z',
  endsAt: '2027-06-03T18:00:00.000Z',
  venueCity: 'Poznań',
  tenant: { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw', logo: null },
  ticketSales: { state: 'on-sale', fromMinor: 12000, toMinor: 18000 },
  ...values,
})

const view = (
  period: 'coming' | 'past' = 'coming',
  planned?: (edition: { slug: string }) => number,
) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter>
          <EditionDirectory period={period} planned={planned} />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

const card = async (name: string) => (await screen.findByRole('link', { name })).closest('li')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  // The list reads the clock to tell an edition under way.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-05-19T10:00:00.000Z') })
  api.coming.mockReset().mockResolvedValue(page([row('2027')]))
  api.past.mockReset().mockResolvedValue(page([row('2025')]))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('EditionDirectory', () => {
  it("asks ahead for what an edition's page reads once its card is about to be followed", async () => {
    view('coming')

    fireEvent.focus(await screen.findByRole('link', { name: 'Edition 2027' }))
    expect(api.prefetchEdition).toHaveBeenCalledExactlyOnceWith(
      expect.any(QueryClient),
      'convention-a',
      '2027',
    )
  })

  it('lists one part at a time, each edition leading to its page', async () => {
    view('coming')

    const link = await screen.findByRole('link', { name: 'Edition 2027' })
    expect(link.getAttribute('href')).toBe('/conventions/convention-a/2027')
    expect(screen.queryByRole('link', { name: 'Edition 2025' })).toBeNull()

    cleanup()
    view('past')
    expect((await screen.findByRole('link', { name: 'Edition 2025' })).getAttribute('href')).toBe(
      '/conventions/convention-a/2025',
    )
    expect(screen.queryByRole('link', { name: 'Edition 2027' })).toBeNull()
  })

  it('puts the coming editions under the month they start in, and the past ones under their year', async () => {
    api.coming.mockResolvedValue(
      page([
        row('june'),
        row('july', {
          startsAt: '2027-07-09T08:00:00.000Z',
          endsAt: '2027-07-11T18:00:00.000Z',
        }),
      ]),
    )
    api.past.mockResolvedValue(
      page([
        row('2025', { startsAt: '2025-06-01T08:00:00.000Z', endsAt: '2025-06-03T18:00:00.000Z' }),
      ]),
    )
    view('coming')

    const june = await screen.findByRole('region', { name: 'June 2027' })
    expect(within(june).getByRole('link', { name: 'Edition june' })).toBeDefined()
    expect(
      within(screen.getByRole('region', { name: 'July 2027' })).getByRole('link', {
        name: 'Edition july',
      }),
    ).toBeDefined()

    cleanup()
    view('past')
    expect(
      within(await screen.findByRole('region', { name: '2025' })).getByRole('link', {
        name: 'Edition 2025',
      }),
    ).toBeDefined()
  })

  it("shows a card's dates in the time zone of its convention, and its city", async () => {
    api.coming.mockResolvedValue(
      page([
        row('late', {
          // Still the last day of May in New York, already June in Warsaw.
          startsAt: '2027-05-31T22:30:00.000Z',
          endsAt: '2027-06-02T22:30:00.000Z',
          tenant: {
            slug: 'convention-b',
            name: 'Convention B',
            timezone: 'America/New_York',
            logo,
          },
        }),
      ]),
    )
    view()

    const item = await card('Edition late')
    // The dates are what the card is filed under: they stand on its tab.
    expect(within(item).getByText('May 31 – Jun 2').className).toContain('index-tab')
    expect(within(item).getByText('Poznań')).toBeDefined()
    expect(screen.getByRole('region', { name: 'May 2027' })).toBeDefined()
  })

  it('says from what price its tickets sell, or that they are free, and no day of the week', async () => {
    api.coming.mockResolvedValue(
      page([
        row('paid'),
        row('free', { ticketSales: { state: 'on-sale', fromMinor: 0, toMinor: 0 } }),
        row('some free', { ticketSales: { state: 'on-sale', fromMinor: 0, toMinor: 5000 } }),
      ]),
    )
    view('coming')

    const paid = await card('Edition paid')
    expect(within(paid).getByText(/^From PLN\s?120\.00$/)).toBeDefined()
    expect(within(paid).queryByText(/Tue|Thu|in \d+ days/)).toBeNull()
    expect(within(await card('Edition free')).getByText('Free')).toBeDefined()
    // One ticket type free and another not: what the cheapest costs, as for any other.
    expect(within(await card('Edition some free')).getByText(/^From PLN\s?0\.00$/)).toBeDefined()
  })

  it('says when ticket sales have not started, are sold out or are over, and nothing of them for a past edition', async () => {
    api.coming.mockResolvedValue(
      page([
        row('not yet', { ticketSales: { state: 'not-yet' } }),
        row('sold out', { ticketSales: { state: 'sold-out' } }),
        row('over', { ticketSales: { state: 'closed' } }),
      ]),
    )
    view('coming')

    expect(
      within(await card('Edition not yet')).getByText('Ticket sales have not started yet'),
    ).toBeDefined()
    expect(within(await card('Edition sold out')).getByText('Tickets sold out')).toBeDefined()
    expect(within(await card('Edition over')).getByText('Ticket sales are over')).toBeDefined()

    cleanup()
    api.past.mockResolvedValue(page([row('2025', { ticketSales: null })]))
    view('past')
    const past = await card('Edition 2025')
    expect(within(past).queryByText(/From|Free|Ticket sales|Sold out/)).toBeNull()
  })

  it('names an edition under way first and leads straight to its programme', async () => {
    api.coming.mockResolvedValue(
      page([
        row('later'),
        row('running', {
          startsAt: '2027-05-18T08:00:00.000Z',
          endsAt: '2027-05-20T18:00:00.000Z',
        }),
      ]),
    )
    view()

    const now = await screen.findByRole('region', { name: 'Under way now' })
    const item = within(now).getByRole('link', { name: 'Edition running' }).closest('li')!
    // An edition under way is drawn as chosen, its tab in the second color.
    expect(item.querySelector('.index-tab')!.className).toContain('bg-highlight')
    expect((await card('Edition later')).querySelector('.index-tab')!.className).not.toContain(
      'bg-highlight',
    )
    expect(within(item).getByRole('link', { name: 'See the programme' }).getAttribute('href')).toBe(
      '/conventions/convention-a/running/program',
    )
    expect(
      now.compareDocumentPosition(screen.getByRole('region', { name: 'June 2027' })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      within(await card('Edition later')).queryByRole('link', { name: 'See the programme' }),
    ).toBeNull()
  })

  it("shows the convention's logo on the card, with its place kept before it loads", async () => {
    api.coming.mockResolvedValue(
      page([
        row('2027', {
          tenant: { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw', logo },
        }),
      ]),
    )
    view()

    const image = (await card('Edition 2027')).querySelector('img')!
    expect(image.getAttribute('src')).toMatch(
      /\/public\/tenants\/convention-a\/logo-files\/0e0d8f7e-8a3c-4b5e-9f60-1b2c3d4e5f60\/large$/,
    )
    expect(image.getAttribute('width')).toBe('160')
    expect(image.getAttribute('height')).toBe('80')
    // The card says whose edition it is in words: the picture adds nothing to read.
    expect(image.getAttribute('alt')).toBe('')
  })

  it('names the convention on a card whose edition does not say whose it is, and once on one that does', async () => {
    api.coming.mockResolvedValue(
      page([row('2027'), row('own', { name: 'Convention A, the spring edition' })]),
    )
    view()

    expect(within(await card('Edition 2027')).getByText('Convention A')).toBeDefined()
    expect(
      within(await card('Convention A, the spring edition')).queryByText('Convention A'),
    ).toBeNull()
  })

  it('shows no picture for a convention with no logo, and no city for an edition with none', async () => {
    api.coming.mockResolvedValue(page([row('2027', { venueCity: null })]))
    view()

    const item = await card('Edition 2027')
    expect(item.querySelector('img')).toBeNull()
    expect(within(item).queryByText('Poznań')).toBeNull()
  })

  it('tells a signed-in account how many items of an edition it liked', async () => {
    api.coming.mockResolvedValue(
      page([
        row('liked'),
        row('one', { startsAt: '2027-07-09T08:00:00.000Z', endsAt: '2027-07-11T18:00:00.000Z' }),
        row('none', { startsAt: '2027-08-09T08:00:00.000Z', endsAt: '2027-08-11T18:00:00.000Z' }),
      ]),
    )
    view('coming', (edition) => ({ liked: 6, one: 1 })[edition.slug] ?? 0)

    expect(within(await card('Edition liked')).getByText('6 items in your schedule')).toBeDefined()
    expect(within(await card('Edition one')).getByText('1 item in your schedule')).toBeDefined()
    expect(within(await card('Edition none')).queryByText(/in your schedule/)).toBeNull()
  })

  it('reads more editions when asked, continuing after the last one, until a page comes short', async () => {
    api.coming
      .mockResolvedValueOnce(page([row('a'), row('b')], 'the place after b'))
      .mockResolvedValueOnce(page([row('c')]))
    view()

    await screen.findByRole('link', { name: 'Edition b' })
    expect(screen.queryByRole('link', { name: 'Edition c' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))

    expect(await screen.findByRole('link', { name: 'Edition c' })).toBeDefined()
    expect(api.coming).toHaveBeenLastCalledWith('the place after b')
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('says when no edition is coming and when none has ended', async () => {
    api.coming.mockResolvedValue(page([]))
    api.past.mockResolvedValue(page([]))
    view('coming')
    expect(await screen.findByText('No edition is coming yet.')).toBeDefined()

    cleanup()
    view('past')
    expect(await screen.findByText('No edition has ended yet.')).toBeDefined()
  })

  it('shows a failure to read the list as an error', async () => {
    api.coming.mockRejectedValue(new ORPCError('server.error', { status: 500 }))
    view()

    expect(await screen.findByRole('alert')).toBeDefined()
  })
})
