import { useLingui } from '@lingui/react'
import { formatDateTime, isLocale } from '@opos/i18n'
import { activeLocale } from '../../../shared/lib/i18n'

/** Dates of a convention, in its time zone and never the browser's. */
export function useConventionTime(timeZone: string) {
  const { i18n } = useLingui()
  const locale = isLocale(i18n.locale) ? i18n.locale : activeLocale()
  const span = (options: Intl.DateTimeFormatOptions, start: string, end: string) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone }).formatRange(
      new Date(start),
      new Date(end),
    )

  return {
    day: (iso: string) => formatDateTime(new Date(iso), locale, timeZone, { dateStyle: 'full' }),
    hour: (iso: string) => formatDateTime(new Date(iso), locale, timeZone, { timeStyle: 'short' }),
    hours: (start: string, end: string) => span({ timeStyle: 'short' }, start, end),
    /** The full date with the hours, naming each date once. */
    when: (start: string, end: string) =>
      span({ dateStyle: 'full', timeStyle: 'short' }, start, end),
    dates: (start: string, end: string) => span({ dateStyle: 'medium' }, start, end),
    /** The dates with their weekdays, naming the month and the year once where they repeat. */
    days: (start: string, end: string) =>
      span({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, start, end),
    /**
     * A calendar day of the convention, `YYYY-MM-DD`, as a tab names it: the short weekday and
     * the day's number. The day is already the convention's, so it is read as it stands.
     */
    shortDay: (day: string) => {
      const at = new Date(`${day}T12:00:00Z`)
      return {
        weekday: formatDateTime(at, locale, 'UTC', { weekday: 'short' }),
        number: formatDateTime(at, locale, 'UTC', { day: 'numeric' }),
      }
    },
  }
}
