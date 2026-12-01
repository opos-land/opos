import { useLingui } from '@lingui/react/macro'
import { type ReactNode, useState } from 'react'
import { Button, FormField, Input } from '../../../shared/ui'
import { sectionBody } from '../model/partner-form'

/** The name of a section of partners, for a new one and for one renamed on its own page. */
export function SectionForm({
  initial,
  pending,
  submitLabel,
  onSubmit,
}: {
  initial: string
  pending: boolean
  submitLabel: ReactNode
  onSubmit: (body: { name: string }) => void
}) {
  const { t } = useLingui()
  const [name, setName] = useState(initial)
  const [wrong, setWrong] = useState(false)

  return (
    <form
      noValidate
      className="flex max-w-lg flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const read = sectionBody(name)
        setWrong('problems' in read)
        if ('body' in read) onSubmit(read.body)
      }}
    >
      <FormField
        label={t`Name`}
        hint={t`The heading the partners stand under, such as Sponsors or Media partners.`}
        error={wrong && t`Enter a name of up to 80 characters.`}
      >
        {(control) => (
          <Input
            {...control}
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </FormField>
      <div>
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
