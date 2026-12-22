/**
 * The day a legal page came into force, written in full in the language asked for: the reader's in
 * a summary, Polish in the document that binds. The day is read at noon in Poland, where OPOS is
 * run, so no browser's time zone moves it to another day.
 */
export function formatInForceFrom(locale: string, day: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'Europe/Warsaw' }).format(
    new Date(`${day}T12:00:00Z`),
  )
}
