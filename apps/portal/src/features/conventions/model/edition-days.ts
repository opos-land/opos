import { toZonedWallTime } from '@opos/i18n'

const DAY = 24 * 60 * 60 * 1000

/**
 * The calendar days an edition spans in the convention's zone, each marked when it is today
 * there. The days are stepped in UTC, where none is shorter or longer than 24 hours.
 */
export function editionDays(
  edition: { startsAt: string; endsAt: string },
  timeZone: string,
  now: Date,
) {
  const dayOf = (value: Date) => toZonedWallTime(value, timeZone).slice(0, 10)
  const first = dayOf(new Date(edition.startsAt))
  const last = dayOf(new Date(edition.endsAt))
  const today = dayOf(now)

  const days: { day: string; today: boolean }[] = []
  for (let at = Date.parse(`${first}T00:00:00Z`); ; at += DAY) {
    const day = new Date(at).toISOString().slice(0, 10)
    if (day > last) break
    days.push({ day, today: day === today })
  }
  return days
}
