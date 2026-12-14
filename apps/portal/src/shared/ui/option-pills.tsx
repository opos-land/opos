import { Radio as RadioPrimitive } from '@base-ui/react/radio'
import { useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { type ReactNode, useId } from 'react'
import { FieldError, FieldLegend, FieldSet } from './field'
import { pillCheckedClass, pillClass, pillClosedClass } from './pills'
import { RadioGroup } from './radio-group'

export interface PillChoice {
  value: string
  label: string
  /** A choice that cannot be had now: it keeps its place, says so and takes no press. */
  unavailable?: boolean
}

/**
 * A choice of one among short values, such as the sizes of a T-shirt: a radio group whose
 * buttons are pills under its legend, wrapping on a narrow screen, a long label inside its pill. The chosen one is filled as an
 * open pill is; an unavailable one is struck through and read as such. An error stands under the
 * pills and is read with each one.
 */
export function OptionPills({
  legend,
  value,
  onChange,
  choices,
  error,
}: {
  legend: ReactNode
  value: string | null
  onChange: (value: string) => void
  choices: readonly PillChoice[]
  /** A translated message for no choice made. */
  error?: ReactNode
}) {
  const { t } = useLingui()
  const id = useId()
  return (
    <FieldSet data-invalid={error ? true : undefined} className="gap-2">
      <FieldLegend id={`${id}-legend`} variant="label" className="mb-0 font-semibold">
        {legend}
      </FieldLegend>
      <RadioGroup
        value={value}
        onValueChange={(next) => onChange(next as string)}
        aria-labelledby={`${id}-legend`}
        className="flex flex-wrap gap-2"
      >
        {choices.map(({ value: own, label, unavailable }) => (
          <RadioPrimitive.Root
            key={own}
            value={own}
            disabled={unavailable}
            aria-label={unavailable ? t`${label} (unavailable)` : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={cn(
              pillClass,
              pillClosedClass,
              // A long value wraps inside its pill: the page never scrolls sideways.
              'h-auto min-h-11 max-w-full min-w-12 cursor-pointer py-2 text-center whitespace-normal outline-none select-none',
              'focus-visible:ring-ring/50 focus-visible:border-ring focus-visible:ring-3',
              pillCheckedClass,
              'data-disabled:text-muted-foreground data-disabled:hover:bg-background data-disabled:cursor-not-allowed data-disabled:line-through',
              'aria-invalid:border-destructive',
            )}
          >
            {label}
          </RadioPrimitive.Root>
        ))}
      </RadioGroup>
      {/* The form's own alert announces a failure; each choice reads the error. */}
      {error && (
        <FieldError id={`${id}-error`} role={undefined}>
          {error}
        </FieldError>
      )}
    </FieldSet>
  )
}
