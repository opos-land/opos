import { type ListedTicketSales } from '@opos/contract'
import { type StandingTicketType, ticketTypeStanding } from '../checkout/offer'

/** A ticket type as the list of editions reads it: what its state in the offer depends on. */
export type ListedTicketType = StandingTicketType & { id: string }

/**
 * Where the ticket sales of an edition stand at `at`, as the list of editions says: a closed shop
 * has not started selling; an open one is on sale from the lowest price a ticket costs now to the
 * highest, else has not started while a ticket type is still to come, else is sold out where one
 * ran out, else is over. It reads the ticket types as the shop's offer shows them, a hidden one
 * nowhere and one outside its window only where the org shows it there. Only while the offer
 * shows none does it read those the shop holds back until their window, to tell sales that have
 * not started from sales that are over.
 */
export function ticketSales(
  open: boolean,
  types: readonly ListedTicketType[],
  held: ReadonlyMap<string, number>,
  at: Date,
): ListedTicketSales {
  if (!open) return { state: 'not-yet' }
  const offer = (shownOutsideSaleWindow: boolean) =>
    types.flatMap(
      (type) =>
        ticketTypeStanding(
          shownOutsideSaleWindow ? { ...type, shownOutsideSaleWindow } : type,
          at,
          held.get(type.id) ?? 0,
        ) ?? [],
    )
  const shown = offer(false)
  const offered = shown.length > 0 ? shown : offer(true)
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
