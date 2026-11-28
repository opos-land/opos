import { type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { Check } from 'lucide-react'
import { type StepId } from '../model/checkout'

/** The name of a step; the first one is the ticket holder's, or the buyer's of merchandise alone. */
export const stepName = (step: StepId, merchOnly: boolean): MessageDescriptor =>
  ({
    holder: merchOnly ? msg`Buyer` : msg`Ticket holder`,
    'add-ons': msg`Add-ons`,
    merch: msg`Merch`,
    summary: msg`Summary`,
  })[step]

/**
 * The steps of the checkout as tabs on the page's plate, in order. The current one takes the
 * color of the page below it; a step that is done is marked and leads back to itself; one still
 * ahead waits. A phone names the current step alone and numbers the others.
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
      <ol className="flex gap-1 text-[0.9375rem] font-bold">
        {steps.map((step, index) => {
          const name = i18n._(stepName(step, merchOnly))
          const tab =
            'flex min-h-11 items-center justify-center rounded-t-[0.875rem] lg:min-h-12 lg:min-w-40 lg:px-6'
          if (step === current) {
            return (
              <li
                key={step}
                aria-current="step"
                className={cn(
                  tab,
                  'bg-background text-foreground min-w-0 flex-1 px-3 lg:flex-none',
                )}
              >
                {index + 1}. {name}
              </li>
            )
          }
          const label = (
            <>
              {index + 1}
              <span className="sr-only lg:not-sr-only">. {name}</span>
            </>
          )
          return index < at ? (
            <li key={step} className="w-14 lg:w-auto">
              <button
                type="button"
                onClick={() => onGo(step)}
                className={cn(
                  tab,
                  'hover:bg-plate-foreground/10 focus-visible:outline-plate-foreground w-full gap-1.5',
                )}
              >
                <Check aria-hidden className="size-4 shrink-0" />
                {label}
              </button>
            </li>
          ) : (
            <li key={step} className={cn(tab, 'text-plate-foreground/60 w-11 lg:w-auto')}>
              {label}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
