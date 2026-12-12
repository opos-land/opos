import { type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { pillClass, pillClosedClass, pillOpenClass } from '../../../shared/ui'
import { type StepId } from '../model/checkout'
import { CheckIcon } from '../../../shared/ui'

/** The name of a step; the first one is the ticket holder's, or the buyer's of merchandise alone. */
export const stepName = (step: StepId, merchOnly: boolean): MessageDescriptor =>
  ({
    holder: merchOnly ? msg`Buyer` : msg`Ticket holder`,
    'add-ons': msg`Add-ons`,
    merch: msg`Merch`,
    summary: msg`Summary`,
  })[step]

/**
 * The steps of the checkout as pills under the page's hero, in order. The current one is
 * filled; a step that is done is marked and leads back to itself; one still ahead waits. A phone
 * names the current step alone and numbers the others, on pills wide enough not to read as round
 * marks.
 */
export function StepsNav({
  steps,
  current,
  merchOnly,
  onGo,
}: {
  steps: readonly StepId[]
  current: StepId
  merchOnly: boolean
  onGo: (step: StepId) => void
}) {
  const { t, i18n } = useLingui()
  const at = steps.indexOf(current)
  return (
    <nav aria-label={t`Steps of the order`}>
      <ol className="flex flex-wrap gap-1.5 lg:gap-2">
        {steps.map((step, index) => {
          const name = i18n._(stepName(step, merchOnly))
          if (step === current) {
            return (
              <li key={step} aria-current="step" className={cn(pillClass, pillOpenClass)}>
                {index + 1}. {name}
              </li>
            )
          }
          // One piece of text: the pill's gap is for its mark.
          const label = (
            <span>
              {index + 1}
              <span className="sr-only lg:not-sr-only">. {name}</span>
            </span>
          )
          return index < at ? (
            <li key={step}>
              <button
                type="button"
                onClick={() => onGo(step)}
                className={cn(pillClass, pillClosedClass, 'max-lg:min-w-12 max-lg:px-3.5')}
              >
                <CheckIcon aria-hidden className="size-4 shrink-0" />
                {label}
              </button>
            </li>
          ) : (
            <li
              key={step}
              className={cn(
                pillClass,
                'border-input text-muted-foreground border-dashed max-lg:min-w-12 max-lg:px-3.5',
              )}
            >
              {label}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
