import { i18n } from '@lingui/core'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createPortal } from 'react-dom'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadLocale, LOCALE_STORAGE_KEY } from '../shared/lib/i18n'
import { startSession, useSession } from '../shared/lib/session'
import { toast } from '../shared/ui'
import { RequireSession } from '../features/auth/components/require-session'
import { setMemberships } from '../features/tenants'
import { usePermissionStore } from '../features/tenants/model/permissions'
import { AccountChangeCleanup, Providers, SignedOutLocale } from './providers'

vi.mock('../shared/lib/i18n', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadLocale: vi.fn(() => Promise.resolve()),
}))

const accountOf = (id: string) => ({
  id,
  email: `${id}@x.test`,
  firstName: null,
  lastName: null,
  publicName: null,
  locale: null,
  theme: null,
  mfaEnabled: false,
})

class FakeChannel {
  static all: FakeChannel[] = []
  private listeners: ((event: { data: unknown }) => void)[] = []
  constructor(readonly name: string) {
    FakeChannel.all.push(this)
  }
  addEventListener(_type: 'message', listener: (event: { data: unknown }) => void) {
    this.listeners.push(listener)
  }
  postMessage(data: unknown) {
    for (const other of FakeChannel.all) {
      if (other === this || other.name !== this.name) continue
      for (const listener of other.listeners) queueMicrotask(() => listener({ data }))
    }
  }
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  window.sessionStorage.clear()
  useSession.setState({ status: 'ready', account: null })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Providers', () => {
  it('closes the notifications of an account another account replaces', async () => {
    useSession.setState({ status: 'ready', account: accountOf('a') })
    render(
      <Providers>
        <p>page</p>
      </Providers>,
    )
    const warning = 'No confirmed account uses the email address nobody@x.test.'
    act(() => {
      toast.add({ type: 'warning', title: warning, timeout: 0 })
    })
    expect(await screen.findByText(warning)).toBeDefined()

    act(() => useSession.setState({ account: accountOf('b') }))

    await vi.waitFor(() => expect(screen.queryByText(warning)).toBeNull())
  })
})

describe('resuming the panel', () => {
  it.each([
    { result: 'sign-out', nextAccount: null, restored: false },
    { result: 'the same account', nextAccount: 'a', restored: false },
    { result: 'another account', nextAccount: 'b', restored: true },
  ])(
    'checks the session before showing a protected page after $result',
    async ({ nextAccount, restored }) => {
      const me = (id: string) => Response.json({ ...accountOf(id), signInMethods: ['password'] })
      const invalid = () => Response.json({ code: 'session.invalid' }, { status: 401 })
      const resume = Promise.withResolvers<Response>()
      const fetch = vi
        .fn<(request: Request) => Promise<Response>>()
        .mockResolvedValueOnce(me('a'))
        .mockReturnValueOnce(resume.promise)
        .mockImplementation(() => Promise.resolve(invalid()))
      vi.stubGlobal('fetch', fetch)
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
      let client!: QueryClient
      function Capture() {
        client = useQueryClient()
        return null
      }
      try {
        await startSession()
        render(
          <Providers>
            <Capture />
            <MemoryRouter initialEntries={['/order']}>
              <Routes>
                <Route path="/login" element={<h1>Sign in</h1>} />
                <Route path="/" element={<h1>Home</h1>} />
                <Route
                  path="/order"
                  element={
                    <RequireSession>
                      <h1>Private order</h1>
                      <label>
                        Order note <input />
                      </label>
                      {createPortal(<h2>Private order details</h2>, document.body)}
                    </RequireSession>
                  }
                />
              </Routes>
            </MemoryRouter>
          </Providers>,
        )
        const key = ['tenant', 'con-a', 'orders']
        client.setQueryData(key, { email: 'private@example.test' })
        act(() => setMemberships([]))
        expect(screen.getByRole('heading', { name: 'Private order' })).toBeTruthy()
        const notice = 'Notification about the private order'
        act(() => {
          toast.add({ type: 'warning', title: notice, timeout: 0 })
        })
        expect(await screen.findByText(notice)).toBeTruthy()
        const user = userEvent.setup()
        await user.type(screen.getByRole('textbox', { name: 'Order note' }), 'draft')

        act(() => {
          if (restored)
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
          else {
            visibility.mockReturnValue('hidden')
            document.dispatchEvent(new Event('visibilitychange'))
          }
        })
        expect(screen.queryByRole('heading', { name: 'Private order' })).toBeNull()
        expect(screen.queryByRole('heading', { name: 'Private order details' })).toBeNull()
        expect(screen.queryByText(notice)).toBeNull()
        expect(fetch).toHaveBeenCalledTimes(1)

        act(() => {
          visibility.mockReturnValue('visible')
          if (restored)
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
          else document.dispatchEvent(new Event('visibilitychange'))
        })
        expect(screen.queryByRole('heading', { name: 'Private order' })).toBeNull()
        expect(screen.queryByRole('heading', { name: 'Private order details' })).toBeNull()
        expect(screen.queryByText(notice)).toBeNull()
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
        const request = fetch.mock.calls[1]?.[0]
        expect(request).toMatchObject({ method: 'GET', credentials: 'include', cache: 'no-store' })
        expect(request?.url).toMatch(/\/me$/)

        await act(async () => {
          resume.resolve(nextAccount ? me(nextAccount) : invalid())
          await resume.promise
        })
        if (nextAccount === 'a') {
          expect(await screen.findByRole('heading', { name: 'Private order' })).toBeTruthy()
          expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Order note' }).value).toBe(
            'draft',
          )
          expect(client.getQueryData(key)).toBeDefined()
        } else {
          expect(
            await screen.findByRole('heading', { name: nextAccount ? 'Home' : 'Sign in' }),
          ).toBeTruthy()
          expect(screen.queryByText('Private order details')).toBeNull()
          expect(client.getQueryData(key)).toBeUndefined()
          expect(usePermissionStore.getState().memberships).toBeNull()
        }
      } finally {
        act(() => toast.close())
        visibility.mockRestore()
      }
    },
  )
})

describe('AccountChangeCleanup', () => {
  const setup = () => {
    const onChange = vi.fn()
    render(<AccountChangeCleanup onChange={onChange} />)
    return onChange
  }

  it('clears on sign-out', () => {
    useSession.setState({ account: accountOf('a') })
    const onChange = setup()

    act(() => useSession.setState({ account: null }))

    expect(onChange).toHaveBeenCalledOnce()
  })

  it("clears when another account's session replaces the current one", () => {
    useSession.setState({ account: accountOf('a') })
    const onChange = setup()

    act(() => useSession.setState({ account: accountOf('b') }))

    expect(onChange).toHaveBeenCalledOnce()
  })

  it('keeps everything on a refresh of the same account, or the first sign-in', () => {
    const onChange = setup()

    act(() => useSession.setState({ account: accountOf('a') }))
    act(() => useSession.setState({ account: accountOf('a') }))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('an account change announced by another tab clears the query cache and the permissions', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ ...accountOf('b'), signInMethods: ['password'] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        ),
      ),
    )
    let queryClient!: QueryClient
    function Capture() {
      queryClient = useQueryClient()
      return null
    }
    useSession.setState({ status: 'ready', account: accountOf('a') })
    render(
      <Providers>
        <Capture />
      </Providers>,
    )
    await startSession()
    // The tab shows account a again; account b signs in elsewhere.
    useSession.setState({ account: accountOf('a') })
    queryClient.setQueryData(['tenant', 'con-a'], { name: 'a' })
    setMemberships([])
    expect(queryClient.getQueryData(['tenant', 'con-a'])).toBeDefined()

    new FakeChannel('opos-panel-session').postMessage({ accountId: 'b' })

    await vi.waitFor(() => expect(useSession.getState().account?.id).toBe('b'))
    expect(queryClient.getQueryData(['tenant', 'con-a'])).toBeUndefined()
    expect(usePermissionStore.getState().memberships).toBeNull()
  })
})

describe('SignedOutLocale', () => {
  beforeEach(() => {
    // A browser asking for English, which the signed-out screens never follow by themselves.
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US', 'en'])
    vi.mocked(loadLocale).mockClear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('switches back to Polish when the session ends', () => {
    useSession.setState({ account: accountOf('a') })
    render(<SignedOutLocale />)

    act(() => useSession.setState({ account: null }))

    expect(loadLocale).toHaveBeenCalledExactlyOnceWith('pl')
  })

  it('switches back to the language chosen in this browser when the session ends', () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en')
    useSession.setState({ account: accountOf('a') })
    render(<SignedOutLocale />)

    act(() => useSession.setState({ account: null }))

    expect(loadLocale).toHaveBeenCalledExactlyOnceWith('en')
  })

  it('leaves the language to the account while there is a session', () => {
    useSession.setState({ account: null })
    render(<SignedOutLocale />)

    act(() => useSession.setState({ account: accountOf('a') }))
    act(() => useSession.setState({ account: accountOf('b') }))

    expect(loadLocale).not.toHaveBeenCalled()
  })
})
