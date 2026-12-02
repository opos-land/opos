import { Trans, useLingui } from '@lingui/react/macro'
import { cn } from 'cn'
import { Link } from 'react-router'
import { pillClass, pillClosedClass, pillOpenClass } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'

/**
 * The days of a programme as pills under the page's folder, each a link that opens its day, with
 * today named. The open day's pill is filled. A long edition's pills scroll sideways.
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
      <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
        {days.map((day) => {
          const { weekday, number } = time.shortDay(day)
          const current = day === open
          return (
            <li key={day} className="shrink-0">
              <Link
                to={{ search: `?day=${day}` }}
                replace
                aria-current={current ? 'page' : undefined}
                className={cn(pillClass, current ? pillOpenClass : pillClosedClass)}
              >
                <span>
                  {weekday} {number}
                </span>
                {day === today && (
                  <>
                    {' '}
                    <span
                      className={cn('text-xs', current ? 'font-medium' : 'text-mark font-bold')}
                    >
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
