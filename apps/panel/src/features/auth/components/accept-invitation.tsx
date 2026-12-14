import { msg } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type AcceptedInvitation } from '@opos/contract'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { errorCode } from '../../../shared/lib/errors'
import { Button, ErrorMessage, FormSkeleton, Loading } from '../../../shared/ui'
import { signOut } from '../api/auth'
import { acceptInvitationOptions, membershipsKey } from '../api/invitations'
import { endsInvitation, forgetInvitation } from '../model/invitation-storage'
import { mfaPath, mfaReturnFor } from '../model/mfa-return'

/**
 * Accepts the invitation as soon as there is a session, then opens the
 * convention the account has joined.
 */
export function AcceptInvitation({ token, email }: { token: string; email: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const accept = useMutation({
    ...acceptInvitationOptions(),
    meta: {
      success: ({ tenant }: AcceptedInvitation) => {
        const tenantName = tenant.name
        return msg`You are now in the team of ${tenantName}.`
      },
      // The screen is the acceptance and nothing else: a failure is all it shows.
      failure: false,
    },
    onSuccess: async ({ tenant }) => {
      forgetInvitation()
      await queryClient.invalidateQueries({ queryKey: membershipsKey() })
      void navigate(`/${tenant.slug}`, { replace: true })
    },
    onError: (error) => {
      if (endsInvitation(errorCode(error))) forgetInvitation()
      // The session waits for its code: the code screen returns here, to the same invitation.
      if (errorCode(error) === 'session.mfa-required') {
        void navigate(mfaPath(mfaReturnFor(location)), { replace: true })
      }
    },
  })
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    accept.mutate({ body: { token } })
  }, [accept, token])

  if (!accept.isError) {
    return (
      <Loading>
        <FormSkeleton fields={0} />
      </Loading>
    )
  }

  const code = errorCode(accept.error)
  return (
    <div className="flex flex-col gap-3">
      <ErrorMessage error={accept.error} />
      {code === 'invitation.email-mismatch' && (
        <>
          <p className="text-body">
            <Trans>You are signed in as {email}.</Trans>
          </p>
          <Button variant="outline" onClick={() => void signOut()}>
            <Trans>Sign out and use another account</Trans>
          </Button>
        </>
      )}
      {code === 'invitation.already-member' || code === 'invitation.used' ? (
        <Link to="/" className="text-primary text-body underline">
          <Trans>Go to your conventions</Trans>
        </Link>
      ) : (
        code !== 'invitation.email-mismatch' && (
          <Button variant="outline" onClick={() => accept.mutate({ body: { token } })}>
            <Trans>Try again</Trans>
          </Button>
        )
      )}
    </div>
  )
}
