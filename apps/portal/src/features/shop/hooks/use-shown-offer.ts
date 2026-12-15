import { type Offer, type PreviewOffer } from '@opos/contract'
import {
  hashKey,
  partialMatchKey,
  type Query,
  type QueryClient,
  type QueryKey,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'
import { errorCode, isNotFound, isPermissionDenied } from '../../../shared/lib/errors'
import { previewOfferOptions, usePreviewEdition } from '../../preview'
import { offerOptions } from '../api/shop'

/** An answer that takes the preview away from the account, as opposed to a failure to read it. */
const isRefusal = (error: unknown) =>
  isPermissionDenied(error) || isNotFound(error) || errorCode(error) === 'tenant.suspended'

/** Whether the API last refused or read the preview of each edition a page shows. */
interface Refusals {
  followed: Map<string, { key: QueryKey; refused: boolean }>
  listeners: Set<() => void>
}

const refusalsByClient = new WeakMap<QueryClient, Refusals>()

/**
 * The refusals of the client's previews, kept in the order the API answered: a refusal holds for
 * the edition, at every moment, until the API reads one of its previews again, and another failure
 * changes nothing.
 */
function refusalsOf(client: QueryClient): Refusals {
  const known = refusalsByClient.get(client)
  if (known) return known
  const refusals: Refusals = { followed: new Map(), listeners: new Set() }
  client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated') return
    const { action } = event
    // The cache types its queries' keys loosely; a key is a QueryKey all the same.
    const { queryKey } = event.query as Query
    const refused =
      action.type === 'success' ? false : action.type === 'error' && isRefusal(action.error)
    if (action.type !== 'success' && !refused) return
    let changed = false
    for (const edition of refusals.followed.values()) {
      if (edition.refused === refused || !partialMatchKey(queryKey, edition.key)) {
        continue
      }
      edition.refused = refused
      changed = true
    }
    if (changed) for (const listener of refusals.listeners) listener()
  })
  refusalsByClient.set(client, refusals)
  return refusals
}

/** Whether the API refused the edition's preview since it last read it. */
function useRefused(editionKey: QueryKey) {
  const refusals = refusalsOf(useQueryClient())
  const hash = hashKey(editionKey)
  // An edition is followed from the page that first shows it, before its preview is asked.
  if (!refusals.followed.has(hash)) refusals.followed.set(hash, { key: editionKey, refused: false })
  const subscribe = useCallback(
    (listener: () => void) => {
      refusals.listeners.add(listener)
      return () => refusals.listeners.delete(listener)
    },
    [refusals],
  )
  return useSyncExternalStore(subscribe, () => refusals.followed.get(hash)?.refused === true)
}

/** The offer a page shows, once it is known. */
export type ShownOffer =
  | { status: 'pending' }
  | { status: 'ready'; offer: Offer; preview: false }
  | {
      status: 'ready'
      /** The offer at the moment it names, with the moments it changes at. */
      offer: PreviewOffer
      /** What only the edition's orgs see: the shop or its edition is not public. */
      preview: true
    }
  | { status: 'not-found' }
  | { status: 'error'; error: unknown }

/**
 * The offer of an edition's shop as the page shows it: the shop's, as anyone reads it, or, for an
 * org with tickets read access, its catalog while the shop is not open or the edition not
 * published (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S1-S5), at the moment
 * `at` names or the one the API chooses without it
 * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md). An open shop shows at once; a
 * closed one and one not there wait until it is known what the account sees. An edition the
 * account sees unpublished has no shop anyone reads, so only its preview is asked.
 */
export function useShownOffer(
  tenantSlug: string,
  editionSlug: string,
  at?: string | null,
): ShownOffer {
  const seen = usePreviewEdition(tenantSlug, editionSlug)
  const unpublished = seen.edition?.isPublished === false
  const shopOptions = offerOptions(tenantSlug, editionSlug)
  const answeredNotThere = isNotFound(useQueryClient().getQueryState(shopOptions.queryKey)?.error)
  const shop = useQuery({
    ...shopOptions,
    enabled: !unpublished,
    // Each reader that mounts would ask a shop not there again and put the offer back to pending,
    // which takes away and brings back the very part that reads it. Any other failure may pass,
    // so it is asked again.
    retryOnMount: !answeredNotThere,
  })
  const notThere = unpublished || (shop.isError && isNotFound(shop.error))
  const needed = seen.edition?.reads.shop === true && (notThere || shop.data?.open === false)
  const editionId = seen.edition?.id ?? ''
  // The key of the edition's preview at no moment named, which its key at every moment matches.
  const editionKey = previewOfferOptions(tenantSlug, editionId).queryKey
  const preview = useQuery({
    ...previewOfferOptions(tenantSlug, editionId, at ?? undefined),
    enabled: needed,
    // Another moment keeps the offer shown, and the choice of it, until it is read; another
    // edition's offer never stands in for the edition's own.
    placeholderData: (previous, previousQuery) =>
      previousQuery && partialMatchKey(previousQuery.queryKey, editionKey) ? previous : undefined,
  })

  // A preview the API now refuses is not shown from the cache, the seller it names included
  // (docs/specs/0029-seller-details-on-the-shops-pages.md); another failure keeps it shown.
  const refused = useRefused(editionKey)

  if (needed) {
    if (preview.data && !refused) return { status: 'ready', offer: preview.data, preview: true }
    if (preview.isPending) return { status: 'pending' }
    // A preview that cannot be read, as after the org's permission was taken away, leaves the
    // shop as anyone sees it.
    if (!shop.data) return { status: 'error', error: preview.error }
  }
  if (unpublished) return { status: 'not-found' }
  if (shop.isPending) return { status: 'pending' }
  if (shop.isError && !notThere) return { status: 'error', error: shop.error }
  if (shop.data?.open === true) return { status: 'ready', offer: shop.data, preview: false }
  if (!seen.settled) return { status: 'pending' }
  return shop.data ? { status: 'ready', offer: shop.data, preview: false } : { status: 'not-found' }
}

/**
 * What the checkout of a ticket type, `none` for merchandise alone, starts from. A preview's is
 * priced at the moment its offer is shown at, a test's now
 * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export function checkoutStart(
  ticketType: string,
  shown: ShownOffer,
): { ticketType: string; at?: string } {
  return shown.status === 'ready' && shown.preview && shown.offer.moments.length > 0
    ? { ticketType, at: shown.offer.at }
    : { ticketType }
}
