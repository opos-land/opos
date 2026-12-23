import { Trans, useLingui } from '@lingui/react/macro'
import { type ReactNode, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useSession } from '../../../shared/lib/session'
import {
  Button,
  ErrorMessage,
  FRAME_CLASSES,
  FRAME_HEADER_CLASSES,
  FRAME_TABS_CLASSES,
} from '../../../shared/ui'
import { cn } from '../../../shared/lib/utils'
import { signOut } from '../../auth'
import { LanguageSwitcher } from '../../language'
import { ThemeToggle } from '../../theme'

/**
 * The frame of every screen behind sign-in: the application's name, the signed-in account, the
 * language switcher, the theme toggle and the sign-out, which an account with no access needs as much as an admin.
 */
export function AdminFrame({ children }: { children: ReactNode }) {
  const account = useSession((state) => state.account)
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const leave = async () => {
    setError(null)
    setLeaving(true)
    const failure = await signOut()
    setLeaving(false)
    if (failure) setError(failure)
  }

  return (
    <div className={FRAME_CLASSES}>
      <header className={FRAME_HEADER_CLASSES}>
        <p className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">
          <Trans>OPOS administration</Trans>
        </p>
        <div className="flex items-center gap-2">
          {account && <span className="text-muted-foreground text-sm">{account.email}</span>}
          <LanguageSwitcher />
          <ThemeToggle />
          <Button variant="outline" disabled={leaving} onClick={() => void leave()}>
            <Trans>Sign out</Trans>
          </Button>
        </div>
      </header>
      <ErrorMessage error={error} />
      {children}
    </div>
  )
}

/**
 * The screens of an admin, shown only behind AdminGate, as tabs on one line: the open one is the
 * paper's own, open toward the screen under it. A convention's own page and the form of a new one
 * belong to the conventions, which the start page lists.
 */
export function AdminNavigation() {
  const { t } = useLingui()
  const { pathname } = useLocation()
  const links = [
    {
      to: '/',
      label: t`Conventions`,
      current: pathname === '/' || pathname.startsWith('/conventions/'),
    },
    { to: '/statistics', label: t`Statistics`, current: pathname === '/statistics' },
    {
      to: '/two-factor-reset',
      label: t`Two-factor reset`,
      current: pathname === '/two-factor-reset',
    },
    {
      to: '/profile-reports',
      label: t`Profile reports`,
      current: pathname.startsWith('/profile-reports'),
    },
    { to: '/profiles', label: t`Profiles`, current: pathname.startsWith('/profiles') },
    { to: '/log', label: t`Log`, current: pathname === '/log' },
  ]

  return (
    <nav aria-label={t`Administration`} className={FRAME_TABS_CLASSES}>
      {links.map(({ to, label, current }) => (
        <Link
          key={to}
          to={to}
          aria-current={current ? 'page' : undefined}
          className={cn(
            'shrink-0 rounded-t-lg border px-3 py-1.5 text-sm whitespace-nowrap focus-visible:-outline-offset-2',
            current
              ? 'border-x-border border-t-border bg-background text-foreground border-b-transparent font-bold'
              : 'border-b-border text-muted-foreground hover:text-foreground border-x-transparent border-t-transparent font-medium',
          )}
        >
          {label}
        </Link>
      ))}
      {/* The line the tabs stand on runs on to the edge. */}
      <span aria-hidden className="grow border-b" />
    </nav>
  )
}
