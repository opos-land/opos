import { cn } from 'cn'
import { type ReactNode, useId } from 'react'
import { Checkbox } from './checkbox'
import { Field, FieldContent, FieldLabel, FieldTitle } from './field'

/**
 * Something to take or leave, as a card that is ticked as a whole: its checkbox, its title with
 * what it costs at the end of the line, and what more it says under them, read with the box. A
 * ticked card takes the tint of a choice; one that cannot be ticked is muted.
 */
export function CheckCard({
  title,
  aside,
  children,
  checked,
  disabled,
  onChange,
}: {
  title: ReactNode
  /** What stands at the end of the title's line, such as a price; it names the box too. */
  aside?: ReactNode
  /** What more the card says, read as the description of the box. */
  children?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <FieldLabel
      className={cn(
        'bg-card rounded-[0.875rem] border-border has-data-checked:bg-tint has-data-checked:hover:bg-tint! has-data-checked:border-transparent dark:has-data-checked:bg-tint  dark:has-data-checked:border-transparent',
        disabled ? 'text-muted-foreground cursor-not-allowed bg-transparent' : 'cursor-pointer',
      )}
    >
      <Field
        orientation="horizontal"
        data-disabled={disabled ? true : undefined}
        className="items-start gap-3 p-3.5"
      >
        <Checkbox
          aria-labelledby={`${id}-title${aside ? ` ${id}-aside` : ''}`}
          aria-describedby={children ? `${id}-more` : undefined}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(next) => onChange(next)}
          className={cn('mt-0.5 size-5', !disabled && 'cursor-pointer')}
        />
        <FieldContent className="gap-1">
          <span className="flex items-baseline justify-between gap-3">
            <FieldTitle id={`${id}-title`} className="text-base leading-snug font-bold">
              {title}
            </FieldTitle>
            {aside && (
              <span
                id={`${id}-aside`}
                className="text-base font-bold whitespace-nowrap tabular-nums"
              >
                {aside}
              </span>
            )}
          </span>
          {children && (
            <span
              id={`${id}-more`}
              className="flex flex-col items-start gap-1 text-[0.90625rem] leading-normal font-normal"
            >
              {children}
            </span>
          )}
        </FieldContent>
      </Field>
    </FieldLabel>
  )
}
