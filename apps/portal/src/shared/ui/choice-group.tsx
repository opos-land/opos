import { cn } from 'cn'
import { type ReactNode, useId } from 'react'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from './field'
import { RadioGroup, RadioGroupItem } from './radio-group'

export interface Choice<T extends string> {
  value: T
  title: ReactNode
  /** What more the choice says, beside its title. */
  description?: ReactNode
}

/**
 * A choice of one among a few, each a card of its own: its radio button, its title and what more
 * it says, beside the title on a phone, where the cards stand one under another, and under it
 * from a wider screen, where they stand side by side. The chosen card takes the tint of a choice. A hint and an error stand under the cards
 * and are read with each radio button; an error marks every one invalid, and the first takes the
 * focus as the first invalid field of a form does.
 */
export function ChoiceGroup<T extends string>({
  legend,
  hint,
  error,
  name,
  value,
  onChange,
  choices,
}: {
  legend: ReactNode
  hint?: ReactNode
  /** A translated message for a choice that does not hold, or for none made. */
  error?: ReactNode
  name: string
  value: T | null
  onChange: (value: T) => void
  choices: readonly Choice<T>[]
}) {
  const id = useId()
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean)
  return (
    <FieldSet data-invalid={error ? true : undefined} className="gap-0">
      <FieldLegend id={`${id}-legend`} variant="label" className="font-semibold">
        {legend}
      </FieldLegend>
      <RadioGroup
        name={name}
        value={value}
        onValueChange={(next) => onChange(next as T)}
        aria-labelledby={`${id}-legend`}
        className="gap-1.5 sm:grid-cols-[repeat(auto-fit,minmax(10.625rem,1fr))] sm:gap-2"
      >
        {choices.map((choice) => {
          const at = `${id}-${choice.value}`
          return (
            <FieldLabel
              key={choice.value}
              className={cn(
                'cursor-pointer rounded-[0.625rem] border-input has-data-checked:border-mark has-data-checked:bg-tint has-data-checked:hover:bg-tint! dark:has-data-checked:border-mark dark:has-data-checked:bg-tint ',
                error && 'border-destructive',
              )}
            >
              <Field
                orientation="horizontal"
                className="min-h-11 items-center gap-2.5 px-3 py-2 sm:min-h-15 sm:gap-3 sm:px-3.5"
              >
                <RadioGroupItem
                  value={choice.value}
                  aria-labelledby={`${at}-title${choice.description ? ` ${at}-description` : ''}`}
                  aria-describedby={described.length ? described.join(' ') : undefined}
                  aria-invalid={error ? true : undefined}
                  className="size-5 cursor-pointer"
                />
                <FieldContent className="flex-row flex-wrap items-baseline gap-x-2.5 gap-y-0 sm:flex-col sm:items-start sm:gap-0">
                  {/* The step's weight, which the field title's own medium would win over. */}
                  <FieldTitle id={`${at}-title`} className="text-subheading font-bold tabular-nums">
                    {choice.title}
                  </FieldTitle>
                  {choice.description && (
                    <FieldDescription id={`${at}-description`} className="text-sm">
                      {choice.description}
                    </FieldDescription>
                  )}
                </FieldContent>
              </Field>
            </FieldLabel>
          )
        })}
      </RadioGroup>
      {hint && (
        <FieldDescription id={`${id}-hint`} className="mt-1.5">
          {hint}
        </FieldDescription>
      )}
      {/* The form's own alert announces a failure; each choice reads the error. */}
      {error && (
        <FieldError id={`${id}-error`} role={undefined} className="mt-1.5">
          {error}
        </FieldError>
      )}
    </FieldSet>
  )
}
