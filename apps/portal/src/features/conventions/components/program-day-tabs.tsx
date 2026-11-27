import { Trans, useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { Link } from 'react-router'
import { useConventionTime } from '../hooks/use-convention-time'

/**
 * The days of a programme as tabs on the page's plate, each a link that opens its day, with
 * today named. The open day's tab takes the color of the page below it. A long edition's tabs
 * scroll sideways.
 */
export function ProgramDayTabs({
  days,
  open,
  today,
  timeZone,
}: {
  days: string[]
  open: string | undefined
  today: string
  timeZone: string
}) {
  const { t } = useLingui()
  const time = useConventionTime(timeZone)

  return (
    <nav aria-label={t`Days of the edition`}>
      <ul className="grid auto-cols-[minmax(3.75rem,1fr)] grid-flow-col gap-1 overflow-x-auto">
        {days.map((day) => {
          const { weekday, number } = time.shortDay(day)
          const current = day === open
          return (
            <li key={day}>
              <Link
                to={{ search: `?day=${day}` }}
                replace
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex h-full flex-col items-center rounded-t-xl px-1 pt-2 pb-2.5 text-sm leading-tight font-bold',
                  current
                    ? 'bg-background text-foreground'
                    : 'text-plate-foreground hover:bg-plate-foreground/10 focus-visible:outline-plate-foreground',
                )}
              >
                <span>
                  {weekday} {number}
                </span>
                {day === today && (
                  <>
                    {' '}
                    <span className={cn('text-xs', current ? 'text-mark' : 'font-medium')}>
                      <Trans>today</Trans>
                    </span>
                  </>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
