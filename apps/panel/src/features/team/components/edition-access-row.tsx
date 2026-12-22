import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Edition, type EditionMember, type Member } from '@opos/contract'
import { publicName } from '@opos/i18n/names'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Button, TableCell, TableHead, TableRow } from '../../../shared/ui'
import { atLeast, membershipsKey, useCurrentTenant } from '../../tenants'
import { invitationsKey } from '../api/invitations'
import {
  editionMembersKey,
  putEditionMemberOptions,
  removeEditionMemberOptions,
} from '../api/members'
import { memberName } from '../model/member'
import { LevelSelect } from './level-select'

interface AccessValues {
  editionPageAccess: EditionMember['editionPageAccess']
  ticketsAccess: EditionMember['ticketsAccess']
}

/** One org's permissions in one edition: set them, or take the edition away. */
export function EditionAccessRow({
  edition,
  member,
  row,
  isSelf,
}: {
  edition: Edition
  member: Member
  row: EditionMember | undefined
  isSelf: boolean
}) {
  const { t, i18n } = useLingui()
  const { access, api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const values: AccessValues = {
    editionPageAccess: row?.editionPageAccess ?? 'none',
    ticketsAccess: row?.ticketsAccess ?? 'none',
  }
  const form = useForm<AccessValues>({ values })

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: editionMembersKey(api) })
    await queryClient.invalidateQueries({ queryKey: membershipsKey() })
    // What the member may grant decides whether the invitations they sent still work.
    await queryClient.invalidateQueries({ queryKey: invitationsKey(api) })
  }
  const name = memberName(member)
  const editionName = edition.name
  const save = useMutation({
    ...putEditionMemberOptions(api),
    meta: { success: msg`Access to the edition ${editionName} is saved: ${name}.` },
    onSuccess: refresh,
  })
  const remove = useMutation({
    ...removeEditionMemberOptions(api),
    meta: { success: msg`Access to the edition ${editionName} is taken away: ${name}.` },
    onSuccess: refresh,
  })

  const params = { editionId: edition.id, tenantMembershipId: member.id }
  const editable = atLeast(access.settings, 'write') && !isSelf

  const submit = form.handleSubmit((levels) =>
    save.mutate({
      params,
      // Website content has no screen yet (PRODUCT.md 5), and the programme is hidden until it is
      // rebuilt: their values stay as they are.
      body: {
        ...levels,
        programAccess: row?.programAccess ?? 'none',
        websiteContentAccess: row?.websiteContentAccess ?? 'none',
      },
    }),
  )

  return (
    <TableRow>
      <TableHead scope="row">
        <span className="block font-medium">
          {name} {isSelf && <span className="text-muted-foreground text-sm">({t`you`})</span>}
        </span>
        <span className="text-muted-foreground block text-xs">{member.account.email}</span>
        {member.expired && (
          <strong className="text-destructive text-xs">
            <Trans>access expired</Trans>
          </strong>
        )}
      </TableHead>
      <TableCell>{publicName(i18n, member.account)}</TableCell>
      <TableCell>
        <LevelSelect
          aria-label={t`Edition page of ${name}`}
          disabled={!editable}
          {...form.register('editionPageAccess')}
        />
      </TableCell>
      <TableCell>
        <LevelSelect
          aria-label={t`Tickets of ${name}`}
          disabled={!editable}
          {...form.register('ticketsAccess')}
        />
      </TableCell>
      <TableCell>
        <form onSubmit={(event) => void submit(event)} className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!editable || save.isPending}>
            <Trans>Save</Trans>
          </Button>
          {row && editable && (
            <Button
              disabled={remove.isPending}
              variant="destructive-outline"

              onClick={() => remove.mutate({ params })}
            >
              <Trans>Remove access</Trans>
            </Button>
          )}
        </form>
      </TableCell>
    </TableRow>
  )
}
