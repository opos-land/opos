import { Trans, useLingui } from '@lingui/react/macro'
import { publicName } from '@opos/i18n/names'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { usePageTitle } from '../../../shared/lib/page-title'
import { useSession } from '../../../shared/lib/session'
import {
  ErrorMessage,
  Loading,
  NoPermissionView,
  PageHeader,
  PageSkeleton,
  Section,
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
} from '../../../shared/ui'
import { useEditionBySlug } from '../../editions'
import { atLeast, RequireAccess, useCurrentTenant } from '../../tenants'
import { editionMembersOptions, membersOptions } from '../api/members'
import { EditionInvitations } from '../components/edition-invitations'
import { EditionAccessRow } from '../components/edition-access-row'
import { memberName } from '../model/member'
import { EditionPageLabel, TicketsLabel } from '../components/permission-labels'

/** Team members' permissions in one edition (`/access`). */
export function EditionAccessPage() {
  const { t, i18n } = useLingui()
  const { editionSlug } = useParams()
  const { tenant, access, api } = useCurrentTenant()
  const accountId = useSession((state) => state.account?.id)
  const allowed = atLeast(access.settings, 'read')
  const { edition, isPending, isError, error } = useEditionBySlug(editionSlug)
  const members = useQuery({ ...membersOptions(api), enabled: allowed })
  const rows = useQuery({
    ...editionMembersOptions(api, edition?.id ?? ''),
    enabled: allowed && Boolean(edition),
  })
  const editionName = edition?.name
  usePageTitle(editionName ? t`Access to ${editionName}` : tenant.name)

  if (!allowed) return <NoPermissionView />
  if (isPending)
    return (
      <PageSkeleton description>
        <Section title={<Trans>Organizers</Trans>}>
          <TableSkeleton columns={5} />
        </Section>
      </PageSkeleton>
    )
  if (isError) return <ErrorMessage error={error} />
  if (!edition) return <NoPermissionView />

  const heads = members.data?.filter((m) => m.role === 'head') ?? []
  const orgs = members.data?.filter((m) => m.role === 'org') ?? []

  return (
    <RequireAccess allowed={allowed}>
      <PageHeader
        title={<Trans>Access to {editionName}</Trans>}
        description={
          <Link to={`/${tenant.slug}/editions/${edition.slug}`} className="text-primary underline">
            <Trans>Back to the edition</Trans>
          </Link>
        }
      />
      <Section title={<Trans>Organizers</Trans>}>
        {members.isPending || rows.isPending ? (
          <Loading>
            <TableSkeleton columns={5} />
          </Loading>
        ) : members.isError || rows.isError ? (
          <ErrorMessage error={members.error ?? rows.error} />
        ) : orgs.length === 0 ? (
          <p className="text-sm">
            <Trans>The team has no organizers besides its head organizers.</Trans>
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">
                  <Trans>Member</Trans>
                </TableHead>
                <TableHead scope="col">
                  <Trans>Public name</Trans>
                </TableHead>
                <TableHead scope="col">
                  <EditionPageLabel />
                </TableHead>
                <TableHead scope="col">
                  <TicketsLabel />
                </TableHead>
                <TableHead scope="col">
                  <span className="sr-only">
                    <Trans>Actions</Trans>
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orgs.map((member) => (
                <EditionAccessRow
                  key={member.id}
                  edition={edition}
                  member={member}
                  row={rows.data.find((r) => r.tenantMembershipId === member.id)}
                  isSelf={member.account.id === accountId}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
      <EditionInvitations edition={edition} />
      {heads.length > 0 && (
        <Section title={<Trans>Head organizers</Trans>}>
          <p className="text-muted-foreground text-sm">
            <Trans>A head organizer already has access to every edition.</Trans>
          </p>
          <ul className="text-sm">
            {heads.map((member) => {
              const shownAs = publicName(i18n, member.account)
              return (
                <li key={member.id} className="flex flex-wrap gap-x-2">
                  <span>{memberName(member)}</span>
                  <span className="text-muted-foreground">
                    <Trans>Public name: {shownAs}</Trans>
                  </span>
                </li>
              )
            })}
          </ul>
        </Section>
      )}
    </RequireAccess>
  )
}
