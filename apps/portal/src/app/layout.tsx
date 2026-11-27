import { Trans } from '@lingui/react/macro'
import { Link, Outlet, useLocation } from 'react-router'
import { AccountLocale } from '../features/account'
import { MFA_PATH, MfaGate, mfaPath, mfaReturnFor } from '../features/auth'
import { ConsentBanner, ConsentSettingsLink } from '../features/consent'
import { LanguageSwitcher } from '../features/language'
import { AccountTheme, ThemeToggle } from '../features/theme'
import { PRIVACY_PATH, TERMS_PATH } from '../shared/config/routes'
import { useSession } from '../shared/lib/session'
import { linkClass } from '../shared/ui'

const holdsToken = (search: string) => new URLSearchParams(search).has('token_hash')

/**
 * The frame of every portal screen, laid out for a 360 px phone first: the platform's
 * name, the way to the account or to sign-in, the language switcher, the theme toggle, the content in one column, the
 * privacy policy and settings in the footer, and the consent banner while it asks.
 */
export function Layout() {
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const location = useLocation()

  return (
    <div className="flex min-h-screen flex-col">
      {account && <AccountLocale />}
      {account && <AccountTheme />}
      <MfaGate />
      <header className="border-b">
        <nav className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
          <Link to="/" className="text-lg font-semibold tracking-wide">
            <Trans>OPOS</Trans>
          </Link>
          <div className="flex items-center gap-2.5 whitespace-nowrap sm:gap-4">
            {status !== 'loading' &&
              (account ? (
                <>
                  <Link to="/schedule" className={linkClass}>
                    <Trans>My schedule</Trans>
                  </Link>
                  <Link to="/account" className={linkClass}>
                    <Trans>Account</Trans>
                  </Link>
                </>
              ) : status === 'mfa-required' ? (
                // A session that waits for its code is not signed in; the way on is the code screen.
                // On a link's page the token is unspent and its own button leads there.
                location.pathname !== MFA_PATH &&
                !(location.pathname === '/auth/confirm' && holdsToken(location.search)) && (
                  <Link to={mfaPath(mfaReturnFor(location))} className={linkClass}>
                    <Trans>Finish signing in</Trans>
                  </Link>
                )
              ) : (
                <Link to="/login" className={linkClass}>
                  <Trans>Sign in</Trans>
                </Link>
              ))}
            <div className="flex items-center gap-1.5">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4">
        <Outlet />
      </main>
      <footer className="text-muted-foreground border-t">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm">
          <p>
            <Trans>OPOS is free for conventions.</Trans>
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <ConsentSettingsLink />
            <Link to={TERMS_PATH} className={linkClass}>
              <Trans>Terms</Trans>
            </Link>
            <Link to={PRIVACY_PATH} className={linkClass}>
              <Trans>Privacy policy</Trans>
            </Link>
          </div>
        </div>
      </footer>
      <ConsentBanner />
    </div>
  )
}
