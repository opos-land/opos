import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type Point } from '@opos/contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NewSpotPage } from './new-spot-page'
import { NewTravelOptionPage } from './new-travel-option-page'
import { SpotPage } from './spot-page'
import { TravelOptionPage } from './travel-option-page'

// docs/specs/0021-edition-map.md, T1-T4, S1-S3, N3-N4.

const state = vi.hoisted(() => ({ editionPage: 'write' }))
const editionWait = vi.hoisted(() => ({ pending: false }))
const readTravelOptions = vi.hoisted(() => vi.fn())
const readSpots = vi.hoisted(() => vi.fn())
const createTravelOption = vi.hoisted(() => vi.fn())
const updateTravelOption = vi.hoisted(() => vi.fn())
const removeTravelOption = vi.hoisted(() => vi.fn())
const createSpot = vi.hoisted(() => vi.fn())
const updateSpot = vi.hoisted(() => vi.fn())
const removeSpot = vi.hoisted(() => vi.fn())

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
    isPending: editionWait.pending,
    isError: false,
    error: null,
    edition: {
      id: 'edition-2026',
      slug: '2026',
      name: 'Edition 2026',
      venueName: 'Hala Zabłocie',
      venueAddress: null,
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
  createTravelOptionOptions: () => ({ mutationFn: createTravelOption }),
  updateTravelOptionOptions: () => ({ mutationFn: updateTravelOption }),
  removeTravelOptionOptions: () => ({ mutationFn: removeTravelOption }),
  createSpotOptions: () => ({ mutationFn: createSpot }),
  updateSpotOptions: () => ({ mutationFn: updateSpot }),
  removeSpotOptions: () => ({ mutationFn: removeSpot }),
  travelOptionsKey: () => ['travelOptions'],
  spotsKey: () => ['spots'],
}))
// The map stands in for MapLibre: it names its marks, where it starts, and picks one point.
vi.mock('../components/point-map', () => ({
  PointMap: ({
    marks,
    start,
    onPick,
  }: {
    marks: { key: string; label: string; state: string }[]
    start: Point | null
    onPick?: (point: Point) => void
  }) => (
    <div>
      <p>{start ? `Starts at ${String(start.latitude)}` : 'Starts over the country'}</p>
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

const base = '/convention-a/editions/2026/map'

const tram = {
  id: 't1',
  kind: 'tram',
  name: 'Zabłocie',
  lines: ['3', '9'],
  walkMinutes: 4,
  description: null,
  point: { latitude: 50.0489, longitude: 19.9561 },
  position: 1,
}
const gate = {
  id: 's1',
  kind: 'entrance',
  name: 'Wejście główne',
  description: 'Od ulicy.',
  openingHours: null,
  point: { latitude: 50.047, longitude: 19.96 },
  position: 1,
}

const view = (path: string) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:tenantSlug/editions/:editionSlug/map" element={<p>the map page</p>} />
            <Route
              path="/:tenantSlug/editions/:editionSlug/map/travel-options/new"
              element={<NewTravelOptionPage />}
            />
            <Route
              path="/:tenantSlug/editions/:editionSlug/map/travel-options/:travelOptionId"
              element={<TravelOptionPage />}
            />
            <Route
              path="/:tenantSlug/editions/:editionSlug/map/spots/new"
              element={<NewSpotPage />}
            />
            <Route
              path="/:tenantSlug/editions/:editionSlug/map/spots/:spotId"
              element={<SpotPage />}
            />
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
  readTravelOptions.mockResolvedValue([tram])
  readSpots.mockResolvedValue([gate])
  // What is added stands in the list the next read answers.
  createTravelOption.mockImplementation(() => {
    const added = { ...tram, id: 't2', name: 'Fabryczna', position: 2 }
    readTravelOptions.mockResolvedValue([tram, added])
    return Promise.resolve(added)
  })
  updateTravelOption.mockResolvedValue(tram)
  removeTravelOption.mockResolvedValue(undefined)
  createSpot.mockImplementation(() => {
    const added = { ...gate, id: 's2', name: 'Kasa', position: 2 }
    readSpots.mockResolvedValue([gate, added])
    return Promise.resolve(added)
  })
  updateSpot.mockResolvedValue(gate)
  removeSpot.mockResolvedValue(undefined)
})

afterEach(() => {
  editionWait.pending = false
  cleanup()
  vi.clearAllMocks()
})

describe('a new travel option', () => {
  it('is closed to a member who only reads the edition’s page', () => {
    state.editionPage = 'read'
    view(`${base}/travel-options/new`)

    expect(screen.getByRole('heading', { name: 'No permissions' })).toBeDefined()
  })

  it('is added with its kind, lines, walk and point, and leads to its own page', async () => {
    const user = userEvent.setup()
    view(`${base}/travel-options/new`)

    expect(screen.getByRole('heading', { name: 'New travel option', level: 1 })).toBeDefined()
    expect(screen.getByRole('link', { name: 'The whole map' }).getAttribute('href')).toBe(base)
    // It starts at the venue, the edition's other points stepped back (N4).
    expect(screen.getByText('Starts at 50.0471')).toBeDefined()
    expect(await screen.findByText('Tram: Zabłocie (dimmed)')).toBeDefined()
    await user.click(screen.getByRole('radio', { name: 'Bus' }))
    await user.type(screen.getByLabelText('Name'), 'Fabryczna')
    await user.type(screen.getByLabelText('Lines'), '158, 184')
    await user.type(screen.getByLabelText('Walk to the venue'), '3')
    await user.click(screen.getByRole('button', { name: 'Press the map' }))
    expect(screen.getByText('50.05, 19.95')).toBeDefined()
    await user.click(screen.getByRole('button', { name: 'Add the travel option' }))

    expect(await screen.findByText('Fabryczna', { selector: 'h1' })).toBeDefined()
    expect(createTravelOption.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: {
        kind: 'bus',
        name: 'Fabryczna',
        lines: ['158', '184'],
        walkMinutes: 3,
        description: null,
        point: { latitude: 50.05, longitude: 19.95 },
      },
    })
  })

  it('asks a route for no lines and no point (T2, T3)', async () => {
    const user = userEvent.setup()
    view(`${base}/travel-options/new`)

    await user.click(screen.getByRole('radio', { name: 'Route' }))
    expect(screen.queryByLabelText('Lines')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Press the map' })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Car park' }))
    expect(screen.queryByLabelText('Lines')).toBeNull()
    expect(screen.getByRole('button', { name: 'Press the map' })).toBeDefined()
  })

  it('says what is wrong and sends nothing', async () => {
    const user = userEvent.setup()
    view(`${base}/travel-options/new`)

    await user.type(screen.getByLabelText('Walk to the venue'), '500')
    await user.click(screen.getByRole('button', { name: 'Add the travel option' }))

    expect(screen.getByText('Enter a name of up to 100 characters, on one line.')).toBeDefined()
    expect(screen.getByText('Enter whole minutes, from 1 to 120.')).toBeDefined()
    expect(createTravelOption).not.toHaveBeenCalled()
  })
})

describe('a travel option', () => {
  it('is changed whole on its own page', async () => {
    const user = userEvent.setup()
    view(`${base}/travel-options/t1`)

    expect(await screen.findByRole('heading', { name: 'Zabłocie', level: 1 })).toBeDefined()
    expect(document.title).toBe('Zabłocie · Edition 2026 · OPOS panel')
    expect(screen.getByText('Starts at 50.0489')).toBeDefined()
    expect(screen.getByText('Tram: Zabłocie (edited)')).toBeDefined()
    expect(screen.getByLabelText<HTMLInputElement>('Lines').value).toBe('3, 9')
    await user.click(screen.getByRole('button', { name: 'Remove the point' }))
    await user.click(screen.getByRole('button', { name: 'Save the travel option' }))

    await waitFor(() => expect(updateTravelOption).toHaveBeenCalled())
    expect(updateTravelOption.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', travelOptionId: 't1' },
      body: {
        kind: 'tram',
        name: 'Zabłocie',
        lines: ['3', '9'],
        walkMinutes: 4,
        description: null,
        point: null,
      },
    })
  })

  it('is deleted once its modal is confirmed, then leads to the map', async () => {
    const user = userEvent.setup()
    view(`${base}/travel-options/t1`)

    await user.click(await screen.findByRole('button', { name: 'Delete the travel option' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete the travel option “Zabłocie”?' })
    expect(dialog.textContent).toContain('This cannot be undone.')
    await user.click(within(dialog).getByRole('button', { name: 'Delete the travel option' }))

    expect(await screen.findByText('the map page')).toBeDefined()
    expect(removeTravelOption.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', travelOptionId: 't1' },
    })
  })

  it('answers an unknown one as not found', async () => {
    view(`${base}/travel-options/unknown`)

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined()
  })

  it('keeps the way back to the map while it waits, as the loaded page has it', () => {
    readTravelOptions.mockReturnValue(new Promise(() => {}))
    view(`${base}/travel-options/t1`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'The whole map' }).getAttribute('href')).toBe(base)
  })
})

describe('a new spot', () => {
  it('is added once a point is pressed on the map (S1)', async () => {
    const user = userEvent.setup()
    view(`${base}/spots/new`)

    expect(screen.getByRole('heading', { name: 'New spot', level: 1 })).toBeDefined()
    await user.click(screen.getByRole('radio', { name: 'Ticket desk' }))
    await user.type(screen.getByLabelText('Name'), 'Kasa')
    await user.type(screen.getByLabelText('Opening hours'), 'pt 14:00–22:00')
    await user.click(screen.getByRole('button', { name: 'Add the spot' }))
    expect(screen.getByText('Press the map where the spot stands.')).toBeDefined()
    expect(createSpot).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Press the map' }))
    await user.click(screen.getByRole('button', { name: 'Add the spot' }))

    expect(await screen.findByText('Kasa', { selector: 'h1' })).toBeDefined()
    expect(createSpot.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: {
        kind: 'ticket-desk',
        name: 'Kasa',
        description: null,
        openingHours: 'pt 14:00–22:00',
        point: { latitude: 50.05, longitude: 19.95 },
      },
    })
  })
})

describe('a spot', () => {
  it('is changed on its own page and deleted once its modal is confirmed', async () => {
    const user = userEvent.setup()
    view(`${base}/spots/s1`)

    expect(await screen.findByRole('heading', { name: 'Wejście główne', level: 1 })).toBeDefined()
    expect(screen.getByLabelText<HTMLInputElement>('Description').value).toBe('Od ulicy.')
    await user.click(screen.getByRole('radio', { name: 'Building' }))
    await user.click(screen.getByRole('button', { name: 'Save the spot' }))
    await waitFor(() => expect(updateSpot).toHaveBeenCalled())
    expect(updateSpot.mock.calls[0]?.[0]).toMatchObject({
      params: { editionId: 'edition-2026', spotId: 's1' },
      body: { kind: 'building', name: 'Wejście główne' },
    })

    await user.click(screen.getByRole('button', { name: 'Delete the spot' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete the spot “Wejście główne”?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete the spot' }))
    expect(await screen.findByText('the map page')).toBeDefined()
    expect(removeSpot).toHaveBeenCalled()
  })

  it('keeps the way back to the map while it waits, as the loaded page has it', () => {
    readSpots.mockReturnValue(new Promise(() => {}))
    view(`${base}/spots/s1`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'The whole map' }).getAttribute('href')).toBe(base)
  })

  it('keeps the way back to the map while the edition is read, in a new spot', () => {
    editionWait.pending = true
    view(`${base}/spots/new`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'The whole map' }).getAttribute('href')).toBe(base)
  })

  it('keeps the way back to the map while the edition is read, in a new travel option', () => {
    editionWait.pending = true
    view(`${base}/travel-options/new`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'The whole map' }).getAttribute('href')).toBe(base)
  })
})
