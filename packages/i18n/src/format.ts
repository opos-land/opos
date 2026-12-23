import type { Locale } from './locales'

/** Dates always carry an explicit time zone: programme times use the tenant's. */
export const formatDateTime = (
  value: Date,
  locale: Locale,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
) => new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(value)

/** An amount in minor units (grosze for PLN) in the given ISO 4217 currency. */
export const formatMoney = (amountMinor: number, currency: string, locale: Locale) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amountMinor / 100)

/**
 * An amount in minor units written short, for a place with no room for every digit, such as the
 * axis of a chart: thousands and millions are named as the language names them, with one decimal
 * at most.
 */
export const formatMoneyShort = (amountMinor: number, currency: string, locale: Locale) =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amountMinor / 100)

const KILOBYTE = 1024
const MEGABYTE = 1024 ** 2
const GIGABYTE = 1024 ** 3

/** The size of a file, or of many, as the language writes it, in the unit that keeps it short. */
export function formatFileSize(bytes: number, locale: Locale) {
  const [value, unit] =
    bytes >= GIGABYTE
      ? [bytes / GIGABYTE, 'gigabyte']
      : bytes >= MEGABYTE
        ? [bytes / MEGABYTE, 'megabyte']
        : bytes >= KILOBYTE
          ? [bytes / KILOBYTE, 'kilobyte']
          : [bytes, 'byte']
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    // A count of bytes is a word, which the language declines; the larger units are symbols.
    unitDisplay: unit === 'byte' ? 'long' : 'short',
    maximumFractionDigits: 1,
  }).format(value)
}

/**
 * The amount a person typed, in minor units: digits with an optional decimal part of one or two
 * digits after a comma or a dot, spaces between the digits aside. Null for anything else, a
 * negative amount and a third decimal among them. The digits are read as they stand, never through
 * a float, so no minor unit is lost.
 */
export function parseMoney(text: string): number | null {
  const match = /^(\d*)(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, ''))
  if (!match || (match[1] === '' && match[2] === undefined)) return null
  const minor = Number(match[1] || '0') * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}

/** An amount in minor units as a field holds it: two decimals, no grouping, no currency. */
export const moneyInput = (amountMinor: number, locale: Locale) =>
  new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(amountMinor / 100)
