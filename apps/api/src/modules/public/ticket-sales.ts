import { type ListedTicketSales, type TicketType } from '@opos/contract'
import { offeredTicketType } from '../checkout/offer'

/**
 * Where the ticket sales of an edition stand at `at`, as the list of editions says: a closed shop
 * has not started selling; an open one is on sale from the lowest price a ticket costs now to the
 * highest, else has not started while a ticket type is still to come, else is sold out where one
 * ran out, else is over. Each ticket type stands as the shop's offer would put it, a hidden one
 * nowhere, and also one the shop shows only inside its sale window.
 */
export function ticketSales(
  open: boolean,
  types: readonly TicketType[],
  held: ReadonlyMap<string, number>,
  at: Date,
): ListedTicketSales {
  if (!open) return { state: 'not-yet' }
  const offered = types.flatMap(
    (type) =>
      offeredTicketType({ ...type, shownOutsideSaleWindow: true }, at, held.get(type.id) ?? 0) ??
      [],
  )
  const prices = offered.flatMap((type) =>
    type.state === 'on-sale' && type.priceMinor !== null ? [type.priceMinor] : [],
  )
  if (prices.length > 0) {
    return { state: 'on-sale', fromMinor: Math.min(...prices), toMinor: Math.max(...prices) }
  }
  const states = new Set(offered.map((type) => type.state))
  if (offered.length === 0 || states.has('not-yet')) return { state: 'not-yet' }
  return { state: states.has('sold-out') ? 'sold-out' : 'closed' }
}
