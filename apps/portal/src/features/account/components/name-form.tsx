import { zodResolver } from '@hookform/resolvers/zod'
import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { type Account } from '@opos/contract'
import { publicName } from '@opos/i18n/names'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import {
  Button,
  FieldDescription,
  FieldLegend,
  FieldSet,
  FormField,
  Input,
} from '../../../shared/ui'
import { mergeSavedAccount, updateAccountOptions } from '../api/account'
import { nameProblem, nameSchema, nameUpdate, nameValues } from '../model/name'

/**
 * The account's names (`PATCH /me`): the public name everyone sees, as it will be read, and the
 * first and the last name, which only the organizers and the administrators see
 * (docs/specs/0017-public-name.md, U4 and F3).
 */
export function NameForm({ account }: { account: Account }) {
  const { t, i18n } = useLingui()
  const queryClient = useQueryClient()
  const privateHint = useId()
  const form = useForm({ resolver: zodResolver(nameSchema), values: nameValues(account) })
  const update = useMutation({
    ...updateAccountOptions(),
    meta: { success: msg`Your name is saved.` },
    onSuccess: (saved) => mergeSavedAccount(queryClient, saved),
  })
  const { errors } = form.formState
  const typed = useWatch({ control: form.control, name: 'publicName' })
  const shown = publicName(i18n, { publicName: typed ?? null })

  const submit = form.handleSubmit((values) => update.mutate({ body: nameUpdate(values) }))
  const problem = (error: Parameters<typeof nameProblem>[0], max: number) => {
    const kind = nameProblem(error)
    if (kind === 'too-long') return t`Enter up to ${max} characters.`
    return kind && t`This field holds a character that cannot be seen. Type it again.`
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <FormField
          label={t`Public name`}
          hint={t`How do you want everyone to see you? This name stands on your profile and, when you are a speaker, in the programme.`}
          error={problem(errors.publicName, 50)}
        >
          {(control) => (
            <Input {...control} {...form.register('publicName')} autoComplete="nickname" />
          )}
        </FormField>
        <p className="text-sm">
          <Trans>
            Everyone sees you as <strong>{shown}</strong>: on your profile and, when you are a
            speaker, in the programme.
          </Trans>
        </p>
      </div>

      <FieldSet aria-describedby={privateHint}>
        <FieldLegend variant="label">
          <Trans>First and last name</Trans>
        </FieldLegend>
        <FieldDescription id={privateHint}>
          <Trans>
            Only the organizers of the conventions you buy from or work with, and the administrators
            of OPOS, see your first and last name.
          </Trans>
        </FieldDescription>
        <FormField label={t`First name`} error={problem(errors.firstName, 100)}>
          {(control) => (
            <Input {...control} {...form.register('firstName')} autoComplete="given-name" />
          )}
        </FormField>
        <FormField label={t`Last name`} error={problem(errors.lastName, 100)}>
          {(control) => (
            <Input {...control} {...form.register('lastName')} autoComplete="family-name" />
          )}
        </FormField>
      </FieldSet>

      <Button disabled={update.isPending} type="submit" className="self-start">
        <Trans>Save</Trans>
      </Button>
    </form>
  )
}
