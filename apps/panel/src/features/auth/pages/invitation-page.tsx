import { Trans, useLingui } from '@lingui/react/macro'
import { formatDateTime } from '@opos/i18n'
import { type InvitationPreview } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { activeLocale } from '../../../shared/lib/i18n'
import { errorCode } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import { startSession, useSession } from '../../../shared/lib/session'
import {
  Button,
  ErrorMessage,
  FormSkeleton,
  Loading,
  Notice,
  UnavailableView,
} from '../../../shared/ui'
import { sendPasswordLink, signUpWithEmail } from '../api/auth'
import { invitationPreviewOptions } from '../api/invitations'
import { INVITATION_PATH } from '../model/auth-return'
import { mfaPath, mfaReturnFor } from '../model/mfa-return'
import { AcceptInvitation } from '../components/accept-invitation'
import { AuthLayout } from '../components/auth-layout'
import { EmailOnlyForm } from '../components/email-only-form'
import { GoogleButton } from '../components/google-button'
import { SignInForm } from '../components/sign-in-form'
import {
  endsInvitation,
  forgetInvitation,
  rememberInvitation,
  type StoredInvitation,
  storedInvitation,
} from '../model/invitation-storage'

/** The invitee's browser zone: the preview names no convention time zone. */
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

function PreviewSummary({ preview }: { preview: InvitationPreview }) {
  const tenantName = preview.tenant.name
  const email = preview.email
  const validUntil = formatDateTime(new Date(preview.validUntil), activeLocale(), browserTimeZone())
  return (
    <div className="flex flex-col gap-1 text-body">
      <p>
        <Trans>
          You are invited to the organizing team of <strong>{tenantName}</strong>.
        </Trans>
      </p>
      <p className="text-muted-foreground">
        <Trans>
          The invitation is for {email} and is valid until {validUntil}.
        </Trans>
      </p>
    </div>
  )
}

/** Signed out: sign in, register with email or Google, or ask for a password link. */
function JoinOptions({
  preview,
  onMfaRequired,
}: {
  preview: InvitationPreview
  onMfaRequired: () => void
}) {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const signUp = async (email: string) => {
    const error = await signUpWithEmail(email, INVITATION_PATH)
    if (error) return error
    setSentTo(email)
    return null
  }

  const passwordLink = async (email: string) => {
    const error = await sendPasswordLink(email, INVITATION_PATH)
    if (error) return error
    setSentTo(email)
    return null
  }

  if (sentTo) {
    return (
      <div className="flex flex-col gap-3">
        <Notice>
          <Trans>
            We sent a link to {sentTo}. Open it in this browser to choose your password and join the
            team.
          </Trans>
        </Notice>
        <p className="text-muted-foreground text-body">
          <Trans>
            If no message arrives within a few minutes, the email address may already have an
            account: sign in, or ask for a password link.
          </Trans>
        </p>
        <Button variant="link" className="self-start" onClick={() => setSentTo(null)}>
          <Trans>Back to the invitation</Trans>
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="sign-in" className="flex flex-col gap-3">
        <h2 id="sign-in" className="font-semibold">
          <Trans>I already have an account</Trans>
        </h2>
        <SignInForm defaultEmail={preview.email} onMfaRequired={onMfaRequired} />
        <GoogleButton returnTo={INVITATION_PATH} />
      </section>
      <section aria-labelledby="sign-up" className="flex flex-col gap-3 border-t pt-6">
        <h2 id="sign-up" className="font-semibold">
          <Trans>I am new to OPOS</Trans>
        </h2>
        <p className="text-muted-foreground text-body">
          <Trans>
            We will send a confirmation link to your email address. Once you open it, you choose
            your password here and join the team. You can also continue with Google above.
          </Trans>
        </p>
        <EmailOnlyForm
          defaultEmail={preview.email}
          submitLabel={<Trans>Create an account</Trans>}
          onSubmit={signUp}
        />
      </section>
      <section aria-labelledby="password-link" className="flex flex-col gap-3 border-t pt-6">
        <h2 id="password-link" className="font-semibold">
          <Trans>Cannot sign in?</Trans>
        </h2>
        <p className="text-muted-foreground text-body">
          <Trans>
            If you confirmed your email address in another browser, or someone else registered it
            before you, ask for a link that lets you set a new password.
          </Trans>
        </p>
        <EmailOnlyForm
          defaultEmail={preview.email}
          variant="outline"
          submitLabel={<Trans>Send a password link</Trans>}
          onSubmit={passwordLink}
        />
      </section>
    </div>
  )
}

/** A session that waits for its code cannot accept: the way on is the code screen, back here. */
function FinishSigningIn({ code }: { code: string }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body">
        <Trans>Your sign-in is not finished. Enter your code to join the team.</Trans>
      </p>
      <Link
        to={code}
        className="text-primary inline-flex min-h-11 items-center text-body underline"
      >
        <Trans>Finish signing in</Trans>
      </Link>
    </div>
  )
}

/**
 * Invitation acceptance: the convention and the invited address, sign-in, sign-up
 * with email or Google, then acceptance. The password is chosen on `/auth/confirm`, which returns
 * here.
 */
export function InvitationPage() {
  const { t } = useLingui()
  usePageTitle(t`Invitation`)
  const navigate = useNavigate()
  const location = useLocation()
  const codeScreen = mfaPath(mfaReturnFor(location))
  // The link carries the token after the hash, which the browser never sends: no access log
  // holds it. A token in the query is none.
  const urlToken = new URLSearchParams(location.hash.replace(/^#/, '')).get('token')
  const [invitation, setInvitation] = useState<StoredInvitation | null>(() =>
    urlToken ? rememberInvitation(urlToken) : storedInvitation(),
  )
  // In a tab already on this page, a link changes only the hash, and the browser loads nothing:
  // each navigation that brings a token keeps it. Its entry holds no state, so the router keys it
  // `default` as it did the first page: an entry is told by its key and its hash together.
  const [seen, setSeen] = useState({ key: location.key, hash: location.hash })
  if (location.key !== seen.key || location.hash !== seen.hash) {
    setSeen({ key: location.key, hash: location.hash })
    if (urlToken) setInvitation(rememberInvitation(urlToken))
  }
  // Kept, the token leaves the address, so no history entry or copied link holds it.
  useEffect(() => {
    if (urlToken) {
      void navigate({ pathname: location.pathname, search: location.search }, { replace: true })
    }
  }, [urlToken, navigate, location.pathname, location.search])
  const status = useSession((state) => state.status)
  const account = useSession((state) => state.account)
  const preview = useQuery({
    ...invitationPreviewOptions(invitation?.token ?? ''),
    enabled: Boolean(invitation),
  })

  // A dead invitation leaves nothing behind for a later visit to pick up.
  const previewCode = preview.isError ? errorCode(preview.error) : undefined
  useEffect(() => {
    if (endsInvitation(previewCode)) forgetInvitation()
  }, [previewCode])

  if (!invitation) {
    return (
      <AuthLayout title={t`Invitation`}>
        <p className="text-body">
          {t`Open the invitation link from your email to join a convention's team.`}
        </p>
      </AuthLayout>
    )
  }

  if (status === 'unavailable') return <UnavailableView onRetry={() => void startSession()} />
  if (status === 'loading' || preview.isPending) {
    return (
      <AuthLayout title={t`Join the organizing team`}>
        <Loading>
          <FormSkeleton fields={0} />
        </Loading>
      </AuthLayout>
    )
  }

  if (preview.isError) {
    return (
      <AuthLayout title={t`Invitation`}>
        <ErrorMessage error={preview.error} />
        <Link to="/login" className="text-primary text-body underline">
          <Trans>Go to sign-in</Trans>
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t`Join the organizing team`}>
      <PreviewSummary preview={preview.data} />
      {account ? (
        <AcceptInvitation token={invitation.token} email={account.email} />
      ) : status === 'mfa-required' ? (
        <FinishSigningIn code={codeScreen} />
      ) : (
        <JoinOptions
          preview={preview.data}
          onMfaRequired={() => void navigate(codeScreen, { replace: true })}
        />
      )}
    </AuthLayout>
  )
}
