import { i18n } from '@lingui/core'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { type Membership } from '@opos/contract'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWrapper } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session-store'
import { useOrganizer } from './use-organizer'

// Whether the portal's header leads the signed-in account to the panel: only an account in the
// team of a convention has anything there, and a visitor is asked about nothing.

const api = vi.hoisted(() => ({ memberships: vi.fn<() => Promise<unknown>>() }))

vi.mock('../api/preview', () => ({
  membershipsOptions: () => ({ queryKey: ['memberships'], queryFn: api.memberships }),
}))

const account = { id: 'account-1', email: 'org@example.test' }

const membership = (role: 'head' | 'org', suspended = false): Membership => ({
  tenant: {
    id: '00000000-0000-4000-8000-000000000001',
    slug: 'convention-a',
    name: 'Convention A',
    suspended,
  },
  role,
  settingsAccess: 'none',
  brandingAccess: 'none',
  shopConfigAccess: 'none',
  expiresAt: null,
  editions: [],
})

const signIn = (status: 'loading' | 'ready' = 'ready', signedIn = true) =>
  useSession.setState({
    status,
    account: signedIn ? (account as ReturnType<typeof useSession.getState>['account']) : null,
  })

/** The hook, and whether the memberships it asked for have answered, well or not. */
const organizer = () => {
  const { wrapper, client } = createWrapper()
  const { result } = renderHook(() => useOrganizer(), { wrapper })
  const answered = () =>
    waitFor(() => expect(client.getQueryState(['memberships'])?.status).not.toBe('pending'))
  return { result, answered }
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.memberships.mockReset()
})

afterEach(() => {
  cleanup()
  useSession.setState({ status: 'loading', account: null })
})

describe('useOrganizer', () => {
  it('is false for a visitor, and asks nothing', () => {
    signIn('ready', false)

    const { result } = organizer()

    expect(result.current).toBe(false)
    expect(api.memberships).not.toHaveBeenCalled()
  })

  it('is false while the session is on its way, and asks nothing', () => {
    signIn('loading', false)

    const { result } = organizer()

    expect(result.current).toBe(false)
    expect(api.memberships).not.toHaveBeenCalled()
  })

  it('is false until the memberships answer', async () => {
    let answer: (value: unknown) => void = () => undefined
    api.memberships.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    signIn()

    const { result } = organizer()

    expect(result.current).toBe(false)
    answer([membership('org')])
    await waitFor(() => expect(result.current).toBe(true))
  })

  it.each(['head', 'org'] as const)('is true for a %s of a convention', async (role) => {
    api.memberships.mockResolvedValue([membership(role)])
    signIn()

    const { result } = organizer()

    await waitFor(() => expect(result.current).toBe(true))
  })

  it('is true in a suspended convention too: the panel says what became of it', async () => {
    api.memberships.mockResolvedValue([membership('head', true)])
    signIn()

    const { result } = organizer()

    await waitFor(() => expect(result.current).toBe(true))
  })

  it('is false for an account in no team', async () => {
    api.memberships.mockResolvedValue([])
    signIn()

    const { result, answered } = organizer()

    await answered()
    expect(result.current).toBe(false)
  })

  it('is false when the memberships cannot be read', async () => {
    api.memberships.mockRejectedValue(new Error('offline'))
    signIn()

    const { result, answered } = organizer()

    await answered()
    expect(result.current).toBe(false)
  })
})
