import {
  type AddOn,
  type EditionDocument,
  type MerchandiseItem,
  type Offer,
  offeredSupporterPrices,
  priceAt,
  SELLER_DOCUMENT_KINDS,
  type ShopDocument,
  type TicketType,
} from '@opos/contract'

type OfferedTicketType = Offer['ticketTypes'][number]

/** What the state of a ticket type in the shop's offer depends on, and nothing else of it. */
export type StandingTicketType = Pick<
  TicketType,
  'capacity' | 'saleStartsAt' | 'saleEndsAt' | 'shownOutsideSaleWindow' | 'hidden' | 'tiers'
>

/**
 * Where a ticket type stands in the shop's offer at a moment, or undefined where the shop does
 * not show it: hidden, or outside its sale window with nothing saying to show it there. It is on
 * sale inside its window while a price tier covers the moment; a sale window holds its start and
 * not its end.
 */
export function ticketTypeStanding(
  type: StandingTicketType,
  at: Date,
  held: number,
): Pick<OfferedTicketType, 'state' | 'priceMinor'> | undefined {
  if (type.hidden) return undefined
  const moment = at.getTime()
  const inWindow = Date.parse(type.saleStartsAt) <= moment && moment < Date.parse(type.saleEndsAt)
  const price = inWindow ? priceAt(type.tiers, at) : null
  if (price !== null) {
    const soldOut = type.capacity !== null && held >= type.capacity
    return { state: soldOut ? 'sold-out' : 'on-sale', priceMinor: price }
  }
  if (!type.shownOutsideSaleWindow) return undefined
  // Not on sale yet while its window or a later tier is still to come; closed once neither is.
  const later =
    moment < Date.parse(type.saleStartsAt) ||
    (inWindow && type.tiers.some((tier) => Date.parse(tier.startsAt) > moment))
  return { state: later ? 'not-yet' : 'closed', priceMinor: null }
}

/** What the moments the shop's offer changes at depend on, of a ticket type. */
export type TimedTicketType = Pick<TicketType, 'saleStartsAt' | 'saleEndsAt' | 'hidden' | 'tiers'>

/**
 * The moments from `now` on at which the shop's offer changes, in their order, the first of them
 * `now`: each coming start and end of a shown ticket type's sale window and of a price tier inside
 * it, and the merchandise's pre-order deadline. Between two of them the offer stands as it does at
 * the earlier one (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export function offerMoments(
  types: readonly TimedTicketType[],
  preorderDeadline: Date | null,
  now: Date,
): [Date, ...Date[]] {
  const coming = new Set<number>()
  for (const type of types) {
    if (type.hidden) continue
    const [start, end] = [Date.parse(type.saleStartsAt), Date.parse(type.saleEndsAt)]
    coming.add(start).add(end)
    for (const tier of type.tiers) {
      for (const bound of [Date.parse(tier.startsAt), Date.parse(tier.endsAt)]) {
        if (start < bound && bound < end) coming.add(bound)
      }
    }
  }
  if (preorderDeadline) coming.add(preorderDeadline.getTime())
  const later = [...coming].filter((moment) => moment > now.getTime()).sort((a, b) => a - b)
  return [now, ...later.map((moment) => new Date(moment))]
}

/**
 * The moment a preview of the shop shows when its org chose none: the first of `moments` at which
 * a ticket type is on sale, sold out or not, or the first of them when none ever is.
 */
export function firstMomentOnSale(
  types: readonly StandingTicketType[],
  moments: readonly [Date, ...Date[]],
): Date {
  const onSale = moments.find((moment) =>
    types.some((type) => (ticketTypeStanding(type, moment, 0)?.priceMinor ?? null) !== null),
  )
  return onSale ?? moments[0]
}

/**
 * The moment a preview of the shop shows: the one its org asked for while it is still to come,
 * now for one past, as the now an address kept from a while ago names, and without one the first
 * of `moments` at which a ticket type is on sale
 * (docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md).
 */
export function previewMoment(
  types: readonly StandingTicketType[],
  moments: readonly [Date, ...Date[]],
  asked?: Date,
): Date {
  if (asked === undefined) return firstMomentOnSale(types, moments)
  return asked > moments[0] ? asked : moments[0]
}

/** A ticket type as the shop offers it at a moment, or undefined where the shop does not show it. */
export function offeredTicketType(
  type: TicketType,
  at: Date,
  held: number,
): OfferedTicketType | undefined {
  const standing = ticketTypeStanding(type, at, held)
  if (!standing) return undefined
  return {
    id: type.id,
    name: type.name,
    shortDescription: type.shortDescription,
    longDescription: type.longDescription,
    notice: type.notice,
    noticeKind: type.noticeKind,
    perks: type.perks,
    ageBands: type.ageBands,
    discountsExcluded: type.discountsExcluded,
    addOnIds: type.addOnIds,
    merchandiseItemIds: type.merchandiseItemIds,
    ...standing,
    supporterPrices:
      standing.priceMinor === null
        ? []
        : offeredSupporterPrices(type.supporterPrices, standing.priceMinor),
  }
}

/** An add-on as the shop offers it: whether a place is left, and how many below its threshold. */
export function offeredAddOn(addOn: AddOn, held: number): Offer['addOns'][number] {
  const left = addOn.capacity === null ? null : Math.max(addOn.capacity - held, 0)
  return {
    id: addOn.id,
    name: addOn.name,
    description: addOn.description,
    amountMinor: addOn.amountMinor,
    kind: addOn.kind,
    soldOut: left === 0,
    placesLeft:
      left !== null && addOn.placesLeftThreshold !== null && left < addOn.placesLeftThreshold
        ? left
        : null,
    picture: addOn.picture,
  }
}

/**
 * An item as the shop offers it at a moment: the variants that are not hidden, each with the most
 * one order may take of it. A variant with a stock sells what orders have not taken of it; an
 * unlimited one sells until the edition's pre-order deadline, and nothing where there is none.
 */
export function offeredItem(
  item: MerchandiseItem,
  at: Date,
  preorderDeadline: Date | null,
  held: ReadonlyMap<string, number>,
): Offer['items'][number] {
  const preorder = preorderDeadline !== null && at.getTime() < preorderDeadline.getTime()
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    amountMinor: item.amountMinor,
    perOrderLimit: item.perOrderLimit,
    picturesIllustrative: item.picturesIllustrative,
    pictures: item.pictures.map(({ fileId, width, height }) => ({ fileId, width, height })),
    axes: item.axes,
    variants: item.variants
      .filter((variant) => !variant.hidden)
      .map((variant) => {
        const left =
          variant.stock === null
            ? preorder
              ? item.perOrderLimit
              : 0
            : Math.max(variant.stock - (held.get(variant.id) ?? 0), 0)
        return {
          id: variant.id,
          valueIds: variant.valueIds,
          maxQuantity: Math.min(item.perOrderLimit, left),
        }
      }),
  }
}

/** The documents the shop links: the newest version of each it shows, in the order given. */
export const shownDocuments = (
  documents: readonly Pick<EditionDocument, 'kind' | 'title' | 'hidden' | 'versions'>[],
): ShopDocument[] =>
  documents.flatMap((document) =>
    document.hidden || !document.versions[0]
      ? []
      : [{ kind: document.kind, title: document.title, versionId: document.versions[0].id }],
  )

/**
 * The documents the seller band links beside the seller: the shop terms and the privacy policy of
 * those the shop links (docs/specs/0029-seller-details-on-the-shops-pages.md, R11).
 */
export const sellerDocuments = (documents: readonly ShopDocument[]): ShopDocument[] =>
  documents.filter((document) =>
    (SELLER_DOCUMENT_KINDS as readonly string[]).includes(document.kind),
  )
