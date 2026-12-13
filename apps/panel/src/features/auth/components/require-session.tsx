import { Activity, type ReactNode, useEffect } from 'react'
import { Navigate, useLocation } from 'react-router'
import { startSession, useSession } from '../../../shared/lib/session'
import { ShellSkeleton, UnavailableView } from '../../../shared/ui'
import { mfaPath, mfaReturnFor } from '../model/mfa-return'
import { loginPath } from '../model/redirect'
import { isAnotherAccount, rememberShownAccount } from '../model/shown-account'

/**
 * A page for signed-in members: a skeleton of the frame while the account is asked for, never
 * the sign-in screen; an offer to try again when the API could not be reached, which signs nobody
 * out; the code screen for a session waiting for its code, which shows no account data; the
 * sign-in screen once it is clear there is no session. The page belongs to the account the tab
 * showed before: another account, signed in here or in another tab, starts from `/`.
 */
export function RequireSession({ children }: { children: ReactNode }) {
  const pageInactive = useSession((state) => state.pageInactive)
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const location = useLocation()
  const anotherAccount = account !== null && isAnotherAccount(account.id)

  useEffect(() => {
    if (!pageInactive && status === 'ready' && account) rememberShownAccount(account.id)
  }, [account, pageInactive, status])

  const checking = pageInactive || status === 'loading'
  if (!checking && status === 'mfa-required') {
    return <Navigate to={mfaPath(mfaReturnFor(location))} replace />
  }
  const unavailable = status === 'unavailable'
  if (!checking && !unavailable) {
    if (!account) return <Navigate to={loginPath(location.pathname + location.search)} replace />
    if (anotherAccount && location.pathname !== '/') return <Navigate to="/" replace />
  }

  return (
    <>
      {account && (!anotherAccount || location.pathname === '/') && (
        <Activity key={account.id} mode={checking || unavailable ? 'hidden' : 'visible'}>
          {children}
        </Activity>
      )}
      {checking ? (
        <ShellSkeleton />
      ) : unavailable ? (
        <UnavailableView onRetry={() => void startSession()} />
      ) : null}
    </>
  )
}
