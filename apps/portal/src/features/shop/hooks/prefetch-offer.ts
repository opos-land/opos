import { type QueryClient } from '@tanstack/react-query'
import { offerOptions } from '../api/shop'

/** Asks ahead for the offer of an edition's shop, for a page that is about to read it. */
export function prefetchOffer(client: QueryClient, tenantSlug: string, editionSlug: string) {
  void client.prefetchQuery(offerOptions(tenantSlug, editionSlug))
}
