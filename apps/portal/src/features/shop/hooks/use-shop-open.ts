import { useQuery } from '@tanstack/react-query'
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
