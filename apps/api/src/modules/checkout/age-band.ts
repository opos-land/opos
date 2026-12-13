import { type AgeBand, type Offer } from '@opos/contract'
import { ageBandBlocked, invalidOrder } from './checkout.errors'

/**
 * The age band of a ticket holder as the edition lets it be chosen
 * (docs/specs/0026-age-band-messages-and-blocks.md, A7 and A10), for an order of the shop and for
 * a manual order alike: a blocked band is refused whatever the ticket type allows, and a senior is
 * placed only where the edition sets a senior age and the ticket type allows the band.
 */
export function checkAgeBand(
  offer: Pick<Offer, 'ageBands' | 'ageBandSettings'>,
  ticketType: Pick<Offer['ticketTypes'][number], 'ageBands'>,
  ageBand: AgeBand | null,
) {
  if (ageBand !== null && offer.ageBandSettings[ageBand].blocked) throw ageBandBlocked(ageBand)
  if (ageBand === null || !ticketType.ageBands.includes(ageBand)) {
    throw invalidOrder('ageBand', 'The ticket type does not allow the age band')
  }
  if (ageBand === 'senior' && offer.ageBands?.seniorFromAge == null) {
    throw invalidOrder('ageBand', 'The edition has no senior age band')
  }
}
