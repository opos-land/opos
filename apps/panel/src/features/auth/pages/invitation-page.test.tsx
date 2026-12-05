import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { ORPCError } from '@orpc/client'
import {
  createBrowserRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
  useLocation,
} from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '../../../shared/lib/session'
import { InvitationPage } from './invitation-page'

const api = vi.hoisted(() => ({
  preview: vi.fn(),
  accept: vi.fn(),
}))

vi.mock('../api/invitations', () => ({
  invitationPreviewOptions: () => ({ queryKey: ['preview'], queryFn: api.preview }),
  acceptInvitationOptions: () => ({ mutationFn: api.accept }),
  membershipsKey: () => ['memberships'],
}))

const preview = {
  email: 'invitee@x.test',
  tenant: { name: 'Convention A' },
  validUntil: '2027-01-01T00:00:00.000Z',
}

function Probe() {
  const location = useLocation()
  return <p>at {location.pathname + location.search + location.hash}</p>
}

/** The address bar of the invitation route, apart from the pages it navigates to. */
function Address() {
  const location = useLocation()
  return <p data-testid="address">{location.pathname + location.search + location.hash}</p>
}

function renderInvitation(entry = '/invitation#token=t-1') {
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route
              path="/invitation"
              element={
                <>
                  <InvitationPage />
                  <Address />
                </>
              }
            />
            <Route path="*" element={<Probe />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nProvider>,
  )
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  localStorage.clear()
  api.preview.mockReset().mockImplementation(() => new Promise(() => undefined))
  api.accept.mockReset()
})

afterEach(cleanup)

describe('InvitationPage', () => {
  // After the hash, the browser never sends the token, so no access log holds it.
  it('keeps the token from after the hash, then drops it from the address', async () => {
    useSession.setState({ status: 'ready', account: null })

    renderInvitation()

    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe('/invitation'))
    expect(localStorage.getItem('opos-panel-invitation')).toBe(JSON.stringify({ token: 't-1' }))
    expect(api.preview).toHaveBeenCalled()
  })

  // In a tab already on this page, a link changes only the hash: the browser loads nothing again,
  // adds an entry with no state, which the router keys `default` as it did the first page, and
  // pops it.
  it('keeps the token of a link opened in the same tab', async () => {
    useSession.setState({ status: 'ready', account: null })
    window.history.replaceState(null, '', '/invitation#token=t-1')
    const router = createBrowserRouter([{ path: '/invitation', element: <InvitationPage /> }])
    render(
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </I18nProvider>,
    )
    await waitFor(() => expect(window.location.hash).toBe(''))

    act(() => {
      window.history.pushState(null, '', '/invitation#token=t-2')
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    })

    await waitFor(() => expect(window.location.hash).toBe(''))
    expect(localStorage.getItem('opos-panel-invitation')).toBe(JSON.stringify({ token: 't-2' }))
    router.dispose()
  })

  it('takes no token from the query, which reaches the server', () => {
    useSession.setState({ status: 'ready', account: null })

    renderInvitation('/invitation?token=t-1')

    expect(
      screen.getByText("Open the invitation link from your email to join a convention's team."),
    ).toBeTruthy()
    expect(api.preview).not.toHaveBeenCalled()
  })

  it('offers to try again, and no sign-in options, when the account could not be asked for', () => {
    useSession.setState({ status: 'unavailable', account: null })

    render(
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter initialEntries={['/invitation#token=t-1']}>
            <InvitationPage />
          </MemoryRouter>
        </QueryClientProvider>
      </I18nProvider>,
    )

    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.queryByText('I already have an account')).toBeNull()
  })

  it('keeps the preview for a session that waits for its code, and offers to finish signing in', async () => {
    api.preview.mockResolvedValue(preview)
    useSession.setState({ status: 'mfa-required', account: null })

    renderInvitation()

    expect(await screen.findByText(/invited to the organizing team/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Finish signing in' }).getAttribute('href')).toBe(
      '/auth/mfa?redirect=%2Finvitation',
    )
    expect(screen.queryByText('I already have an account')).toBeNull()
  })

  it('leads to the code screen, back to this page, which keeps its token, when accepting wants the code', async () => {
    api.preview.mockResolvedValue(preview)
    api.accept.mockRejectedValue(new ORPCError('session.mfa-required', { status: 401 }))
    useSession.setState({
      status: 'ready',
      account: {
        id: 'a',
        email: 'invitee@x.test',
        firstName: null,
        lastName: null,
        publicName: null,
        locale: null,
        theme: null,
        mfaEnabled: true,
      },
    })

    renderInvitation()

    expect(await screen.findByText('at /auth/mfa?redirect=%2Finvitation')).toBeTruthy()
  })
})
