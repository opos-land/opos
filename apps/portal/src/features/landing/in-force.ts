import { type I18n } from '@lingui/core'

/**
 * The day a legal page came into force, written in full in the reader's language. The day is read
 * at noon in Poland, where OPOS is run, so no browser's time zone moves it to another day.
 */
export function formatInForceFrom(i18n: I18n, day: string): string {
  return i18n.date(new Date(`${day}T12:00:00Z`), { dateStyle: 'long', timeZone: 'Europe/Warsaw' })
}
