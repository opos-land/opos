import { Trans, useLingui } from '@lingui/react/macro'
import { errorCodes } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import { ErrorMessage, Loading, FormSkeleton } from '../../../shared/ui'
import { AuthLayout } from '../components/auth-layout'
import { GoogleButton } from '../components/google-button'
import { SignInForm } from '../components/sign-in-form'
import { safeRedirect } from '../model/redirect'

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

  if (status === 'loading') {
    return (
      <AuthLayout title={<Trans>Sign in to the organizer panel</Trans>}>
        <Loading>
          <FormSkeleton fields={2} />
        </Loading>
      </AuthLayout>
    )
  }
  const returned = returnedError(params.get('error'))
  if (account && returned) {
    // A Google round trip started while signed in (re-authenticating) failed.
    return (
      <AuthLayout title={<Trans>Sign in to the organizer panel</Trans>}>
        <ErrorMessage error={returned} />
        <Link to={returnTo} className="text-body underline">
          <Trans>Continue</Trans>
        </Link>
      </AuthLayout>
    )
  }
  if (account) return <Navigate to={returnTo} replace />

  return (
    <AuthLayout title={<Trans>Sign in to the organizer panel</Trans>}>
      <ErrorMessage error={returned} />
      <SignInForm onSignedIn={() => void navigate(returnTo, { replace: true })} />
      <Link to="/forgot-password" className="text-primary text-body underline">
        <Trans>Forgot your password?</Trans>
      </Link>
      <p className="text-muted-foreground text-center text-caption">
        <Trans>or</Trans>
      </p>
      <GoogleButton returnTo={returnTo} />
      <p className="text-muted-foreground text-body">
        {t`Organizers join a convention's team through an invitation sent by email. The link in it lets you create an account here.`}
      </p>
    </AuthLayout>
  )
}
