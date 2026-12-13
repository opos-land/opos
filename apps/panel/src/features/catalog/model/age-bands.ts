import {
  type AgeBand,
  type AgeBandSettings,
  type UpdateEditionShop,
  updateEditionShopSchema,
} from '@opos/contract'
import { wholeNumber } from './add-on-form'

/**
 * What the fields of the age bands ask the API to set: the ages, or none while the first two
 * fields are empty. The senior age is optional: an empty field is none. Null for anything the
 * contract would refuse.
 */
export function ageBandsBody(
  teen: string,
  adult: string,
  senior = '',
): Pick<UpdateEditionShop, 'ageBands'> | null {
  if (!teen.trim() && !adult.trim()) return { ageBands: null }
  const seniorAge = senior.trim() ? wholeNumber(senior) : null
  const ages = {
    teenFromAge: wholeNumber(teen),
    adultFromAge: wholeNumber(adult),
    seniorFromAge: seniorAge,
  }
  if (senior.trim() && seniorAge === null) return null
  const parsed = updateEditionShopSchema.safeParse({ ageBands: ages })
  return parsed.success ? { ageBands: parsed.data.ageBands } : null
}

/**
 * The bands that exist by the ages entered, in the order of their ages: a child, a teen and an
 * adult always, as the shop has them before any age divides them, and the senior band only with
 * its own age and the two it is saved with.
 */
export function shownBands(teen: string, adult: string, senior: string): AgeBand[] {
  const withSenior = teen.trim() !== '' && adult.trim() !== '' && senior.trim() !== ''
  return withSenior ? ['child', 'teen', 'adult', 'senior'] : ['child', 'teen', 'adult']
}

/** What the page holds of one band while it is edited. */
export type BandDraft = { blocked: boolean; message: string }

/**
 * The change of the bands' settings the drafts make: the shown bands that differ from what the
 * edition holds, and the shown bands blocked with no message, which the API refuses.
 */
export function ageBandSettingsBody(
  held: AgeBandSettings,
  drafts: Record<AgeBand, BandDraft>,
  shown: readonly AgeBand[],
): { body: NonNullable<UpdateEditionShop['ageBandSettings']>; invalid: AgeBand[] } {
  const body: NonNullable<UpdateEditionShop['ageBandSettings']> = {}
  const invalid: AgeBand[] = []
  for (const band of shown) {
    const message = drafts[band].message.trim() || null
    const { blocked } = drafts[band]
    if (blocked && message === null) invalid.push(band)
    else if (blocked !== held[band].blocked || message !== held[band].message) {
      body[band] = { blocked, message }
    }
  }
  return { body, invalid }
}
