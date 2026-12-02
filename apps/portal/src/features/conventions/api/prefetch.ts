import { type QueryClient } from '@tanstack/react-query'
import { prefetchOffer } from '../../shop'
import {
  conventionOptions,
  editionOptions,
  editionsOptions,
  gettingThereOptions,
  partnersOptions,
  questionsOptions,
} from './conventions'

// What a page of a convention reads, asked ahead by a link that leads to it (`PrefetchLink`):
// the very queries the page asks itself, so it opens with their answers.

/**
 * An edition's page: its convention, the edition, the convention's editions, the partners, the
 * questions, the way to its venue and the shop's offer.
 */
export function prefetchEdition(client: QueryClient, slug: string, editionSlug: string) {
  void client.prefetchQuery(conventionOptions(slug))
  void client.prefetchQuery(editionOptions(slug, editionSlug))
  void client.prefetchQuery(editionsOptions(slug))
  void client.prefetchQuery(partnersOptions(slug, editionSlug))
  void client.prefetchQuery(questionsOptions(slug, editionSlug))
  void client.prefetchQuery(gettingThereOptions(slug, editionSlug))
  prefetchOffer(client, slug, editionSlug)
}
