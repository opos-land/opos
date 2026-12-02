import { programDays } from './program-days'

interface Timed {
  startsAt: string
  endsAt: string
}

const byStart = (a: Timed, b: Timed) => a.startsAt.localeCompare(b.startsAt)

/**
 * The items an edition's page shows of its programme: the most liked, an earlier one first among
 * equals, and an item nobody likes never while others are liked; with no like yet, the first by
 * their start.
 */
export function programHighlights<T extends Timed & { likeCount: number }>(
  items: T[],
  count: number,
): { liked: boolean; items: T[] } {
  const liked = items
    .filter((item) => item.likeCount > 0)
    .sort((a, b) => b.likeCount - a.likeCount || byStart(a, b))
  if (liked.length > 0) return { liked: true, items: liked.slice(0, count) }
  return { liked: false, items: [...items].sort(byStart).slice(0, count) }
}

/**
 * Each day of a programme in the convention's zone: from its first start to its last end, and
 * how many items it holds.
 */
export function programDaySpans(items: Timed[], timeZone: string) {
  return programDays([...items].sort(byStart), timeZone).map(({ day, items: held }) => ({
    day,
    startsAt: held[0]!.startsAt,
    endsAt: held.map((item) => item.endsAt).reduce((last, end) => (end > last ? end : last)),
    count: held.length,
  }))
}
