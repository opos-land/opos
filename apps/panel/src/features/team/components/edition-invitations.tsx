import { Trans } from '@lingui/react/macro'
import { type Edition } from '@opos/contract'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  ErrorMessage,
  Section,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../shared/ui'
import { useCurrentTenant } from '../../tenants'
import { invitationsOptions } from '../api/invitations'
import { editionGrant, opensEdition } from '../model/invitation'
import { InvitationValidity } from './invitation-validity'
import { LevelText } from './level-text'
import { EditionPageLabel, TicketsLabel } from './permission-labels'

/** The invitations not yet accepted that open the edition, shown while there is one. */
export function EditionInvitations({ edition }: { edition: Edition }) {
  const { tenant, api } = useCurrentTenant()
  const invitations = useQuery(invitationsOptions(api))
  const opening = invitations.data?.filter((invitation) => opensEdition(invitation, edition.id))
  if (!invitations.isError && !opening?.length) return null

  return (
    <Section title={<Trans context="organizers invited to an edition">Invited</Trans>}>
      {invitations.isError ? (
        <ErrorMessage error={invitations.error} />
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            <Trans>
              They get this access once they accept. An invitation is sent again or withdrawn on{' '}
              <Link to={`/${tenant.slug}/settings/team`} className="text-primary underline">
                the team page
              </Link>
              .
            </Trans>
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">
                  <Trans>Email</Trans>
                </TableHead>
                <TableHead scope="col">
                  <EditionPageLabel />
                </TableHead>
                <TableHead scope="col">
                  <TicketsLabel />
                </TableHead>
                <TableHead scope="col">
                  <Trans context="an invitation">Valid until</Trans>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {opening?.map((invitation) => {
                const granted = editionGrant(invitation, edition.id)
                return (
                  <TableRow key={invitation.id}>
                    <TableHead scope="row" className="font-medium">
                      {invitation.email}
                    </TableHead>
                    <TableCell>
                      <LevelText
                        role={invitation.role}
                        level={granted?.editionPageAccess ?? 'none'}
                      />
                    </TableCell>
                    <TableCell>
                      <LevelText role={invitation.role} level={granted?.ticketsAccess ?? 'none'} />
                    </TableCell>
                    <TableCell>
                      <InvitationValidity invitation={invitation} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </>
      )}
    </Section>
  )
}
