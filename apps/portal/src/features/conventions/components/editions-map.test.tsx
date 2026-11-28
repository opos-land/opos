import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditionsOnMap } from './editions-map'

const api = vi.hoisted(() => ({ coming: vi.fn<() => Promise<unknown>>() }))

vi.mock('../api/conventions', () => ({
  editionListOptions: (period: 'coming' | 'past') => ({
    queryKey: ['edition-list', period],
    queryFn: () => api.coming(),
    initialPageParam: undefined,
    getNextPageParam: () => undefined,
  }),
}))

// Leaflet draws on a real screen: here the map is what the section hands it.
vi.mock('./leaflet-map', () => ({
  default: ({
    pins,
    chosen,
    words,
  }: {
    pins: { key: string; title: string; note: string; popup: ReactNode }[]
    chosen: string | null
    words: { sea: string; country: (code: string) => string }
  }) => (
    <div data-testid="map" data-sea={words.sea} data-poland={words.country('PL')}>
      {pins.map((pin) => (
        <div key={pin.key} data-testid="pin" data-chosen={pin.key === chosen}>
          <span>
            {pin.title}, {pin.note}
          </span>
          {pin.popup}
        </div>
      ))}
    </div>
  ),
}))

const row = (slug: string, values: object = {}) => ({
  id: slug,
  slug,
  name: `Edition ${slug}`,
  startsAt: '2027-06-04T08:00:00.000Z',
  endsAt: '2027-06-06T18:00:00.000Z',
  venueCity: 'Poznań',
  venueLatitude: 52.4064,
  venueLongitude: 16.9252,
  tenant: { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw', logo: null },
  ...values,
})

const view = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter>
          <EditionsOnMap period="coming" />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.coming.mockReset().mockResolvedValue({ editions: [row('a')], next: null })
})

afterEach(cleanup)

describe('EditionsOnMap', () => {
  it('pins an edition with a point, labelled with its city and dates, leading to its page', async () => {
    view()

    const map = await screen.findByTestId('map')
    const pin = within(map).getByTestId('pin')
    expect(within(pin).getByText('Poznań, Jun 4 – 6')).toBeDefined()
    expect(within(pin).getByRole('link', { name: 'Edition a' }).getAttribute('href')).toBe(
      '/conventions/convention-a/a',
    )
    expect(screen.getByRole('region', { name: 'Conventions on the map' })).toBeDefined()
    // The names on the map are in the page's language.
    expect(map.getAttribute('data-sea')).toBe('Baltic Sea')
    expect(map.getAttribute('data-poland')).toBe('Poland')
  })

  it('shows no map while no edition of the part has a point', async () => {
    api.coming.mockResolvedValue({
      editions: [row('a', { venueLatitude: null, venueLongitude: null })],
      next: null,
    })
    view()

    await vi.waitFor(() => expect(api.coming).toHaveBeenCalled())
    await Promise.resolve()
    expect(screen.queryByRole('region', { name: 'Conventions on the map' })).toBeNull()
    expect(screen.queryByTestId('map')).toBeNull()
  })

  it('puts the editions of one place under one pin, and says how many they are', async () => {
    api.coming.mockResolvedValue({
      editions: [
        row('a'),
        row('b'),
        row('c', { venueCity: 'Praha', venueLatitude: 50.0755, venueLongitude: 14.4378 }),
      ],
      next: null,
    })
    view()

    const pins = within(await screen.findByTestId('map')).getAllByTestId('pin')
    expect(pins).toHaveLength(2)
    expect(within(pins[0]!).getByText('Poznań, 2 conventions')).toBeDefined()
    expect(
      within(pins[0]!)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Edition a', 'Edition b'])
  })

  it('lists the editions beside the map, and choosing one marks its pin', async () => {
    api.coming.mockResolvedValue({
      editions: [
        row('a'),
        row('c', { venueCity: 'Praha', venueLatitude: 50.0755, venueLongitude: 14.4378 }),
      ],
      next: null,
    })
    view()

    await screen.findByTestId('map')
    const praha = screen.getByRole('button', { name: /Edition c/ })
    expect(praha.getAttribute('aria-pressed')).toBe('false')
    await userEvent.click(praha)

    expect(praha.getAttribute('aria-pressed')).toBe('true')
    const pins = screen.getAllByTestId('pin')
    expect(pins.map((pin) => pin.getAttribute('data-chosen'))).toEqual(['false', 'true'])
  })
})
