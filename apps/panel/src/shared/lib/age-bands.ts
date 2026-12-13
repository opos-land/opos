import { msg } from '@lingui/core/macro'
import { type MessageDescriptor } from '@lingui/core'
import { AGE_BANDS, type AgeBand, type EditionShop } from '@opos/contract'

/** What each age band is called, for every screen that names one. */
export const AGE_BAND_LABELS: Record<AgeBand, MessageDescriptor> = {
  child: msg`Child`,
  teen: msg`Teen`,
  adult: msg`Adult`,
  senior: msg`Senior`,
}

/**
 * What an edition sets of its age bands that decides which it offers
 * (docs/specs/0026-age-band-messages-and-blocks.md): whether it has a senior age, and the bands it
 * blocks.
 */
export interface BandRules {
  senior: boolean
  blocked: readonly AgeBand[]
}

/** The rules of the edition's shop; none blocked and no senior band while it is not read. */
export const bandRules = (
  shop: Pick<EditionShop, 'ageBands' | 'ageBandSettings'> | undefined,
): BandRules => ({
  senior: shop?.ageBands?.seniorFromAge != null,
  blocked: AGE_BANDS.filter((band) => shop?.ageBandSettings[band].blocked === true),
})

/** The bands the edition has, blocked ones too: the senior band only with a senior age (A1). */
export const existingBands = (rules: BandRules): AgeBand[] =>
  AGE_BANDS.filter((band) => band !== 'senior' || rules.senior)

/**
 * Of the bands given, in their order, those a ticket type may allow and a ticket holder may be
 * in: the ones the edition has and does not block (A4, A10).
 */
export const offeredBands = (rules: BandRules, bands: readonly AgeBand[] = AGE_BANDS): AgeBand[] =>
  bands.filter((band) => existingBands(rules).includes(band) && !rules.blocked.includes(band))
