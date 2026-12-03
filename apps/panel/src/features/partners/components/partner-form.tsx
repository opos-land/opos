import { useLingui } from '@lingui/react/macro'
import {
  type CreatePartner,
  PARTNER_SIZES,
  type PartnerSection,
  type PartnerSize,
} from '@opos/contract'
import { type ReactNode, useState } from 'react'
import {
  Button,
  FormField,
  Input,
  NativeSelect,
  NativeSelectOption,
  Textarea,
} from '../../../shared/ui'
import { partnerBody, type PartnerFields, type PartnerProblem } from '../model/partner-form'

/**
 * The fields of a partner, for a new one and for one changed on its own page: its section, its
 * name, how prominently the edition’s page shows it, and a link and a description, each optional.
 */
export function PartnerForm({
  initial,
  sections,
  pending,
  submitLabel,
  onSubmit,
}: {
  initial: PartnerFields
  sections: Pick<PartnerSection, 'id' | 'name'>[]
  pending: boolean
  submitLabel: ReactNode
  onSubmit: (body: Required<CreatePartner>) => void
}) {
  const { t } = useLingui()
  const [fields, setFields] = useState(initial)
  const [problems, setProblems] = useState<PartnerProblem[]>([])
  const set = (changes: Partial<PartnerFields>) => setFields((held) => ({ ...held, ...changes }))
  const wrong = (problem: PartnerProblem) => problems.includes(problem)
  const sizes: Record<PartnerSize, string> = {
    large: t`Large: at the top of its section`,
    medium: t`Medium: under the large ones`,
    small: t`Small: last in its section`,
  }

  return (
    <form
      noValidate
      className="flex max-w-lg flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const read = partnerBody(fields)
        setProblems('problems' in read ? read.problems : [])
        if ('body' in read) onSubmit(read.body)
      }}
    >
      <FormField label={t`Section`} error={wrong('section') && t`Choose a section.`}>
        {(control) => (
          <NativeSelect
            {...control}
            value={fields.sectionId}
            onChange={(event) => set({ sectionId: event.target.value })}
          >
            {sections.map((section) => (
              <NativeSelectOption key={section.id} value={section.id}>
                {section.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <FormField label={t`Name`} error={wrong('name') && t`Enter a name of up to 120 characters.`}>
        {(control) => (
          <Input
            {...control}
            value={fields.name}
            maxLength={120}
            onChange={(event) => set({ name: event.target.value })}
          />
        )}
      </FormField>
      <FormField
        label={t`Size`}
        hint={t`How large the edition’s page shows the logo. The large ones stand at the top of the section.`}
      >
        {(control) => (
          <NativeSelect
            {...control}
            value={fields.size}
            onChange={(event) => set({ size: event.target.value as PartnerSize })}
          >
            {PARTNER_SIZES.map((size) => (
              <NativeSelectOption key={size} value={size}>
                {sizes[size]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </FormField>
      <FormField
        label={t`Link to its site`}
        hint={t`Optional. The logo leads there in a new tab.`}
        error={wrong('url') && t`Enter a web address that starts with https:// or http://.`}
      >
        {(control) => (
          <Input
            {...control}
            type="url"
            inputMode="url"
            value={fields.url}
            maxLength={2000}
            onChange={(event) => set({ url: event.target.value })}
          />
        )}
      </FormField>
      <FormField
        label={t`Description`}
        hint={t`Optional, one line of up to 300 characters, shown under the logo of a large or medium partner.`}
        error={wrong('description') && t`Enter one line of up to 300 characters.`}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={2}
            maxLength={300}
            value={fields.description}
            onChange={(event) => set({ description: event.target.value })}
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
