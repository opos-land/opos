import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { useId } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { AccountLocale } from '../features/account'
import { MFA_PATH, MfaGate, mfaPath, mfaReturnFor } from '../features/auth'
import { ConsentBanner, ConsentSettingsLink } from '../features/consent'
import { LanguageSwitcher } from '../features/language'
import { AccountTheme, ThemeToggle } from '../features/theme'
import { PRIVACY_PATH, TERMS_PATH } from '../shared/config/routes'
import { useSession } from '../shared/lib/session'
import { buttonVariants } from '../shared/ui'

/** A link of the header: the weight of a name of a place to go, underlined as every link. */
const navLink = 'text-primary font-semibold underline decoration-1 underline-offset-4'
const footerLink = 'underline decoration-1 underline-offset-4'

const holdsToken = (search: string) => new URLSearchParams(search).has('token_hash')

/**
 * The frame of every portal screen, laid out for a 360 px phone first: the platform's name, the
 * way to the account or to sign-in and the theme toggle; the page, whose plate runs across the
 * window; in the footer what the platform gives a convention, said to a visitor, then the privacy
 * settings, the terms, the privacy policy and a visitor's choice of a language; and the consent
 * banner while it asks. The header and the footer hold what they show in the screen's column.
 */
export function Layout() {
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const location = useLocation()
  const organizersId = useId()
  // No account is signed in, and that is known: a session waiting for its code is none yet.
  const visitor = status !== 'loading' && !account

  return (
    <div className="flex min-h-screen flex-col">
      {account && <AccountLocale />}
      {account && <AccountTheme />}
      <MfaGate />
      <header className="border-b">
        <nav className="page-column flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 lg:py-3.5">
          <Link
            to="/"
            className="text-lg font-bold tracking-wide lg:text-[1.375rem] lg:font-extrabold"
          >
            <Trans>OPOS</Trans>
          </Link>
          <div className="flex items-center gap-2.5 whitespace-nowrap sm:gap-4 lg:gap-5">
            {status !== 'loading' &&
              (account ? (
                <>
                  <Link to="/schedule" className={navLink}>
                    <Trans>My schedule</Trans>
                  </Link>
                  <Link to="/account" className={navLink}>
                    <Trans>Account</Trans>
                  </Link>
                </>
              ) : status === 'mfa-required' ? (
                // A session that waits for its code is not signed in; the way on is the code screen.
                // On a link's page the token is unspent and its own button leads there.
                location.pathname !== MFA_PATH &&
                !(location.pathname === '/auth/confirm' && holdsToken(location.search)) && (
                  <Link to={mfaPath(mfaReturnFor(location))} className={navLink}>
                    <Trans>Finish signing in</Trans>
                  </Link>
                )
              ) : (
                <>
                  <Link to="/login" className={navLink}>
                    <Trans>Sign in</Trans>
                  </Link>
                  {/* A phone's header has no room for it: there the page's own plate offers it. */}
                  <Link
                    to="/register"
                    className={cn(
                      buttonVariants({ size: 'sm' }),
                      'hidden h-10 px-4 lg:inline-flex',
                    )}
                  >
                    <Trans>Create an account</Trans>
                  </Link>
                </>
              ))}
            <ThemeToggle />
          </div>
        </nav>
      </header>
      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
      <footer className="text-muted-foreground lg:bg-card border-t text-sm">
        <div className="page-column flex flex-col gap-4 pt-5 pb-4 lg:gap-8 lg:pt-10 lg:pb-6">
          {visitor && (
            <section
              aria-labelledby={organizersId}
              className="flex max-w-xl flex-col items-start gap-2.5"
            >
              <h2 id={organizersId} className="text-foreground text-base font-bold">
                <Trans>Running a convention?</Trans>
              </h2>
              <p>
                <Trans>
                  A convention runs its team, editions, programme and ticket sales in the organizer
                  panel. Ticket payments go straight to the convention’s own payment provider
                  account: OPOS never holds the money.
                </Trans>
              </p>
            </section>
          )}
          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-x-4 gap-y-2',
              visitor && 'border-t pt-4 lg:pt-5',
            )}
          >
            <p>
              <Trans>OPOS is free for conventions.</Trans>
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:gap-x-5">
              <ConsentSettingsLink />
              <Link to={TERMS_PATH} className={footerLink}>
                <Trans>Terms</Trans>
              </Link>
              <Link to={PRIVACY_PATH} className={footerLink}>
                <Trans>Privacy policy</Trans>
              </Link>
              {/* An account chooses its language on the account page, a visitor here. */}
              {visitor && <LanguageSwitcher />}
            </div>
          </div>
        </div>
      </footer>
      <ConsentBanner />
    </div>
  )
}
