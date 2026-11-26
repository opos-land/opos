import { Trans, useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { useConventionTime } from '../hooks/use-convention-time'
import { editionDays } from '../model/edition-days'

/** How many days a scale names one by one; a longer one names its first, its last and today. */
const NAMED = 5

/**
 * The days of an edition as a graduated scale, in the convention's time zone, with today marked
 * while the edition runs. Every day is in the list; a long edition shows the names of three.
 */
export function EditionScale({
  edition,
  timeZone,
}: {
  edition: { startsAt: string; endsAt: string }
  timeZone: string
}) {
  const { t } = useLingui()
  const time = useConventionTime(timeZone)
  const days = editionDays(edition, timeZone, new Date())

  return (
    <ol
      aria-label={t`Days of the edition`}
      className="grid auto-cols-fr grid-flow-col pt-3 text-xs"
    >
      {days.map(({ day, today }, index) => {
        const { weekday, number } = time.scaleDay(day)
        const name = (
          <>
            <span>{weekday}</span> <span className="font-semibold">{number}</span>
          </>
        )
        const named = days.length <= NAMED || index === 0 || index === days.length - 1 || today
        return (
          <li
            key={day}
            aria-current={today ? 'date' : undefined}
            className={cn(
              'scale-day relative flex min-h-12 flex-col items-center pt-4 leading-tight',
              // Today's day is the highlight's: its ticks, its name and a pointer above it.
              today &&
                "text-highlight before:absolute before:-top-2.5 before:left-1/2 before:-translate-x-1/2 before:border-x-[6px] before:border-t-[9px] before:border-x-transparent before:border-t-highlight before:content-['']",
            )}
          >
            {named ? name : <span className="sr-only">{name}</span>}
            {today && (
              <>
                {' '}
                <span className="sr-only">
                  <Trans>today</Trans>
                </span>
              </>
            )}
          </li>
        )
      })}
    </ol>
  )
}
