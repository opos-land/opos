import { toZonedWallTime } from '@opos/i18n'

/** Items grouped by the day of the convention's zone, keeping their order. */
export function programDays<T extends { startsAt: string }>(items: T[], timeZone: string) {
  const days: { day: string; items: T[] }[] = []
  for (const item of items) {
    const day = toZonedWallTime(new Date(item.startsAt), timeZone).slice(0, 10)
    const last = days.at(-1)
    if (last?.day === day) last.items.push(item)
    else days.push({ day, items: [item] })
  }
  return days
}

/**
 * The day a programme opens on, of the days it has: the one asked for, else today in the
 * convention's zone, else its first.
 */
export function openDay(days: string[], asked: string | null, today: string) {
  if (asked !== null && days.includes(asked)) return asked
  return days.includes(today) ? today : days[0]
}
