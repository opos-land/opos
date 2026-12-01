import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type Edition } from '@opos/contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditionSettingsPage } from './edition-settings-page'

const state = vi.hoisted(() => ({ settings: 'none', program: 'none' }))
const update = vi.hoisted(() => vi.fn())
const remove = vi.hoisted(() => vi.fn())

const edition: Edition = {
  id: 'edition-1',
  slug: '2026',
  name: 'Edition 2026',
  startsAt: '2026-06-05T08:00:00.000Z',
  endsAt: '2026-06-07T16:00:00.000Z',
  isActive: false,
  isPublished: false,
  venueName: 'Congress Hall',
  venueAddress: '1 Main St',
  venueCity: 'Poznań',
  venueLatitude: 52.4064,
  venueLongitude: 16.9252,
}

vi.mock('../hooks/use-editions', () => ({
  useEditionBySlug: () => ({ isPending: false, isError: false, error: null, edition }),
}))
vi.mock('../../tenants', () => ({
  atLeast: (held: string, needed: string) =>
    ['none', 'read', 'write'].indexOf(held) >= ['none', 'read', 'write'].indexOf(needed),
  useCurrentTenant: () => ({
    tenant: { slug: 'convention-a', name: 'Convention A' },
    access: {
      settings: state.settings,
      edition: () => ({
        program: state.program,
        websiteContent: 'none',
        editionPage: 'none',
        tickets: 'none',
      }),
    },
    api: {},
  }),
  useTenantTime: () => ({
    timeZone: 'Europe/Warsaw',
    range: () => 'the dates of the edition',
    toInput: (iso: string) => iso.slice(0, 16),
    fromInput: (value: string) => `${value}:00.000Z`,
  }),
}))
vi.mock('../api/editions', () => ({
  editionsKey: () => ['editions'],
  updateEditionOptions: () => ({ mutationFn: update }),
  activateEditionOptions: () => ({ mutationFn: vi.fn() }),
  removeEditionOptions: () => ({ mutationFn: remove }),
}))

function Location() {
  return <output aria-label="location">{useLocation().pathname}</output>
}

const view = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/convention-a/editions/2026/settings']}>
          <Routes>
            <Route
              path="/:tenantSlug/editions/:editionSlug/settings"
              element={<EditionSettingsPage />}
            />
          </Routes>
          <Location />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.settings = 'none'
  state.program = 'none'
  update.mockReset()
  remove.mockReset()
})

afterEach(cleanup)

describe('EditionSettingsPage', () => {
  it('is closed to a member without settings, even one with the programme', () => {
    state.program = 'write'
    view()

    expect(screen.getByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(document.title).toBe('No permissions · OPOS panel')
  })

  it('shows the data with saving disabled to a member who reads the settings', () => {
    state.settings = 'read'
    view()

    expect(screen.getByRole('heading', { name: 'Edition settings', level: 1 })).toBeDefined()
    expect(screen.getByText('Edition 2026')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Activate' })).toBeNull()
    expect(document.title).toBe('Edition settings · Edition 2026 · OPOS panel')
  })

  it('links to no other section of the edition: the menu does', () => {
    state.settings = 'write'
    state.program = 'write'
    view()

    expect(screen.queryByRole('link')).toBeNull()
  })

  it('stays on the settings when the edition gets a new address', async () => {
    state.settings = 'write'
    update.mockResolvedValue({ ...edition, slug: 'next-year' })
    view()

    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'next-year' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByText('/convention-a/editions/next-year/settings', {
        selector: 'output',
      }),
    ).toBeDefined()
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      params: { editionId: 'edition-1' },
      body: { slug: 'next-year' },
    })
  })

  it('shows the venue and saves it with the data of the edition, a cleared part as none', async () => {
    state.settings = 'write'
    update.mockResolvedValue(edition)
    view()

    expect(screen.getByLabelText<HTMLInputElement>('Venue').value).toBe('Congress Hall')
    expect(screen.getByLabelText<HTMLInputElement>('Venue address').value).toBe('1 Main St')
    fireEvent.change(screen.getByLabelText('Venue address'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Gniezno' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(update).toHaveBeenCalled())
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      params: { editionId: 'edition-1' },
      body: { venueName: 'Congress Hall', venueAddress: null, venueCity: 'Gniezno' },
    })
  })

  it('shows the point of the venue and saves it as its two coordinates', async () => {
    state.settings = 'write'
    update.mockResolvedValue(edition)
    view()

    const field = screen.getByLabelText<HTMLInputElement>('Coordinates')
    expect(field.value).toBe('52.4064, 16.9252')
    expect(field.getAttribute('aria-describedby')).toBe(
      screen.getByText(
        /^Puts the edition on the portal's maps: its home page's and the edition's own\./,
      ).id,
    )
    fireEvent.change(field, { target: { value: '50.0755, 14.4378' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(update).toHaveBeenCalled())
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      params: { editionId: 'edition-1' },
      body: { venueLatitude: 50.0755, venueLongitude: 14.4378 },
    })
  })

  it('takes the edition off the map when the coordinates are emptied', async () => {
    state.settings = 'write'
    update.mockResolvedValue(edition)
    view()

    fireEvent.change(screen.getByLabelText('Coordinates'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(update).toHaveBeenCalled())
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      body: { venueLatitude: null, venueLongitude: null },
    })
  })

  it('says how to write the coordinates it cannot read, and saves nothing', async () => {
    state.settings = 'write'
    view()

    const field = screen.getByLabelText('Coordinates')
    fireEvent.change(field, { target: { value: 'Poznań, the old brewery' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    const error = await screen.findByText(
      'Enter the latitude, then the longitude, separated by a comma, for example 52.4064, 16.9252. The latitude is between -90 and 90, the longitude between -180 and 180.',
    )
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(field.getAttribute('aria-describedby')).toContain(error.id)
    expect(update).not.toHaveBeenCalled()
  })

  it('deletes the edition once its modal is confirmed, then leads to the editions', async () => {
    state.settings = 'write'
    remove.mockResolvedValue(undefined)
    view()

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete the edition Edition 2026?' })
    expect(dialog.textContent).toContain('programme items')
    expect(dialog.textContent).toContain('This action cannot be undone.')
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete the edition' }))

    expect(
      await screen.findByText('/convention-a/settings/editions', { selector: 'output' }),
    ).toBeDefined()
    expect(remove.mock.calls[0]?.[0]).toEqual({ params: { editionId: 'edition-1' } })
  })
})
