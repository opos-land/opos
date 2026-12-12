import { useQuery } from '@tanstack/react-query'
import { myOrderPath } from '../../../shared/config/routes'
import { useSession } from '../../../shared/lib/session'
import { myOrdersOptions } from '../api/shop'

/** How often the orders are asked for again while one of them awaits its payment. */
const ASK_AGAIN_MS = 5000

/**
 * The signed-in account's orders in a convention, read once for every list and page of them and
 * again while an order of them awaits its payment. Nobody signed out asks for them.
 */
export function useMyOrders(tenantSlug: string) {
  const signedIn = useSession((state) => state.account !== null)
  const orders = useQuery({
    ...myOrdersOptions(tenantSlug),
    enabled: signedIn,
    // A buyer back from the provider sees "Paid" by itself once the payment is confirmed. An
    // order is within its hold by the shop's word, never by the clock of this device.
    refetchInterval: (query) =>
      query.state.data?.some((order) => order.payable) ? ASK_AGAIN_MS : false,
  })
  return { signedIn, orders }
}

/**
 * The page of the signed-in account's ticket in an edition: its newest order there that holds a
 * ticket and is paid while its email is the account's, which its QR code tells
 * (docs/specs/0025-account-orders-across-conventions.md, A13). None for a visitor, and none while
 * the orders are read.
 */
export function useMyTicketPath(tenantSlug: string, editionId: string | undefined) {
  const { orders } = useMyOrders(tenantSlug)
  const ticket = orders.data?.find(
    (order) =>
      order.edition.id === editionId &&
      order.qrCode !== null &&
      order.lines.some((line) => line.kind === 'ticket'),
  )
  return ticket && myOrderPath(tenantSlug, ticket.id)
}
