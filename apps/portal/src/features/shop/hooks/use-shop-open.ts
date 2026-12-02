import { type QueryClient, useQuery } from '@tanstack/react-query'
import { offerOptions } from '../api/shop'

/**
 * Whether the edition's shop is open, as its offer says: a page leads to the shop only then. Not
 * until the offer answers, and not where it cannot be read.
 */
export function useShopOpen(tenantSlug: string, editionSlug: string) {
  const offer = useQuery(offerOptions(tenantSlug, editionSlug))
  return offer.data?.open === true
}

/** The offer of an edition's shop, once it answers; nothing while it cannot be read. */
export function useOffer(tenantSlug: string, editionSlug: string) {
  return useQuery(offerOptions(tenantSlug, editionSlug)).data
}

/** Asks ahead for the offer of an edition's shop, for a page that is about to read it. */
export function prefetchOffer(client: QueryClient, tenantSlug: string, editionSlug: string) {
  void client.prefetchQuery(offerOptions(tenantSlug, editionSlug))
}
