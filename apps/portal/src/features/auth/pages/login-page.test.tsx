import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { LoginPage } from './login-page'

const renderLogin = (search: string) =>
  renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="*" element={<p>signed in</p>} />
    </Routes>,
    { url: `/login${search}` },
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  useSession.setState({ status: 'ready', account: null })
})

afterEach(cleanup)

describe('LoginPage ?error=', () => {
  it('shows the code of a failed Google sign-in through the catalog', () => {
    renderLogin('?error=auth.google-failed')

    expect(screen.getByRole('alert').textContent).toBe('Signing in with Google failed. Try again.')
  })

  it.each(['auth.otp_expired', 'auth.over_request_rate_limit'])('shows %s', (code) => {
    renderLogin(`?error=${code}`)

    expect(screen.getByRole('alert')).toBeTruthy()
  })

  it('shows no raw text for a value that is no code of the API', () => {
    renderLogin('?error=access_denied%20<b>boom</b>')

    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.body.textContent).not.toContain('boom')
  })

  it('shows nothing without an error', () => {
    renderLogin('')

    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy()
  })

  it('still offers the form while the API cannot be reached', () => {
    useSession.setState({ status: 'unavailable', account: null })
    renderLogin('')

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Create an account' })).toBeTruthy()
  })

  it('carries the page to return to into the way to registration', () => {
    renderLogin('?redirect=%2Faccount%2Fprofile')

    expect(screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe(
      '/register?redirect=%2Faccount%2Fprofile',
    )
  })

  it('carries the page to return to into the way to a password reset', () => {
    renderLogin('?redirect=%2Fconvention-a')

    expect(screen.getByRole('link', { name: 'Forgot your password?' }).getAttribute('href')).toBe(
      '/forgot-password?redirect=%2Fconvention-a',
    )
  })

  it('leaves a browser holding a session for the page it asked for', () => {
    useSession.setState({
      status: 'ready',
      account: {
        id: 'a',
        email: 'a@x.test',
        firstName: null,
        lastName: null,
        publicName: null,
        locale: null,
        theme: null,
        mfaEnabled: false,
      },
    })
    renderLogin('?redirect=%2Faccount%2Fprofile')

    expect(screen.getByText('signed in')).toBeTruthy()
  })

  describe('with a session', () => {
    beforeEach(() => {
      useSession.setState({
        status: 'ready',
        account: {
          id: 'a',
          email: 'a@x.test',
          firstName: null,
          lastName: null,
          publicName: null,
          locale: null,
          theme: null,
          mfaEnabled: false,
        },
      })
    })

    it('shows a failed Google confirmation and a way back instead of leaving', () => {
      renderLogin('?error=auth.google-failed&redirect=%2Faccount%2Fprofile')

      expect(screen.getByRole('alert').textContent).toBe(
        'Signing in with Google failed. Try again.',
      )
      expect(screen.getByRole('link', { name: 'Continue' }).getAttribute('href')).toBe(
        '/account/profile',
      )
      expect(screen.queryByText('signed in')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull()
    })

    it('leads back to the page alone, without the query only a successful return carries', () => {
      renderLogin(
        `?error=auth.google-failed&redirect=${encodeURIComponent('/account?confirm=deletion#delete')}`,
      )

      expect(screen.getByRole('link', { name: 'Continue' }).getAttribute('href')).toBe('/account')
    })

    it('leads back to the start page when the flow started there, as the API names it', () => {
      renderLogin('?error=auth.google-failed&redirect=%2F')

      expect(screen.getByRole('link', { name: 'Continue' }).getAttribute('href')).toBe('/')
    })

    it.each(['/.//evil.test', '/..//evil.test', '/%2e//evil.test'])(
      'does not lead off the site for %s',
      (value) => {
        renderLogin(`?error=auth.google-failed&redirect=${encodeURIComponent(value)}`)

        expect(screen.getByRole('link', { name: 'Continue' }).getAttribute('href')).toBe('/account')
      },
    )

    it('leaves at once for a value that is no code of the API', () => {
      renderLogin('?error=access_denied')

      expect(screen.getByText('signed in')).toBeTruthy()
    })
  })
})

describe('LoginPage while the session is asked for', () => {
  it('waits under its own heading, with one status and no control of its form yet', () => {
    useSession.setState({ status: 'loading', account: null })
    const { container } = renderLogin('')

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    // The page has no way back; a block for one would be hidden and have no role: only its slot
    // finds it.
    expect(container.querySelector('[data-slot=skeleton-back]')).toBeNull()
  })
})
