import { tz } from '@date-fns/tz'
import { format, isValid, parse } from 'date-fns'

/** A day, `YYYY-MM-DD`, or a day and its time to the minute, `YYYY-MM-DDTHH:mm`. */
export type WallTimeKind = 'date' | 'date-time'

/** What a field holds, the way the browser's own date and time fields held it. */
const VALUE: Record<WallTimeKind, string> = {
  date: 'yyyy-MM-dd',
  'date-time': "yyyy-MM-dd'T'HH:mm",
}

/**
 * What a field takes pasted whole, in either language: Polish as people and `Intl` write it, ISO as
 * the browser's own fields, the API and a spreadsheet hold it. Never slashes, whose order of day
 * and month tells nothing.
 */
const READ: Record<WallTimeKind, string[]> = {
  date: ['d.M.yyyy', 'yyyy-M-d'],
  'date-time': [
    'd.M.yyyy H:mm',
    'd.M.yyyy, H:mm',
    'yyyy-M-d H:mm',
    "yyyy-M-d'T'H:mm",
    "yyyy-M-d'T'H:mm:ss",
  ],
}

/** Minutes and seconds take two digits: `10:5` could mean 10:05 as well as 10:50. */
const TWO_DIGIT_MINUTES = /:\d{2}(:\d{2})?$/

// A wall time names no instant until the convention's zone reads it, so it is read and written in
// UTC: the browser's own zone would move a time it skips when its clocks go forward.
const AS_WRITTEN = { in: tz('UTC') }
const REFERENCE = new Date(Date.UTC(2000, 0, 1))

const asDate = (text: string, pattern: string) => {
  const date = parse(text, pattern, REFERENCE, AS_WRITTEN)
  // A year of four digits: `yyyy` reads `27` as the year 27.
  return isValid(date) && date.getFullYear() >= 1000 ? date : null
}

/** The value a typed or pasted text names, or null for text that names none. */
export function readWallTime(text: string, kind: WallTimeKind): string | null {
  const plain = text.trim().replace(/\s+/g, ' ')
  if (kind === 'date-time' && !TWO_DIGIT_MINUTES.test(plain)) return null
  for (const pattern of READ[kind]) {
    const date = asDate(plain, pattern)
    if (date) return format(date, VALUE[kind], AS_WRITTEN)
  }
  return null
}
