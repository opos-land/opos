import { type EditionListPeriod, type ListedEdition } from '@opos/contract'
import { toZonedWallTime } from '@opos/i18n'

/** A part of the list of editions under one heading. */
export interface EditionGroup {
  /** `now` for the editions under way, a month as `YYYY-MM`, or a year as `YYYY`. */
  key: string
  editions: ListedEdition[]
}

const DAY = 86_400_000

/** The calendar day of an instant in a convention's zone, `YYYY-MM-DD`. */
const zoneDay = (value: Date, timeZone: string) => toZonedWallTime(value, timeZone).slice(0, 10)

/** Whether an edition has started and has not ended. */
export const underWay = (edition: { startsAt: string; endsAt: string }, now: Date) =>
  new Date(edition.startsAt) <= now && now < new Date(edition.endsAt)

/**
 * The editions of the home page's list under their headings, in the order the list brings them:
 * the coming ones by the month they start in, those under way first in a group of their own; the
 * past ones by year. The month and the year are those of the convention's zone.
 */
export function editionGroups(
  editions: ListedEdition[],
  period: EditionListPeriod,
  now: Date,
): EditionGroup[] {
  const groups = new Map<string, ListedEdition[]>()
  for (const edition of editions) {
    const day = zoneDay(new Date(edition.startsAt), edition.tenant.timezone)
    const key =
      period === 'past' ? day.slice(0, 4) : underWay(edition, now) ? 'now' : day.slice(0, 7)
    const group = groups.get(key)
    if (group) group.push(edition)
    else groups.set(key, [edition])
  }
  const all = [...groups].map(([key, grouped]) => ({ key, editions: grouped }))
  return [...all.filter((group) => group.key === 'now'), ...all.filter((g) => g.key !== 'now')]
}

/**
 * The calendar days from today to the day an edition starts, both in its convention's zone:
 * 0 on the day itself, negative once it has started.
 */
export function daysUntil(startsAt: string, timeZone: string, now: Date) {
  const day = (value: Date) => Date.parse(`${zoneDay(value, timeZone)}T00:00:00Z`)
  return Math.round((day(new Date(startsAt)) - day(now)) / DAY)
}
