import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { Link, Outlet, useLocation } from 'react-router'
import { AccountLocale } from '../features/account'
import { MFA_PATH, MfaGate, mfaPath, mfaReturnFor } from '../features/auth'
import { ConsentBanner, ConsentSettingsLink } from '../features/consent'
import { LanguageSwitcher } from '../features/language'
import { useOrganizer } from '../features/preview'
import { AccountTheme, ThemeToggle } from '../features/theme'
import { MY_ORDERS_PATH, ORGANIZERS_PATH, PRIVACY_PATH, TERMS_PATH } from '../shared/config/routes'
import { panelUrl } from '../shared/lib/panel'
import { useSession } from '../shared/lib/session'
import { buttonVariants, LinkSkeleton, Logo } from '../shared/ui'

/** A link of the header: the weight of a name of a place to go, underlined as every link. */
const navLink = 'text-primary font-semibold underline decoration-1 underline-offset-4'
const footerLink = 'underline decoration-1 underline-offset-4'

const holdsToken = (hash: string) => new URLSearchParams(hash.replace(/^#/, '')).has('token_hash')

/**
 * The frame of every portal screen, laid out for a 360 px phone first: the platform's logo, the
 * way to the panel for an account in the team of a convention, the ways to the account's orders
 * and to the account, or to sign-in, and the theme toggle; the page; in the footer the way to what
 * OPOS gives a convention, the privacy settings, the terms, the privacy policy and a visitor's
 * choice of a language; and the consent banner while it asks. The header and the footer hold what
 * they show in the screen's column; the header stays at the top of the window as the page scrolls.
 */
export function Layout() {
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const location = useLocation()
  const organizer = useOrganizer()
  // No account is signed in, and that is known: a session waiting for its code is none yet.
  const visitor = status !== 'loading' && !account

  return (
    <div className="flex min-h-screen flex-col">
      {account && <AccountLocale />}
      {account && <AccountTheme />}
      <MfaGate />
      <header className="bg-background sticky top-0 z-30 border-b">
        <nav className="page-column flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 lg:py-3.5">
          <Link to="/">
            <Logo className="h-9 w-auto lg:h-11" />
            <span className="sr-only">
              <Trans>OPOS</Trans>
            </span>
          </Link>
          <div className="flex items-center gap-2.5 whitespace-nowrap sm:gap-4 lg:gap-5">
            {status === 'loading' ? (
              <LinkSkeleton />
            ) : account ? (
              <>
                {/* The panel shares the portal's sign-in: the link opens it signed in. */}
                {/* A phone's header has room for a word; the name read out is the full one. */}
                {organizer && (
                  <a href={panelUrl()} className={navLink}>
                    <span aria-hidden className="sm:hidden">
                      <Trans>Panel</Trans>
                    </span>
                    <span className="sr-only sm:not-sr-only">
                      <Trans>Organizer panel</Trans>
                    </span>
                  </a>
                )}
                <Link to={MY_ORDERS_PATH} className={navLink}>
                  <span aria-hidden className="sm:hidden">
                    <Trans>Orders</Trans>
                  </span>
                  <span className="sr-only sm:not-sr-only">
                    <Trans>My orders</Trans>
                  </span>
                </Link>
                <Link to="/account" className={navLink}>
                  <Trans>Account</Trans>
                </Link>
              </>
            ) : status === 'mfa-required' ? (
              // A session that waits for its code is not signed in; the way on is the code screen.
              // On a link's page the token is unspent and its own button leads there.
              location.pathname !== MFA_PATH &&
              !(location.pathname === '/auth/confirm' && holdsToken(location.hash)) && (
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
                  className={cn(buttonVariants({ size: 'sm' }), 'hidden h-10 px-4 lg:inline-flex')}
                >
                  <Trans>Create an account</Trans>
                </Link>
              </>
            )}
            <ThemeToggle />
          </div>
        </nav>
      </header>
      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
      <footer className="text-muted-foreground lg:bg-card border-t text-sm">
        <div className="page-column flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-5 pb-4 lg:py-6">
          <p>
            <Trans>OPOS is free for conventions.</Trans>
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:gap-x-5">
            <Link to={ORGANIZERS_PATH} className={footerLink}>
              <Trans>Running a convention?</Trans>
            </Link>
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
      </footer>
      <ConsentBanner />
    </div>
  )
}
