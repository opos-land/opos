import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { heroClass, pageHeadingClass } from '../../../shared/ui'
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

const view = (path = '/') => renderWithProviders(<LandingPage />, { url: path })

const hero = () => screen.getByRole('heading', { level: 1 }).closest('header')!
const benefits = () =>
  within(hero()).getByRole('complementary', { name: 'One account for every convention' })
// The section says what it holds to a screen reader; "Explore" stays its visible heading.
const listings = () => screen.getByRole('region', { name: 'Convention editions' })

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
  it('tells a visitor what the platform is and offers registration and sign-in in its hero', () => {
    view()

    expect(
      within(hero()).getByRole('heading', { name: 'Fantasy conventions, in one place' }),
    ).toBeDefined()
    expect(
      within(hero()).getByRole('link', { name: 'Create an account' }).getAttribute('href'),
    ).toBe('/register?redirect=%2F')
    expect(within(hero()).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login?redirect=%2F',
    )
    expect(
      within(hero()).getByText(/^See what is coming, find a convention near you/),
    ).toBeDefined()
  })

  it('leads sign-in and registration back to the part of the list shown', () => {
    view('/?editions=past')

    expect(within(hero()).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login?redirect=%2F%3Feditions%3Dpast',
    )
    expect(
      within(hero()).getByRole('link', { name: 'Create an account' }).getAttribute('href'),
    ).toBe('/register?redirect=%2F%3Feditions%3Dpast')
  })

  it('stands its hero on the plain paper, with no picture and no credit of one', () => {
    const { container } = view()

    // A decorative picture has no role to find it by, so the page is searched for any image.
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryAllByRole('link', { name: /designed by/i })).toHaveLength(0)
  })

  it('shows its content and keeps registration and sign-in when the API cannot be asked', () => {
    useSession.setState({ status: 'unavailable', account: null })
    view()

    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeTruthy()
    expect(within(hero()).getByRole('link', { name: 'Sign in' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('tells a visitor what an account gives beside its headline, once, and no one who is signed in', () => {
    view()

    expect(within(benefits()).getByText('Tickets at hand')).toBeDefined()
    // docs/specs/0025-account-orders-across-conventions.md: the account holds them all.
    expect(
      within(benefits()).getByText(/^Your orders from every convention wait in your account/),
    ).toBeDefined()
    expect(within(benefits()).getByText('A profile of your own')).toBeDefined()
    expect(within(benefits()).getByText(/^Publish a public name, an avatar/)).toBeDefined()
    expect(screen.getAllByText('Tickets at hand')).toHaveLength(1)
    expect(screen.queryByText('Your own schedule')).toBeNull()

    cleanup()
    useSession.setState({ status: 'ready', account })
    view()
    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeDefined()
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.queryByText('Tickets at hand')).toBeNull()
  })

  it('parts what an account gives with one line between the points, none above or below', () => {
    view()

    const list = within(benefits()).getByText('Tickets at hand').closest('dl')!
    expect(list.className).toContain('divide-y')
    for (const point of list.children) expect(point.className).not.toMatch(/border-[tb]\b/)
  })

  it('lists the coming editions below its hero, to anyone, and the past ones under their tab', () => {
    view()

    expect(within(listings()).getByRole('heading', { level: 2, name: 'Explore' })).toBeDefined()
    const tabs = within(listings()).getByRole('navigation', { name: 'Editions' })
    // A timeline: the past at its left end, the coming at its right.
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Past', 'Coming'])
    expect(within(tabs).getByRole('link', { name: 'Coming' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(within(tabs).getByRole('link', { name: 'Past' }).getAttribute('href')).toBe(
      '/?editions=past',
    )
    const directory = screen.getByTestId('edition-directory')
    expect(directory.getAttribute('data-period')).toBe('coming')
    expect(
      hero().compareDocumentPosition(directory) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(listings().contains(directory)).toBe(true)
    expect(tabs.compareDocumentPosition(directory) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The map shows the same part, below the list.
    const map = screen.getByTestId('map')
    expect(map.getAttribute('data-period')).toBe('coming')
    expect(directory.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    cleanup()
    view('/?editions=past')
    expect(screen.getByTestId('edition-directory').getAttribute('data-period')).toBe('past')
    expect(
      within(listings()).getByRole('link', { name: 'Past' }).getAttribute('aria-current'),
    ).toBe('page')
    expect(within(listings()).getByRole('link', { name: 'Coming' }).getAttribute('href')).toBe('/')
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
    const blocks = (slot: string) => hero().querySelectorAll(`[data-slot=${slot}]`)
    expect(blocks('skeleton-lead')).toHaveLength(3)
    expect(blocks('skeleton-action')).toHaveLength(2)
    expect(blocks('skeleton-points')).toHaveLength(2)
    expect(screen.queryByRole('status')).toBeNull()
    expect(within(hero()).queryByText(/^See what is coming/)).toBeNull()
  })

  // The hero every page opens on, drawn the same here.
  it('opens on the hero of every page', () => {
    view()
    expect(hero().className).toBe(heroClass)
    expect(screen.getByRole('heading', { level: 1 }).className).toBe(pageHeadingClass)
  })

  // A page of its own: the stylesheet gives the column to anything else main holds.
  it('stands in main as a page, which lays out its own column', () => {
    const { container } = view()
    expect(container.querySelector('[data-slot=page]')?.contains(hero())).toBe(true)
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
