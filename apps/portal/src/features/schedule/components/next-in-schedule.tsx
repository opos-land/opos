import { useLingui } from '@lingui/react/macro'
import { type ScheduleItem } from '@opos/contract'
import { formatDateTime, isLocale, toZonedWallTime } from '@opos/i18n'
import { ChevronRight, Clock } from 'lucide-react'
import { Link } from 'react-router'
import { activeLocale } from '../../../shared/lib/i18n'

/** When one of the next items takes place, said the shortest way the day allows. */
function useWhen() {
  const { t, i18n } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  return (item: ScheduleItem, now: Date) => {
    const timeZone = item.tenant.timezone
    const start = new Date(item.startsAt)
    const end = new Date(item.endsAt)
    const hours = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone }).formatRange(
      start,
      end,
    )
    if (start <= now) {
      const until = formatDateTime(end, locale, timeZone, { timeStyle: 'short' })
      return t`now, until ${until}`
    }
    const day = (value: Date) => toZonedWallTime(value, timeZone).slice(0, 10)
    if (day(start) === day(now)) return t`today, ${hours}`
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).formatRange(start, end)
  }
}

/**
 * The next liked items on the home page's plate, each leading to its page: when it takes place,
 * in the time zone of its convention, and its title.
 */
export function NextInSchedule({ items, now }: { items: ScheduleItem[]; now: Date }) {
  const { t } = useLingui()
  const when = useWhen()
  return (
    <ul aria-label={t`The next in your schedule`} className="mt-1 flex max-w-xl flex-col">
      {items.map((item) => (
        <li key={item.id} className="border-plate-foreground/20 border-t last:border-b">
          <Link
            to={`/conventions/${item.tenant.slug}/${item.edition.slug}/program/${item.id}`}
            className="focus-visible:outline-plate-foreground grid grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-x-2 pt-[0.6875rem] pb-3"
          >
            <span className="flex flex-col items-start gap-[0.3125rem]">
              <span className="bg-highlight text-highlight-foreground inline-flex items-center gap-[0.3125rem] rounded-full px-2.5 py-0.5 text-[0.8125rem] font-bold whitespace-nowrap tabular-nums">
                <Clock aria-hidden className="size-[0.8125rem] shrink-0" />
                {when(item, now)}
              </span>
              <span className="text-[0.9375rem] leading-snug font-bold">{item.title}</span>
            </span>
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
