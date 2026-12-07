import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '../../../shared/lib/session'
import type * as Conventions from '../../conventions'
import { LandingPage } from './landing-page'

const api = vi.hoisted(() => ({
  coming: [] as object[],
  directory: vi.fn<(props: { period: string }) => void>(),
}))

// The list reads the API and has tests of its own: here it is only where the home page puts it.
vi.mock('../../conventions', async (original) => ({
  ...(await original<typeof Conventions>()),
  EditionDirectory: (props: { period: string }) => {
    api.directory(props)
    return <div data-testid="edition-directory" data-period={props.period} />
  },
  useListedEditions: () => ({ editions: api.coming }),
  // The map has tests of its own.
  EditionsOnMap: ({ period }: { period: string }) => <div data-testid="map" data-period={period} />,
}))

const account = {
  id: 'a',
  email: 'a@x.test',
  firstName: null,
  lastName: null,
  publicName: null,
  locale: null,
  theme: null,
  mfaEnabled: false,
}

const view = (path = '/') =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <LandingPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

const plate = () => screen.getByRole('heading', { level: 1 }).closest('header')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-30T10:00:00.000Z') })
  useSession.setState({ status: 'ready', account: null })
  api.directory.mockReset()
  api.coming = []
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('LandingPage', () => {
  it('tells a visitor what the platform is and offers registration and sign-in in its folder', () => {
    view()

    expect(
      within(plate()).getByRole('heading', { name: 'Fantasy conventions, in one place' }),
    ).toBeDefined()
    expect(
      within(plate()).getByRole('link', { name: 'Create an account' }).getAttribute('href'),
    ).toBe('/register')
    expect(within(plate()).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login',
    )
    expect(
      within(plate()).getByText(/^See what is coming, find a convention near you/),
    ).toBeDefined()
  })

  it('shows its content and keeps registration and sign-in when the API cannot be asked', () => {
    useSession.setState({ status: 'unavailable', account: null })
    view()

    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeTruthy()
    expect(within(plate()).getByRole('link', { name: 'Sign in' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('tells a visitor what an account gives, and no one who is signed in', () => {
    view()

    expect(screen.getByRole('heading', { name: 'One account for every convention' })).toBeDefined()
    expect(screen.getAllByText('Tickets at hand').length).toBeGreaterThan(0)
    expect(screen.getAllByText('A profile of your own').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/^Publish a public name, an avatar/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Your own schedule')).toBeNull()

    cleanup()
    useSession.setState({ status: 'ready', account })
    view()
    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'One account for every convention' })).toBeNull()
    expect(screen.queryByText('Tickets at hand')).toBeNull()
  })

  it('parts what an account gives with one line between the points in its folder, none above or below', () => {
    view()

    const list = within(plate()).getByText('Tickets at hand').closest('dl')!
    expect(list.className).toContain('divide-y')
    for (const point of list.children) expect(point.className).not.toMatch(/border-[tb]\b/)
  })

  it('lists the coming editions below its folder, to anyone, and the past ones under their tab', () => {
    view()

    const tabs = within(plate()).getByRole('navigation', { name: 'Editions' })
    expect(within(tabs).getByRole('link', { name: 'Coming' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(within(tabs).getByRole('link', { name: 'Past' }).getAttribute('href')).toBe(
      '/?editions=past',
    )
    const directory = screen.getByTestId('edition-directory')
    expect(directory.getAttribute('data-period')).toBe('coming')
    expect(
      plate().compareDocumentPosition(directory) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // The map shows the same part, below the list.
    const map = screen.getByTestId('map')
    expect(map.getAttribute('data-period')).toBe('coming')
    expect(directory.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    cleanup()
    view('/?editions=past')
    expect(screen.getByTestId('edition-directory').getAttribute('data-period')).toBe('past')
    expect(within(plate()).getByRole('link', { name: 'Past' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(within(plate()).getByRole('link', { name: 'Coming' }).getAttribute('href')).toBe('/')
  })

  it('offers a signed-in account no schedule, and neither registration nor sign-in', () => {
    useSession.setState({ status: 'ready', account })
    view()

    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeDefined()
    expect(screen.queryByText(/schedule/i)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Create an account' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(api.directory.mock.lastCall![0]).toEqual({ period: 'coming' })
  })

  it('waits for the answer before offering an account', () => {
    useSession.setState({ status: 'loading', account: null })
    view()

    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeDefined()
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Create an account' })).toBeNull()
    expect(screen.getByTestId('edition-directory')).toBeDefined()
  })

  it('keeps the places of what a visitor is offered while the session is read, silently', () => {
    useSession.setState({ status: 'loading', account: null })
    view()

    // The blocks are silent and inert, so no role sees them: they are told by their slots.
    const blocks = (slot: string) => plate().querySelectorAll(`[data-slot=${slot}]`)
    expect(blocks('skeleton-lead')).toHaveLength(3)
    expect(blocks('skeleton-action')).toHaveLength(2)
    expect(blocks('skeleton-points')).toHaveLength(2)
    expect(screen.queryByRole('status')).toBeNull()
    expect(within(plate()).queryByText(/^See what is coming/)).toBeNull()
  })

  it('draws none of those blocks once the session is known, for a visitor or an account', () => {
    view()
    expect(document.querySelector('[data-slot=skeleton-blocks]')).toBeNull()

    cleanup()
    useSession.setState({ status: 'ready', account })
    view()
    expect(document.querySelector('[data-slot=skeleton-blocks]')).toBeNull()
  })
})
