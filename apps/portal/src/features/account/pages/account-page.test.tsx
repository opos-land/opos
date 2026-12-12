import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { signOut } from '../../auth'
import { AccountPage } from './account-page'

const me = vi.hoisted(() => ({
  current: {
    id: 'user-anna',
    email: 'anna@example.test',
    firstName: null as string | null,
    lastName: null as string | null,
    publicName: null as string | null,
    locale: null,
    theme: null as 'light' | 'dark' | null,
    mfaEnabled: false,
    signInMethods: ['password'] as string[],
  },
}))

const update = vi.hoisted(() => vi.fn((_input: unknown) => Promise.resolve({})))

vi.mock('../../auth', () => ({
  signOut: vi.fn(),
  signInWithPassword: vi.fn(),
  GoogleButton: () => <button type="button">Confirm with Google</button>,
}))
// The profile's summary has tests of its own.
vi.mock('../../profile', () => ({ ProfileSummary: () => <p>the summary of the profile</p> }))
vi.mock('../api/account', () => ({
  mergeSavedAccount: vi.fn(),
  accountOptions: () => ({ queryKey: ['account'], queryFn: () => Promise.resolve(me.current) }),
  updateAccountOptions: () => ({ mutationFn: update }),
  deleteAccountOptions: () => ({ mutationFn: () => Promise.resolve() }),
  forgetSession: vi.fn(),
}))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  me.current = {
    ...me.current,
    firstName: null,
    lastName: null,
    publicName: null,
    theme: null,
    mfaEnabled: false,
    signInMethods: ['password'],
  }
  update.mockClear()
  vi.mocked(signOut).mockReset()
})

afterEach(cleanup)

function renderPage() {
  return renderWithProviders(<AccountPage />, { url: '/account' })
}

async function openPage() {
  renderPage()
  await screen.findByText('Signed in as anna@example.test')
  return userEvent.setup()
}

describe('AccountPage while the account is asked for', () => {
  it('waits under its own heading, with one status and no control or data yet', async () => {
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Your account' })).toBeTruthy()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    // The form waits in the first card the page draws, under its fixed title.
    expect(screen.getByRole('heading', { level: 2, name: 'Your name' })).toBeTruthy()
    // Who is signed in comes with the data: a hidden block in the lead's line, no role reaches it.
    expect(document.querySelector('[data-slot=folder] p [data-slot=skeleton-lead]')).not.toBeNull()
    expect(screen.queryByText('Signed in as anna@example.test')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    // The page has no way back; a block for one would be hidden and have no role: only its slot
    // finds it.
    expect(document.querySelector('[data-slot=skeleton-back]')).toBeNull()

    await screen.findByText('Signed in as anna@example.test')
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('AccountPage sign-out', () => {
  it('shows a failed sign-out, since the session cookies are still set', async () => {
    vi.mocked(signOut).mockResolvedValue(new ORPCError('server.unavailable', { status: 503 }))
    const user = await openPage()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'The service is temporarily unavailable. Try again in a moment.',
    )
  })

  it('shows nothing when the sign-out worked', async () => {
    vi.mocked(signOut).mockResolvedValue(null)
    const user = await openPage()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(signOut).toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says it ends the session on this device only', async () => {
    await openPage()

    expect(screen.getByText('Signing out ends your session on this device.')).toBeTruthy()
  })
})

// docs/specs/0017-public-name.md, U1-U4 and F3.
describe('AccountPage name', () => {
  const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)

  it('offers the public name, and the first and the last name, with whom each is for', async () => {
    me.current = { ...me.current, firstName: 'Anna', lastName: 'Nowak', publicName: 'Lisek' }
    await openPage()

    expect(field('Public name').value).toBe('Lisek')
    expect(field('First name').value).toBe('Anna')
    expect(field('Last name').value).toBe('Nowak')
    expect(field('Public name').getAttribute('aria-describedby')).toBeTruthy()
    expect(
      screen.getByText('How do you want everyone to see you? This name stands on your profile.'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Only the organizers of the conventions you buy from or work with, and the administrators of OPOS, see your first and last name.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/nickname/i)).toBeNull()
  })

  it('shows the public name as everyone will read it, while it is typed, and never the first and last name', async () => {
    me.current = { ...me.current, firstName: 'Anna', lastName: 'Nowak' }
    const user = await openPage()

    expect(screen.getByText('Anon')).toBeTruthy()
    await user.type(field('Public name'), 'Lisek z lasu')
    expect(screen.getByText('Lisek z lasu')).toBeTruthy()
    expect(screen.queryByText('Anon')).toBeNull()
  })

  it('saves the names, an emptied one as none', async () => {
    me.current = { ...me.current, firstName: 'Anna', lastName: 'Nowak' }
    const user = await openPage()

    await user.clear(field('Last name'))
    await user.type(field('Public name'), ' Lisek ')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(update.mock.lastCall?.[0]).toEqual({
        body: { firstName: 'Anna', lastName: null, publicName: 'Lisek' },
      }),
    )
  })

  it('refuses a public name above 50 characters and sends nothing', async () => {
    const user = await openPage()

    await user.type(field('Public name'), 'x'.repeat(51))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Enter up to 50 characters.')).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
  })
})

describe('AccountPage profile', () => {
  it('shows the profile in a section of its own, below the name', async () => {
    await openPage()

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.indexOf('Your profile')).toBe(headings.indexOf('Your name') + 1)
    expect(screen.getByText('the summary of the profile')).toBeTruthy()
  })
})

// docs/specs/0025-account-orders-across-conventions.md, A1: the portal's header leads to the
// orders, and the account's page leaves them to it.
describe('AccountPage orders', () => {
  it('holds no way to the orders of its own', async () => {
    await openPage()

    expect(screen.queryByRole('heading', { name: 'My orders' })).toBeNull()
    for (const link of screen.queryAllByRole('link')) {
      expect(link.getAttribute('href')).not.toBe('/account/orders')
    }
  })
})

describe('AccountPage theme', () => {
  it('offers the interface theme, the system’s by default', async () => {
    await openPage()

    expect(screen.getByRole('heading', { name: 'Theme' })).toBeTruthy()
    const select = screen.getByLabelText<HTMLSelectElement>('Interface theme')
    expect(select.value).toBe('system')
    expect([...select.options].map((option) => option.textContent)).toEqual([
      "The system's theme",
      'Light',
      'Dark',
    ])
  })

  it('shows the theme GET /me names', async () => {
    me.current = { ...me.current, theme: 'dark' }
    await openPage()

    expect(screen.getByLabelText<HTMLSelectElement>('Interface theme').value).toBe('dark')
  })

  it('saves the chosen theme on the account, and the system’s as no theme', async () => {
    const user = await openPage()
    const select = screen.getByLabelText<HTMLSelectElement>('Interface theme')
    const enabled = () => waitFor(() => expect(select.disabled).toBe(false))

    await user.selectOptions(select, 'light')
    await waitFor(() => expect(update.mock.lastCall?.[0]).toEqual({ body: { theme: 'light' } }))

    await enabled()
    await user.selectOptions(select, 'system')
    await waitFor(() => expect(update.mock.lastCall?.[0]).toEqual({ body: { theme: null } }))
  })
})

describe('AccountPage two-factor authentication', () => {
  it('shows the card off for an account without it', async () => {
    await openPage()

    expect(screen.getByRole('heading', { name: 'Two-factor authentication' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Turn on two-factor authentication' })).toBeTruthy()
  })

  it('shows the card on for an account with it, as GET /me says', async () => {
    me.current = { ...me.current, mfaEnabled: true }
    await openPage()

    expect(screen.getByRole('button', { name: 'Turn off two-factor authentication' })).toBeTruthy()
  })
})

describe('AccountPage deletion', () => {
  it('confirms an email account with the password alone', async () => {
    const user = await openPage()

    await user.click(screen.getByRole('button', { name: 'Delete my account' }))

    expect(screen.getByLabelText('Your password')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Confirm with Google' })).toBeNull()
  })

  it('offers the methods GET /me names: Google alone for a Google account', async () => {
    me.current = { ...me.current, signInMethods: ['google'] }
    const user = await openPage()

    await user.click(screen.getByRole('button', { name: 'Delete my account' }))

    expect(screen.queryByLabelText('Your password')).toBeNull()
    expect(screen.getByRole('button', { name: 'Confirm with Google' })).toBeTruthy()
  })
})
