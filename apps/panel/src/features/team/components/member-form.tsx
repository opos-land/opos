import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Member } from '@opos/contract'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import {
  Button,
  DateTimeField,
  FormField,
  NativeSelect,
  NativeSelectOption,
} from '../../../shared/ui'
import { membershipsKey, useCurrentTenant, useTenantTime } from '../../tenants'
import { invitationsKey } from '../api/invitations'
import { membersKey, updateMemberOptions } from '../api/members'
import { memberChange, type MemberFormValues, memberName } from '../model/member'
import { LevelSelect } from './level-select'
import { BrandingLabel, SettingsLabel, ShopLabel } from './permission-labels'

/**
 * The membership's role, both levels and expiry; only what changed is sent. Anti-escalation
 * refusals come back with codes of their own.
 */
export function MemberForm({ member, onSaved }: { member: Member; onSaved: () => void }) {
  const { t } = useLingui()
  const { access, api } = useCurrentTenant()
  const time = useTenantTime()
  const queryClient = useQueryClient()

  const current: MemberFormValues = {
    role: member.role,
    settingsAccess: member.settingsAccess,
    brandingAccess: member.brandingAccess,
    shopConfigAccess: member.shopConfigAccess,
    expiresAt: member.expiresAt ? time.toInput(member.expiresAt) : '',
  }
  const form = useForm<MemberFormValues>({ values: current })
  const promoting = useWatch({ control: form.control, name: 'role' }) === 'head'
  const name = memberName(member)

  const update = useMutation({
    ...updateMemberOptions(api),
    meta: { success: msg`The membership is saved: ${name}.` },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: membersKey(api) })
      await queryClient.invalidateQueries({ queryKey: membershipsKey() })
      // What the member may grant decides whether the invitations they sent still work.
      await queryClient.invalidateQueries({ queryKey: invitationsKey(api) })
      onSaved()
    },
  })

  const submit = form.handleSubmit((values) => {
    const body = memberChange(current, values, time.fromInput)
    if (!body) return form.setError('expiresAt', { type: 'zone' })
    update.mutate({ params: { membershipId: member.id }, body })
  })

  const zone = time.timeZone
  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label={t`Role`}>
          {(control) => (
            <NativeSelect {...control} {...form.register('role')}>
              <NativeSelectOption value="org">{t`Organizer`}</NativeSelectOption>
              {access.isHead && (
                <NativeSelectOption value="head">{t`Head organizer`}</NativeSelectOption>
              )}
            </NativeSelect>
          )}
        </FormField>
        <FormField label={<SettingsLabel />}>
          {(control) => (
            <LevelSelect {...control} {...form.register('settingsAccess')} disabled={promoting} />
          )}
        </FormField>
        <FormField label={<BrandingLabel />}>
          {(control) => (
            <LevelSelect {...control} {...form.register('brandingAccess')} disabled={promoting} />
          )}
        </FormField>
        <FormField label={<ShopLabel />}>
          {(control) => (
            <LevelSelect {...control} {...form.register('shopConfigAccess')} disabled={promoting} />
          )}
        </FormField>
        <FormField
          label={t`Access until`}
          hint={t`Empty for no end date. In the convention's time zone, ${zone}.`}
          error={form.formState.errors.expiresAt && t`Enter a valid date and time.`}
        >
          {(control) => (
            <Controller
              control={form.control}
              name="expiresAt"
              render={({ field }) => (
                <DateTimeField {...control} timeZone={zone} {...field} disabled={promoting} />
              )}
            />
          )}
        </FormField>
      </div>
      {promoting && member.role === 'org' && (
        <p className="text-muted-foreground text-sm">
          {t`A head organizer has every permission in every edition and never expires; the member's own permissions and expiry are cleared.`}
        </p>
      )}

      <div>
        <Button disabled={update.isPending} type="submit">
          <Trans>Save</Trans>
        </Button>
      </div>
    </form>
  )
}
