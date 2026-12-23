import { cn } from 'cn'
import { Trans, useLingui } from '@lingui/react/macro'
import { errorCodes } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import { ErrorMessage, linkClass } from '../../../shared/ui'
import { AuthCard, AuthCardSkeleton } from '../components/auth-card'
import { GoogleButton } from '../components/google-button'
import { SignInForm } from '../components/sign-in-form'
import { safeRedirect, withRedirect } from '../model/redirect'

/**
 * The code a failed Google sign-in puts in `?error=`, as an error the catalog can
 * show. A value that is no code of the API shows nothing: no text of the address reaches the page.
 */
function returnedError(value: string | null) {
  const code = errorCodes.find((known) => known === value)
  return code ? new ORPCError(code, { status: 400 }) : null
}

export function LoginPage() {
  const { t } = useLingui()
  usePageTitle(t`Sign in`)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const returnTo = safeRedirect(params.get('redirect'))

  if (status === 'loading') return <AuthCardSkeleton title={<Trans>Sign in</Trans>} fields={2} />
  const returned = returnedError(params.get('error'))
  if (account && returned) {
    // A Google round trip started while signed in (confirming a deletion, re-authenticating)
    // failed. The way back is the page alone: the query of the target is what only a successful
    // return may carry, as `/account?confirm=deletion` offers the deletion.
    const page = new URL(returnTo, window.location.origin).pathname
    return (
      <AuthCard title={<Trans>Sign in</Trans>}>
        <ErrorMessage error={returned} />
        <Link to={page} className={linkClass}>
          <Trans>Continue</Trans>
        </Link>
      </AuthCard>
    )
  }
  if (account) return <Navigate to={returnTo} replace />

  return (
    <AuthCard title={<Trans>Sign in</Trans>}>
      <ErrorMessage error={returned} />
      <SignInForm
        returnTo={returnTo}
        onSignedIn={() => void navigate(returnTo, { replace: true })}
      />
      <Link to={withRedirect('/forgot-password', returnTo)} className={cn(linkClass, 'text-body')}>
        <Trans>Forgot your password?</Trans>
      </Link>
      <p className="text-muted-foreground text-center text-body">
        <Trans>or</Trans>
      </p>
      <GoogleButton returnTo={returnTo} />
      <p className="text-body">
        <Trans>
          No account yet?{' '}
          <Link to={withRedirect('/register', returnTo)} className={linkClass}>
            Create an account
          </Link>
        </Trans>
      </p>
    </AuthCard>
  )
}
