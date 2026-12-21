import { msg } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type PendingInvitation } from '@opos/contract'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  ErrorMessage,
  IrreversibleAction,
  Section,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../shared/ui'
import { atLeast, useCurrentTenant } from '../../tenants'
import {
  invitationsKey,
  invitationsOptions,
  resendInvitationOptions,
  withdrawInvitationOptions,
} from '../api/invitations'
import { mayResend, mayWithdraw } from '../model/invitation'
import { memberName } from '../model/member'
import { InvitationValidity } from './invitation-validity'
import { LevelText } from './level-text'
import { BrandingLabel, SettingsLabel, ShopLabel } from './permission-labels'

/**
 * The invitations nobody has accepted yet (docs/specs/0034-pending-invitations.md), shown while
 * there is one. An invitation has no page of its own: nothing in it changes, so its row holds what
 * can be done with it.
 */
export function InvitationsSection() {
  const { access, api } = useCurrentTenant()
  const invitations = useQuery({
    ...invitationsOptions(api),
    enabled: atLeast(access.settings, 'read'),
  })
  if (!invitations.isError && !invitations.data?.length) return null

  const writes = atLeast(access.settings, 'write')
  return (
    <Section title={<Trans>Invitations</Trans>}>
      {invitations.isError ? (
        <ErrorMessage error={invitations.error} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">
                <Trans>Email</Trans>
              </TableHead>
              <TableHead scope="col">
                <Trans>Role</Trans>
              </TableHead>
              <TableHead scope="col">
                <SettingsLabel />
              </TableHead>
              <TableHead scope="col">
                <BrandingLabel />
              </TableHead>
              <TableHead scope="col">
                <ShopLabel />
              </TableHead>
              <TableHead scope="col">
                <Trans context="an invitation">Valid until</Trans>
              </TableHead>
              {writes && (
                <TableHead scope="col">
                  <span className="sr-only">
                    <Trans>Actions</Trans>
                  </span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {invitations.data.map((invitation) => (
              <InvitationRow key={invitation.id} invitation={invitation} writes={writes} />
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  )
}

function InvitationRow({ invitation, writes }: { invitation: PendingInvitation; writes: boolean }) {
  const { access, api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const { email, role } = invitation
  const sender = memberName(invitation.sentBy)
  const refresh = () => queryClient.invalidateQueries({ queryKey: invitationsKey(api) })
  // Read anew after a refusal too: another member may have withdrawn it, or its invitee joined.
  const resend = useMutation({
    ...resendInvitationOptions(api),
    meta: { success: msg`The invitation has gone to ${email} again. Only its newest link works.` },
    onSettled: refresh,
  })
  const withdraw = useMutation({
    ...withdrawInvitationOptions(api),
    meta: { success: msg`The invitation for ${email} is withdrawn.` },
    onSettled: refresh,
  })
  const params = { invitationId: invitation.id }

  return (
    <TableRow>
      <TableHead scope="row" className="font-normal">
        <span className="font-medium">{email}</span>
        <span className="text-muted-foreground block text-xs">
          <Trans context="an invitation">Sent by: {sender}</Trans>
        </span>
      </TableHead>
      <TableCell>
        {role === 'head' ? <Trans>Head organizer</Trans> : <Trans>Organizer</Trans>}
      </TableCell>
      <TableCell>
        <LevelText role={role} level={invitation.settingsAccess} />
      </TableCell>
      <TableCell>
        <LevelText role={role} level={invitation.brandingAccess} />
      </TableCell>
      <TableCell>
        <LevelText role={role} level={invitation.shopConfigAccess} />
      </TableCell>
      <TableCell>
        <InvitationValidity invitation={invitation} />
      </TableCell>
      {writes && (
        <TableCell>
          <div className="flex gap-2">
            {mayResend(access, invitation) && (
              <Button
                variant="outline"
                disabled={resend.isPending || withdraw.isPending}
                onClick={() => resend.mutate({ params })}
              >
                <Trans context="an invitation">Send again</Trans>
              </Button>
            )}
            {mayWithdraw(access, invitation) && (
              <IrreversibleAction
                label={<Trans context="an invitation">Withdraw</Trans>}
                title={<Trans>Withdraw the invitation for {email}?</Trans>}
                action={<Trans context="an invitation">Withdraw</Trans>}
                disabled={resend.isPending}
                onConfirm={() => withdraw.mutateAsync({ params })}
              >
                <Trans>Its link stops working at once, and {email} gets no message about it.</Trans>
              </IrreversibleAction>
            )}
          </div>
        </TableCell>
      )}
    </TableRow>
  )
}
