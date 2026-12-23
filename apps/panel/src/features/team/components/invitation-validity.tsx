import { Trans } from '@lingui/react/macro'
import { type PendingInvitation } from '@opos/contract'
import { Badge } from '../../../shared/ui'
import { useTenantTime } from '../../tenants'

/** Until when the link of an invitation works, and why it does not when it does not. */
export function InvitationValidity({
  invitation: { validUntil, state },
}: {
  invitation: PendingInvitation
}) {
  const time = useTenantTime()
  return (
    <>
      {time.format(validUntil)}
      {state === 'expired' && (
        <Badge variant="destructive" className="ml-2">
          <Trans context="an invitation">expired</Trans>
        </Badge>
      )}
      {state === 'sender-not-allowed' && (
        <>
          <Badge variant="destructive" className="ml-2">
            <Trans context="an invitation">not working</Trans>
          </Badge>
          <span className="text-muted-foreground block max-w-xs text-xs whitespace-normal">
            <Trans>Whoever sent this invitation can no longer grant this access.</Trans>
          </span>
        </>
      )}
    </>
  )
}
