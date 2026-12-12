import { type I18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { AGE_BANDS, type AgeBand, type Offer } from '@opos/contract'

// What an edition says of its age bands (docs/specs/0026-age-band-messages-and-blocks.md, A1-A8):
// which bands exist, the years each covers, which are blocked and the free ticket types a
// buyer may take instead of a paid one. All of it is worked out from the offer alone.

type Ages = NonNullable<Offer['ageBands']>

/**
 * The years a band covers, as the edition set its ages: the first year (none for a child) and
 * the last (none for the oldest band the edition has).
 */
export function bandRange(band: AgeBand, ages: Ages): { from: number | null; to: number | null } {
  const { teenFromAge, adultFromAge, seniorFromAge } = ages
  if (band === 'child') return { from: null, to: teenFromAge - 1 }
  if (band === 'teen') return { from: teenFromAge, to: adultFromAge - 1 }
  if (band === 'adult') {
    return { from: adultFromAge, to: seniorFromAge === null ? null : seniorFromAge - 1 }
  }
  return { from: seniorFromAge, to: null }
}

/** The bands a ticket holder can be in: the senior one only where the edition sets its age. */
export const choosableBands = (offer: Pick<Offer, 'ageBands'>): AgeBand[] =>
  AGE_BANDS.filter((band) => band !== 'senior' || offer.ageBands?.seniorFromAge != null)

/** Whether the edition sells no ticket to the band. A band it has no age for does not exist. */
export function isBlocked(offer: Offer, band: AgeBand | null): boolean {
  return (
    band !== null && choosableBands(offer).includes(band) && offer.ageBandSettings[band].blocked
  )
}

/** The blocked bands that exist, in band order. */
export const blockedBands = (offer: Offer): AgeBand[] =>
  choosableBands(offer).filter((band) => isBlocked(offer, band))

/** What the edition says to a band, or null where it says nothing. */
export const bandMessage = (offer: Offer, band: AgeBand | null): string | null =>
  band === null ? null : offer.ageBandSettings[band].message

/**
 * The ticket types on sale at no price that allow the band chosen, offered to a buyer who chose a
 * ticket type with a price (A8). A free ticket type chosen, no band chosen and merchandise alone
 * are offered nothing.
 */
export function freeTicketTypes(
  offer: Offer,
  draft: { ticketTypeId: string | null; ageBand: AgeBand | null },
): Offer['ticketTypes'] {
  const chosen = offer.ticketTypes.find((type) => type.id === draft.ticketTypeId)
  const band = draft.ageBand
  if (!chosen || band === null || chosen.priceMinor === null || chosen.priceMinor <= 0) return []
  return offer.ticketTypes.filter(
    (type) =>
      type.id !== chosen.id &&
      type.state === 'on-sale' &&
      type.priceMinor === 0 &&
      type.ageBands.includes(band),
  )
}

/** What a band is called. */
export const AGE_BAND_NAMES: Record<AgeBand, MessageDescriptor> = {
  child: msg`Child`,
  teen: msg`Teen`,
  adult: msg`Adult`,
  senior: msg`Senior`,
}

/** The years an age band covers, as the edition set them; none where it set none. */
export function bandYears(band: AgeBand, bands: Offer['ageBands']): MessageDescriptor | undefined {
  if (!bands) return undefined
  const { teenFromAge, adultFromAge, seniorFromAge } = bands
  const teenUntil = adultFromAge - 1
  const adultUntil = bandRange('adult', bands).to
  if (band === 'child') return msg({ context: 'age band', message: `under ${teenFromAge}` })
  if (band === 'teen') {
    return msg({ context: 'age band', message: `${teenFromAge} to ${teenUntil}` })
  }
  if (band === 'adult') {
    return adultUntil === null
      ? msg({ context: 'age band', message: `${adultFromAge} and over` })
      : msg({ context: 'age band', message: `${adultFromAge} to ${adultUntil}` })
  }
  return msg({ context: 'age band', message: `${seniorFromAge} and over` })
}

/** A band's name with the years it covers, where the edition set them: "Teen, 13 to 17". */
export function bandTitle(band: AgeBand, bands: Offer['ageBands'], i18n: I18n): string {
  const years = bandYears(band, bands)
  return years ? `${i18n._(AGE_BAND_NAMES[band])}, ${i18n._(years)}` : i18n._(AGE_BAND_NAMES[band])
}
