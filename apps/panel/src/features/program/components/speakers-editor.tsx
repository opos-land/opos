import { zodResolver } from '@hookform/resolvers/zod'
import { msg } from '@lingui/core/macro'
import { Plural, Trans, useLingui } from '@lingui/react/macro'
import { MAX_SPEAKERS, type ProgramItem } from '@opos/contract'
import { publicName } from '@opos/i18n/names'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Button, FormField, Input } from '../../../shared/ui'
import { useCurrentTenant } from '../../tenants'
import { programKey, putSpeakersOptions } from '../api/program'
import { addSpeakerSchema, emailsWith, emailsWithout, speakerName } from '../model/speakers'

/**
 * The speakers of a programme item, each with the public name the programme shows it by;
 * `program=write` adds and removes them by email address.
 */
export function SpeakersEditor({ item, canWrite }: { item: ProgramItem; canWrite: boolean }) {
  const { t, i18n } = useLingui()
  const { api } = useCurrentTenant()
  const queryClient = useQueryClient()
  const put = useMutation({
    ...putSpeakersOptions(api),
    meta: { success: msg`The speakers are saved.` },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: programKey(api) }),
  })
  const form = useForm({
    resolver: zodResolver(addSpeakerSchema),
    defaultValues: { email: '' },
  })
  const params = { editionId: item.editionId, programItemId: item.id }
  const limit = MAX_SPEAKERS

  const add = form.handleSubmit(({ email }) => {
    put.mutate(
      { params, body: { emails: emailsWith(item.speakers, email) } },
      { onSuccess: () => form.reset() },
    )
  })

  return (
    <div className="flex flex-col gap-3">
      {item.speakers.length > 0 ? (
        <ul className="flex flex-col gap-2 text-sm">
          {item.speakers.map((speaker) => {
            const name = speakerName(speaker)
            const email = speaker.email
            const shownAs = publicName(i18n, speaker)
            return (
              <li key={email} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{name}</span>
                {name !== email && <span className="text-muted-foreground">{email}</span>}
                <span className="text-muted-foreground">
                  <Trans>Public name: {shownAs}</Trans>
                </span>
                {canWrite && (
                  <Button
                    variant="outline"
                    aria-label={t`Remove ${email}`}
                    disabled={put.isPending}
                    onClick={() =>
                      put.mutate({ params, body: { emails: emailsWithout(item.speakers, email) } })
                    }
                  >
                    <Trans>Remove</Trans>
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm">
          <Trans>This item has no speakers yet.</Trans>
        </p>
      )}
      {canWrite &&
        (item.speakers.length < limit ? (
          <form
            onSubmit={(event) => void add(event)}
            noValidate
            className="flex max-w-lg flex-col gap-2"
          >
            <FormField
              label={t`Speaker email`}
              hint={t`The address of the speaker's confirmed account.`}
              error={form.formState.errors.email && t`Enter a valid email address.`}
            >
              {(control) => <Input {...control} {...form.register('email')} type="email" />}
            </FormField>
            <div>
              <Button disabled={put.isPending} type="submit">
                <Trans>Add</Trans>
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-muted-foreground text-sm">
            <Plural
              value={limit}
              one="An item can have up to # speaker."
              other="An item can have up to # speakers."
            />
          </p>
        ))}
    </div>
  )
}
