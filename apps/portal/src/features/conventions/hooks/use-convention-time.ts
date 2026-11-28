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
    /** The days with the short month and no year, as a card under its month names them. */
    shortDates: (start: string, end: string) =>
      span({ day: 'numeric', month: 'short' }, start, end),
    /** One day with the short month and no year. */
    shortDate: (iso: string) =>
      formatDateTime(new Date(iso), locale, timeZone, { day: 'numeric', month: 'short' }),
    /** The short weekdays a span runs from and to, named once when they are the same. */
    weekdays: (start: string, end: string) => {
      const name = (iso: string) =>
        formatDateTime(new Date(iso), locale, timeZone, { weekday: 'short' })
      return name(start) === name(end) ? name(start) : `${name(start)}–${name(end)}`
    },
    /** A day and its hours as a row of a short list names them: the weekday, the date, the hours. */
    shortWhen: (start: string, end: string) =>
      span(
        { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
        start,
        end,
      ),
    /** A number of days from today, in words: in 13 days, tomorrow, today. */
    inDays: (days: number) =>
      new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day'),
    /**
     * A month `YYYY-MM` as a heading names it: its name, capitalized, and its year apart.
     */
    month: (key: string) => {
      const name = formatDateTime(new Date(`${key}-15T12:00:00Z`), locale, 'UTC', { month: 'long' })
      return {
        name: name.charAt(0).toLocaleUpperCase(locale) + name.slice(1),
        year: key.slice(0, 4),
      }
    },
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
