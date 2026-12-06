import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type Point } from '@opos/contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { MapPage } from './map-page'

// docs/specs/0021-edition-map.md, V1-V3, N2-N3.

const state = vi.hoisted(() => ({ editionPage: 'write' }))
const readTravelOptions = vi.hoisted(() => vi.fn())
const readSpots = vi.hoisted(() => vi.fn())
const setVenue = vi.hoisted(() => vi.fn())
const updateTravelOption = vi.hoisted(() => vi.fn())
const updateSpot = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', () => ({
  atLeast: (held: string, needed: string) =>
    ['none', 'read', 'write'].indexOf(held) >= ['none', 'read', 'write'].indexOf(needed),
  useCurrentTenant: () => ({
    tenant: { slug: 'convention-a', name: 'Convention A' },
    access: {
      edition: () => ({
        program: 'none',
        websiteContent: 'none',
        editionPage: state.editionPage,
        tickets: 'none',
      }),
    },
    api: {},
  }),
}))
vi.mock('../../editions', () => ({
  useEditionBySlug: () => ({
    isPending: false,
    isError: false,
    error: null,
    edition: {
      id: 'edition-2026',
      slug: '2026',
      name: 'Edition 2026',
      venueName: 'Hala Zabłocie',
      venueAddress: 'ul. Fabryczna 30',
      venueCity: 'Kraków',
      venueLatitude: 50.0471,
      venueLongitude: 19.9604,
      venueNote: null,
    },
  }),
}))
vi.mock('../api/edition-map', () => ({
  travelOptionsOptions: () => ({ queryKey: ['travelOptions', 'list'], queryFn: readTravelOptions }),
  spotsOptions: () => ({ queryKey: ['spots', 'list'], queryFn: readSpots }),
  setVenueOptions: () => ({ mutationFn: setVenue }),
  updateTravelOptionOptions: () => ({ mutationFn: updateTravelOption }),
  updateSpotOptions: () => ({ mutationFn: updateSpot }),
  travelOptionsKey: () => ['travelOptions'],
  spotsKey: () => ['spots'],
  editionsKey: () => ['editions'],
}))
// The map stands in for MapLibre: it names its marks and picks one point when pressed.
vi.mock('../components/point-map', () => ({
  PointMap: ({
    marks,
    onPick,
  }: {
    marks: { key: string; label: string; state: string }[]
    onPick?: (point: Point) => void
  }) => (
    <div>
      <ul aria-label="Marks">
        {marks.map((mark) => (
          <li key={mark.key}>{`${mark.label} (${mark.state})`}</li>
        ))}
      </ul>
      {onPick && (
        <button type="button" onClick={() => onPick({ latitude: 50.05, longitude: 19.95 })}>
          Press the map
        </button>
      )}
    </div>
  ),
}))

const tram = {
  id: 't1',
  kind: 'tram',
  name: 'Zabłocie',
  lines: ['3', '9', '24'],
  walkMinutes: 4,
  description: null,
  point: { latitude: 50.0489, longitude: 19.9561 },
  position: 1,
}
const route = {
  id: 't2',
  kind: 'route',
  name: 'Z dworca',
  lines: [],
  walkMinutes: 15,
  description: null,
  point: null,
  position: 2,
}
const gate = {
  id: 's1',
  kind: 'entrance',
  name: 'Wejście główne',
  description: null,
  openingHours: 'pt 16:00 – nd 18:00',
  point: { latitude: 50.047, longitude: 19.96 },
  position: 1,
}

const view = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/convention-a/editions/2026/map']}>
          <Routes>
            <Route path="/:tenantSlug/editions/:editionSlug/map" element={<MapPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.editionPage = 'write'
  readTravelOptions.mockResolvedValue([tram, route])
  readSpots.mockResolvedValue([gate])
  setVenue.mockResolvedValue({})
  updateTravelOption.mockResolvedValue({})
  updateSpot.mockResolvedValue({})
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('the map page', () => {
  it('announces one wait while both of its lists load', () => {
    readTravelOptions.mockReturnValue(new Promise(() => {}))
    readSpots.mockReturnValue(new Promise(() => {}))

    view()

    // The map keeps a status of its own, which is no wait of the page.
    const waits = screen.getAllByRole('status').filter((status) => status.hasAttribute('aria-busy'))
    expect(waits).toHaveLength(1)
  })

  it('is closed to a member who cannot read the edition’s page', () => {
    state.editionPage = 'none'
    view()

    expect(screen.getByRole('heading', { name: 'No permissions' })).toBeDefined()
  })

  it('names itself, and shows every point of the edition on its map', async () => {
    view()

    expect(screen.getByRole('heading', { name: 'Map', level: 1 })).toBeDefined()
    expect(document.title).toBe('Map · Edition 2026 · OPOS panel')
    const marks = within(screen.getByRole('list', { name: 'Marks' }))
    expect(await marks.findByText('Tram: Zabłocie (normal)')).toBeDefined()
    expect(marks.getByText('Hala Zabłocie (edited)')).toBeDefined()
    expect(marks.getByText('Entrance: Wejście główne (normal)')).toBeDefined()
    // A route stands on no point (T3).
    expect(marks.queryByText(/Z dworca/)).toBeNull()
  })

  it('sets the venue whole, its point where the map was pressed (V3)', async () => {
    const user = userEvent.setup()
    view()

    const venue = screen.getByRole('region', { name: 'Venue' })
    expect(within(venue).getByLabelText<HTMLInputElement>('Name of the place').value).toBe(
      'Hala Zabłocie',
    )
    expect(within(venue).getByText('50.0471, 19.9604')).toBeDefined()
    await user.click(within(venue).getByRole('button', { name: 'Press the map' }))
    expect(within(venue).getByText('50.05, 19.95')).toBeDefined()
    await user.clear(within(venue).getByLabelText('Address'))
    await user.type(within(venue).getByLabelText('Note on getting there'), 'By tram.')
    await user.click(within(venue).getByRole('button', { name: 'Save the venue' }))

    await waitFor(() => expect(setVenue).toHaveBeenCalled())
    expect(setVenue.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: {
        venueName: 'Hala Zabłocie',
        venueAddress: null,
        venueCity: 'Kraków',
        venueLatitude: 50.05,
        venueLongitude: 19.95,
        venueNote: 'By tram.',
      },
    })
  })

  it('takes the venue off the map', async () => {
    const user = userEvent.setup()
    view()

    const venue = screen.getByRole('region', { name: 'Venue' })
    await user.click(within(venue).getByRole('button', { name: 'Remove the point' }))
    expect(within(venue).getByText('No point yet')).toBeDefined()
    await user.click(within(venue).getByRole('button', { name: 'Save the venue' }))

    await waitFor(() => expect(setVenue).toHaveBeenCalled())
    expect(setVenue.mock.calls[0]?.[0]).toMatchObject({
      body: { venueLatitude: null, venueLongitude: null },
    })
  })

  it('lists the travel options in their order, each opening its page, and moves one', async () => {
    const user = userEvent.setup()
    view()

    const table = await screen.findByRole('table', { name: 'Travel options of the edition' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Zabłocie'),
      expect.stringContaining('Z dworca'),
    ])
    expect(within(rows[0]!).getByText('3')).toBeDefined()
    expect(within(rows[0]!).getByText('4 min')).toBeDefined()
    expect(within(rows[0]!).getByRole('link', { name: 'Zabłocie' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/map/travel-options/t1',
    )
    expect(within(rows[1]!).getByText('Not on the map')).toBeDefined()
    expect(screen.getByRole('link', { name: 'New travel option' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/map/travel-options/new',
    )

    await user.click(within(rows[0]!).getByRole('button', { name: 'Move down' }))
    await waitFor(() => expect(updateTravelOption).toHaveBeenCalled())
    expect(updateTravelOption.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', travelOptionId: 't1' },
      body: { position: 2 },
    })
  })

  it('lists the spots with their opening hours', async () => {
    view()

    const table = await screen.findByRole('table', { name: 'Spots of the edition' })
    expect(within(table).getByText('pt 16:00 – nd 18:00')).toBeDefined()
    expect(within(table).getByRole('link', { name: 'Wejście główne' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/map/spots/s1',
    )
  })

  it('says when there are no travel options and no spots', async () => {
    readTravelOptions.mockResolvedValue([])
    readSpots.mockResolvedValue([])
    view()

    expect(await screen.findByText(/The edition has no travel options yet\./)).toBeDefined()
    expect(await screen.findByText(/The edition has no spots yet\./)).toBeDefined()
  })

  it('shows a reader everything and lets them change nothing', async () => {
    state.editionPage = 'read'
    view()

    const table = await screen.findByRole('table', { name: 'Travel options of the edition' })
    expect(within(table).queryByRole('link')).toBeNull()
    expect(within(table).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save the venue' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Press the map' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'New travel option' })).toBeNull()
  })
})
