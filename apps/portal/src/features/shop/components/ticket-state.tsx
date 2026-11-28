import { Trans } from '@lingui/react/macro'
import { type Offer } from '@opos/contract'

/** Why a ticket type cannot be chosen now, or nothing while it is on sale. */
export function TicketState({ state }: { state: Offer['ticketTypes'][number]['state'] }) {
  if (state === 'not-yet') return <Trans>Not yet on sale</Trans>
  if (state === 'closed') return <Trans>Sales closed</Trans>
  if (state === 'sold-out') return <Trans>Sold out</Trans>
  return null
}
