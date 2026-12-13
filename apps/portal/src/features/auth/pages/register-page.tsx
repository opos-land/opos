import { Trans, useLingui } from '@lingui/react/macro'
import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import { linkClass } from '../../../shared/ui'
import { AuthCard, AuthCardSkeleton } from '../components/auth-card'
import { GoogleButton } from '../components/google-button'
import { RegisterForm } from '../components/register-form'
import { ResendConfirmation } from '../components/resend-confirmation'
import { loginPath, safeRedirect } from '../model/redirect'

export function RegisterPage() {
  const { t } = useLingui()
  usePageTitle(t`Create an account`)
  const [params] = useSearchParams()
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const returnTo = safeRedirect(params.get('redirect'))

  if (status === 'loading') {
    return (
      <AuthCardSkeleton
        title={<Trans>Create an account</Trans>}
        lead={<Trans>One account for every convention on OPOS.</Trans>}
        fields={2}
      />
    )
  }
  if (account) return <Navigate to={returnTo} replace />

  if (sentTo) {
    return (
      <AuthCard title={<Trans>Check your inbox</Trans>}>
        <p>
          <Trans>
            We sent a confirmation link to {sentTo}. Open it to confirm your email address and
            choose your password. The link works for one hour.
          </Trans>
        </p>
        <ResendConfirmation email={sentTo} returnTo={returnTo} />
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title={<Trans>Create an account</Trans>}
      lead={<Trans>One account for every convention on OPOS.</Trans>}
    >
      <RegisterForm returnTo={returnTo} onRegistered={setSentTo} />
      <p className="text-muted-foreground text-center text-body">
        <Trans>or</Trans>
      </p>
      <GoogleButton returnTo={returnTo} />
      <p className="text-body">
        <Trans>
          Already have an account?{' '}
          <Link to={loginPath(returnTo)} className={linkClass}>
            Sign in
          </Link>
        </Trans>
      </p>
    </AuthCard>
  )
}
