import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { useSession } from '../shared/lib/session'
import { Layout } from './layout'

vi.mock('../features/account', () => ({ AccountLocale: () => null }))
// The consent banner and its settings have tests of their own.
vi.mock('../features/consent', () => ({
  ConsentBanner: () => <section aria-label="Optional tools" />,
  ConsentSettingsLink: () => <button type="button">Privacy settings</button>,
}))
// The theme has tests of its own.
vi.mock('../features/theme', () => ({
  AccountTheme: () => null,
  ThemeToggle: () => <button type="button">Dark theme</button>,
}))
// The visitor's choice of a language has tests of its own.
vi.mock('../features/language', () => ({
  LanguageSwitcher: () => <select aria-label="Language" />,
}))

// Whether the account is in the team of a convention has tests of its own.
const organizer = vi.hoisted(() => ({ is: false }))
vi.mock('../features/preview', () => ({ useOrganizer: () => organizer.is }))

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

const view = (path = '/') => renderWithProviders(<Layout />, { url: path })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  useSession.setState({ status: 'ready', account: null })
  organizer.is = false
})

afterEach(cleanup)

describe('Layout', () => {
  it('keeps the header at the top of the window as the page scrolls, on the paper, above the page', () => {
    view()

    const header = screen.getByRole('banner')
    expect(header.className).toMatch(/\bsticky\b/)
    expect(header.className).toMatch(/\btop-0\b/)
    expect(header.className).toMatch(/\bz-30\b/)
    // The page does not show through it.
    expect(header.className).toMatch(/\bbg-background\b/)
  })

  it('shows the logo in the header as the way home, named for the screen reader alone', () => {
    view('/convention-a')

    const home = within(screen.getByRole('banner')).getByRole('link', { name: 'OPOS' })
    expect(home.getAttribute('href')).toBe('/')
    const logo = home.querySelector('svg')
    expect(logo?.getAttribute('aria-hidden')).toBe('true')
    // It takes the colour of the text, so it follows the theme.
    expect(logo?.getAttribute('fill')).toBe('currentColor')
    // Its letters touch the edges of its box, which a fraction of a pixel would cut.
    expect(logo?.getAttribute('overflow')).toBe('visible')
    expect(within(home).getByText('OPOS').className).toMatch(/\bsr-only\b/)
  })

  it('offers the theme toggle in the header, signed in or not, and no choice of a language there', () => {
    for (const state of [
      { status: 'ready' as const, account: null },
      { status: 'ready' as const, account },
      { status: 'loading' as const, account: null },
    ]) {
      useSession.setState(state)
      view()
      const header = screen.getByRole('banner')
      expect(within(header).getByRole('button', { name: 'Dark theme' })).toBeDefined()
      expect(within(header).queryByRole('combobox', { name: 'Language' })).toBeNull()
      cleanup()
    }
  })

  it('offers a visitor the choice of a language in the footer of every screen', () => {
    view()
    expect(
      within(screen.getByRole('contentinfo')).getByRole('combobox', { name: 'Language' }),
    ).toBeDefined()

    // A session that waits for its code is no account yet: its language is still the visitor's.
    cleanup()
    useSession.setState({ status: 'mfa-required', account: null })
    view('/auth/mfa')
    expect(
      within(screen.getByRole('contentinfo')).getByRole('combobox', { name: 'Language' }),
    ).toBeDefined()

    cleanup()
    useSession.setState({ status: 'unavailable', account: null })
    view()
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeDefined()
  })

  it('offers an account no choice of a language in its frame: the account page holds it', () => {
    useSession.setState({ status: 'ready', account })
    view()
    expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull()

    // Nor while it is not known whether an account is signed in.
    cleanup()
    useSession.setState({ status: 'loading', account: null })
    view()
    expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull()
  })

  it('asks for consent on every screen, and keeps its settings in the footer', () => {
    view()

    expect(screen.getByRole('region', { name: 'Optional tools' })).toBeDefined()
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('button', { name: 'Privacy settings' })).toBeDefined()
    expect(within(footer).getByRole('link', { name: 'Privacy policy' })).toBeDefined()
    expect(within(footer).getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms')
  })

  it('offers sign-in and an account to a visitor without a session', () => {
    view()

    const header = screen.getByRole('banner')
    expect(within(header).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login?redirect=%2F',
    )
    expect(
      within(header).getByRole('link', { name: 'Create an account' }).getAttribute('href'),
    ).toBe('/register?redirect=%2F')
  })

  it.each([
    ['the page it stands on', '/convention-a?day=2', '?redirect=%2Fconvention-a%3Fday%3D2'],
    [
      'the page the sign-in screen returns to',
      '/login?redirect=%2Fprivacy',
      '?redirect=%2Fprivacy',
    ],
    ['the account from an order link, whose token never reaches a query', '/order#secret', ''],
  ])('leads sign-in and registration back to %s', (_name, url, query) => {
    view(url)

    const header = within(screen.getByRole('banner'))
    expect(header.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      `/login${query}`,
    )
    expect(header.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe(
      `/register${query}`,
    )
  })

  it('offers no new account to a signed-in user', () => {
    useSession.setState({ status: 'ready', account })
    view()

    expect(screen.queryByRole('link', { name: 'Create an account' })).toBeNull()
  })

  it('leads anyone from the footer to the page for organizers, and says nothing more of it there', () => {
    for (const state of [
      { status: 'ready' as const, account: null },
      { status: 'ready' as const, account },
    ]) {
      useSession.setState(state)
      view()
      const footer = screen.getByRole('contentinfo')
      expect(
        within(footer).getByRole('link', { name: 'Running a convention?' }).getAttribute('href'),
      ).toBe('/for-organizers')
      expect(screen.queryByRole('heading', { name: 'Running a convention?' })).toBeNull()
      expect(screen.queryByText(/organizer panel/)).toBeNull()
      cleanup()
    }
  })

  // docs/specs/0030-shop-verification-link.md, V5: no sign-in is offered under a verification link.
  it.each(['/verify', '/verify/shop', '/verify/checkout'])(
    'offers no sign-in and no account under the verification link at %s',
    (path) => {
      view(path)

      const header = within(screen.getByRole('banner'))
      expect(header.queryByRole('link', { name: 'Sign in' })).toBeNull()
      expect(header.queryByRole('link', { name: 'Create an account' })).toBeNull()
      expect(header.getByRole('button', { name: 'Dark theme' })).toBeDefined()
    },
  )

  it('offers to finish signing in, not to sign in, to a session waiting for its code', () => {
    useSession.setState({ status: 'mfa-required', account: null })
    view('/convention-a?day=2')

    const link = screen.getByRole('link', { name: 'Finish signing in' })
    expect(link.getAttribute('href')).toBe('/auth/mfa?redirect=%2Fconvention-a%3Fday%3D2')
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Account' })).toBeNull()
  })

  it('keeps the place of the link as a silent block while the account is being asked for', () => {
    useSession.setState({ status: 'loading', account: null })
    view()

    const header = screen.getByRole('banner')
    expect(within(header).queryByRole('status')).toBeNull()
    // The link's block is hidden and has no role: only its slot finds it.
    expect(header.querySelectorAll('[data-slot=skeleton-link]')).toHaveLength(1)
    // Only the way home is read out: no sign-in, no account, no half-drawn link.
    expect(
      within(header)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['OPOS'])
    expect(within(header).queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(within(header).queryByRole('link', { name: 'Account' })).toBeNull()
  })

  it('offers nothing to finish on the code screen itself', () => {
    useSession.setState({ status: 'mfa-required', account: null })
    view('/auth/mfa')

    expect(screen.queryByRole('link', { name: 'Finish signing in' })).toBeNull()
  })

  it('offers nothing to finish on the page of a link that still holds its token', () => {
    useSession.setState({ status: 'mfa-required', account: null })
    view('/auth/confirm#token_hash=abc123&type=email')

    expect(screen.queryByRole('link', { name: 'Finish signing in' })).toBeNull()
  })

  it('keeps the sign-in reachable while the API cannot be asked who is signed in', () => {
    useSession.setState({ status: 'unavailable', account: null })
    view()

    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login?redirect=%2F',
    )
  })

  it('offers neither the account nor sign-in while the account is being asked for', () => {
    useSession.setState({ status: 'loading', account: null })
    view()

    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Account' })).toBeNull()
  })

  it('offers the account, and no schedule, to a signed-in account', () => {
    useSession.setState({ status: 'ready', account })
    view()

    expect(screen.getByRole('link', { name: 'Account' }).getAttribute('href')).toBe('/account')
    expect(screen.queryByRole('link', { name: 'My schedule' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
  })

  it('leads an account in the team of a convention to the panel, before its own account', () => {
    useSession.setState({ status: 'ready', account })
    organizer.is = true
    view()

    const header = screen.getByRole('banner')
    const link = within(header).getByRole('link', { name: 'Organizer panel' })
    // The panel the portal was built with, in the same tab: the two share the sign-in.
    expect(link.getAttribute('href')).toBe('http://panel.opos.localhost:5173/')
    expect(link.getAttribute('target')).toBeNull()
    const links = within(header).getAllByRole('link')
    expect(links).toHaveLength(4)
    expect(links[1]).toBe(link)
    expect(links[3]).toBe(within(header).getByRole('link', { name: 'Account' }))
  })

  // docs/specs/0025-account-orders-across-conventions.md, A1.
  it('leads a signed-in account to its orders, right before its account', () => {
    useSession.setState({ status: 'ready', account })
    view()

    const header = screen.getByRole('banner')
    const link = within(header).getByRole('link', { name: 'My orders' })
    expect(link.getAttribute('href')).toBe('/account/orders')
    const links = within(header).getAllByRole('link')
    expect(links.indexOf(link)).toBe(
      links.indexOf(within(header).getByRole('link', { name: 'Account' })) - 1,
    )
    // As the panel's link: a word on a phone, not read out, and the full name read out always.
    const short = within(link).getByText('Orders')
    expect(short.className.split(' ')).toEqual(['sm:hidden'])
    expect(short.getAttribute('aria-hidden')).toBe('true')
    const full = within(link).getByText('My orders')
    expect(full.className.split(' ').sort()).toEqual(['sm:not-sr-only', 'sr-only'])
  })

  it('shows no way to the orders to a visitor, nor while the account is being asked for', () => {
    useSession.setState({ status: 'ready', account: null })
    view()
    expect(screen.queryByRole('link', { name: 'My orders' })).toBeNull()
    cleanup()

    useSession.setState({ status: 'loading', account: null })
    view()
    expect(screen.queryByRole('link', { name: 'My orders' })).toBeNull()
  })

  it("names the panel in full where the header has room, and in a word on a phone's", () => {
    useSession.setState({ status: 'ready', account })
    organizer.is = true
    view()

    const link = screen.getByRole('link', { name: 'Organizer panel' })
    // The word shows below `sm` and is not read out; the full name is always read out and shows
    // from `sm`, as the steps of the checkout shorten theirs.
    const short = within(link).getByText('Panel')
    const full = within(link).getByText('Organizer panel')
    expect(short.className.split(' ')).toEqual(['sm:hidden'])
    expect(short.getAttribute('aria-hidden')).toBe('true')
    expect(full.className.split(' ').sort()).toEqual(['sm:not-sr-only', 'sr-only'])
    expect(link.getAttribute('aria-label')).toBeNull()
  })

  it('shows no way to the panel to an account in no team, nor to a visitor', () => {
    useSession.setState({ status: 'ready', account })
    view()
    expect(screen.queryByRole('link', { name: 'Organizer panel' })).toBeNull()
    cleanup()

    useSession.setState({ status: 'ready', account: null })
    view()
    expect(screen.queryByRole('link', { name: 'Organizer panel' })).toBeNull()
  })
})
