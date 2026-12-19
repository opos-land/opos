import {
  type AddOn,
  type EditionDocument,
  type MerchandiseItem,
  type TicketType,
} from '@opos/contract'
import { describe, expect, it } from 'vitest'
import {
  firstMomentOnSale,
  offeredAddOn,
  offeredItem,
  offeredTicketType,
  offerMoments,
  previewMoment,
  sellerDocuments,
  shownDocuments,
  ticketTypeStanding,
} from './offer'

const at = (moment: string) => new Date(moment)

const ticketType = (values: Partial<TicketType> = {}): TicketType => ({
  id: 't',
  editionId: 'e',
  name: 'Standard',
  shortDescription: '',
  longDescription: '',
  notice: '',
  noticeKind: 'info',
  capacity: null,
  saleStartsAt: '2027-01-01T00:00:00.000Z',
  saleEndsAt: '2027-06-01T00:00:00.000Z',
  ageBands: ['adult'],
  discountsExcluded: false,
  shownOutsideSaleWindow: true,
  position: 1,
  hidden: false,
  tiers: [
    {
      amountMinor: 12000,
      startsAt: '2027-01-01T00:00:00.000Z',
      endsAt: '2027-03-01T00:00:00.000Z',
    },
    {
      amountMinor: 15000,
      startsAt: '2027-04-01T00:00:00.000Z',
      endsAt: '2027-06-01T00:00:00.000Z',
    },
  ],
  supporterPrices: [12000, 20000],
  perks: [],
  addOnIds: [],
  merchandiseItemIds: [],
  ...values,
})

describe('a ticket type as the shop offers it', () => {
  const state = (moment: string, values: Partial<TicketType> = {}, held = 0) => {
    const offered = offeredTicketType(ticketType(values), at(moment), held)
    return offered && [offered.state, offered.priceMinor]
  }

  it('is on sale at the price of the tier covering the moment, inside its sale window', () => {
    expect(state('2027-02-01T00:00:00.000Z')).toEqual(['on-sale', 12000])
    expect(state('2027-05-01T00:00:00.000Z')).toEqual(['on-sale', 15000])
  })

  it('belongs to its sale window from its start, and no longer at its end', () => {
    expect(state('2026-12-31T23:59:59.999Z')).toEqual(['not-yet', null])
    expect(state('2027-01-01T00:00:00.000Z')).toEqual(['on-sale', 12000])
    expect(state('2027-05-31T23:59:59.999Z')).toEqual(['on-sale', 15000])
    expect(state('2027-06-01T00:00:00.000Z')).toEqual(['closed', null])
  })

  it('is not yet on sale between two tiers, and closed once none is still to come', () => {
    expect(state('2027-03-15T00:00:00.000Z')).toEqual(['not-yet', null])
    expect(state('2027-03-15T00:00:00.000Z', { tiers: ticketType().tiers.slice(0, 1) })).toEqual([
      'closed',
      null,
    ])
  })

  it('is left out outside its sale window unless its org shows it there, and when hidden', () => {
    const quiet = { shownOutsideSaleWindow: false }

    expect(state('2026-06-01T00:00:00.000Z', quiet)).toBeUndefined()
    expect(state('2027-03-15T00:00:00.000Z', quiet)).toBeUndefined()
    expect(state('2027-02-01T00:00:00.000Z', quiet)).toEqual(['on-sale', 12000])
    expect(state('2027-02-01T00:00:00.000Z', { hidden: true })).toBeUndefined()
  })

  it('is sold out once orders hold its whole capacity, and never without one', () => {
    expect(state('2027-02-01T00:00:00.000Z', { capacity: 2 }, 1)).toEqual(['on-sale', 12000])
    expect(state('2027-02-01T00:00:00.000Z', { capacity: 2 }, 2)).toEqual(['sold-out', 12000])
    expect(state('2027-02-01T00:00:00.000Z', { capacity: 0 }, 0)).toEqual(['sold-out', 12000])
    expect(state('2027-02-01T00:00:00.000Z', { capacity: null }, 10_000)).toEqual([
      'on-sale',
      12000,
    ])
  })

  // The list of editions reads across tenants only what the state of a ticket type depends on:
  // the state is told from those fields alone, the same as the shop's offer tells it.
  it('stands the same told from the fields its state depends on alone', () => {
    const { capacity, saleStartsAt, saleEndsAt, shownOutsideSaleWindow, hidden, tiers } =
      ticketType({ capacity: 2 })
    const narrow = { capacity, saleStartsAt, saleEndsAt, shownOutsideSaleWindow, hidden, tiers }

    expect(ticketTypeStanding(narrow, at('2027-02-01T00:00:00.000Z'), 1)).toEqual({
      state: 'on-sale',
      priceMinor: 12000,
    })
    expect(ticketTypeStanding(narrow, at('2027-02-01T00:00:00.000Z'), 2)).toEqual({
      state: 'sold-out',
      priceMinor: 12000,
    })
    expect(ticketTypeStanding(narrow, at('2027-03-15T00:00:00.000Z'), 0)).toEqual({
      state: 'not-yet',
      priceMinor: null,
    })
    expect(ticketTypeStanding(narrow, at('2027-06-01T00:00:00.000Z'), 0)).toEqual({
      state: 'closed',
      priceMinor: null,
    })
    expect(
      ticketTypeStanding({ ...narrow, hidden: true }, at('2027-02-01T00:00:00.000Z'), 0),
    ).toBeUndefined()
  })

  it('offers the supporter prices above the price in force alone', () => {
    const offered = (moment: string) =>
      offeredTicketType(ticketType(), at(moment), 0)!.supporterPrices

    expect(offered('2027-02-01T00:00:00.000Z')).toEqual([20000])
    expect(offered('2027-03-15T00:00:00.000Z')).toEqual([])
  })
})

// docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md: the moments a preview is shown at.
describe('the moments the offer changes at', () => {
  const now = at('2026-12-10T12:00:00.000Z')
  const moments = (types: TicketType[], preorderDeadline: Date | null = null) =>
    offerMoments(types, preorderDeadline, now).map((moment) => moment.toISOString())

  it('are now, then each start and end of a sale window and of a tier inside it, in order', () => {
    expect(moments([ticketType()])).toEqual([
      '2026-12-10T12:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
      '2027-03-01T00:00:00.000Z',
      '2027-04-01T00:00:00.000Z',
      '2027-06-01T00:00:00.000Z',
    ])
  })

  it('name a moment two ticket types share once, and the pre-order deadline of the merchandise', () => {
    const other = ticketType({
      saleStartsAt: '2027-03-01T00:00:00.000Z',
      tiers: [
        {
          amountMinor: 9000,
          startsAt: '2027-03-01T00:00:00.000Z',
          endsAt: '2027-06-01T00:00:00.000Z',
        },
      ],
    })

    expect(moments([ticketType(), other], at('2027-05-01T00:00:00.000Z'))).toEqual([
      '2026-12-10T12:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
      '2027-03-01T00:00:00.000Z',
      '2027-04-01T00:00:00.000Z',
      '2027-05-01T00:00:00.000Z',
      '2027-06-01T00:00:00.000Z',
    ])
  })

  it('leave out what is past, a tier bound outside the sale window and a hidden ticket type', () => {
    const later = (moment: string) =>
      offerMoments([ticketType()], at('2026-01-01T00:00:00.000Z'), at(moment)).map((value) =>
        value.toISOString(),
      )
    const wide = ticketType({
      tiers: [
        {
          amountMinor: 9000,
          startsAt: '2026-12-20T00:00:00.000Z',
          endsAt: '2027-08-01T00:00:00.000Z',
        },
      ],
    })

    expect(later('2027-03-15T00:00:00.000Z')).toEqual([
      '2027-03-15T00:00:00.000Z',
      '2027-04-01T00:00:00.000Z',
      '2027-06-01T00:00:00.000Z',
    ])
    expect(moments([wide])).toEqual([
      '2026-12-10T12:00:00.000Z',
      '2027-01-01T00:00:00.000Z',
      '2027-06-01T00:00:00.000Z',
    ])
    expect(moments([ticketType({ hidden: true })])).toEqual(['2026-12-10T12:00:00.000Z'])
  })
})

describe('the moment a preview shows when its org chose none', () => {
  const first = (types: TicketType[], moment = '2026-12-10T12:00:00.000Z') => {
    const now = at(moment)
    return firstMomentOnSale(types, offerMoments(types, null, now)).toISOString()
  }

  it('is the first at which a ticket type is on sale', () => {
    expect(first([ticketType()])).toBe('2027-01-01T00:00:00.000Z')
    expect(first([ticketType()], '2027-03-15T00:00:00.000Z')).toBe('2027-04-01T00:00:00.000Z')
  })

  it('is now while one is on sale, sold out or not, and while none ever is', () => {
    expect(first([ticketType()], '2027-02-01T00:00:00.000Z')).toBe('2027-02-01T00:00:00.000Z')
    expect(first([ticketType({ capacity: 0 })], '2027-02-01T00:00:00.000Z')).toBe(
      '2027-02-01T00:00:00.000Z',
    )
    expect(first([ticketType({ hidden: true })])).toBe('2026-12-10T12:00:00.000Z')
    expect(first([])).toBe('2026-12-10T12:00:00.000Z')
  })
})

describe('the moment a preview shows', () => {
  const shown = (asked?: string) => {
    const types = [ticketType()]
    const moments = offerMoments(types, null, at('2026-12-10T12:00:00.000Z'))
    return previewMoment(types, moments, asked === undefined ? undefined : at(asked)).toISOString()
  }

  it('is the one its org asked for while it is to come, a moment the offer changes at or not', () => {
    expect(shown('2027-03-01T00:00:00.000Z')).toBe('2027-03-01T00:00:00.000Z')
    expect(shown('2027-02-14T09:30:00.000Z')).toBe('2027-02-14T09:30:00.000Z')
  })

  it('is now for a moment past, as the now an address kept from a while ago names', () => {
    expect(shown('2026-12-10T11:59:59.999Z')).toBe('2026-12-10T12:00:00.000Z')
    expect(shown('2026-01-01T00:00:00.000Z')).toBe('2026-12-10T12:00:00.000Z')
    expect(shown('2026-12-10T12:00:00.000Z')).toBe('2026-12-10T12:00:00.000Z')
  })

  it('is the first at which a ticket type is on sale when its org asked for none', () => {
    expect(shown()).toBe('2027-01-01T00:00:00.000Z')
  })
})

describe('an add-on as the shop offers it', () => {
  const addOn = (values: Partial<AddOn> = {}): AddOn => ({
    id: 'a',
    editionId: 'e',
    name: 'Workshop',
    description: '',
    amountMinor: 4000,
    kind: 'limited',
    capacity: 10,
    placesLeftThreshold: 3,
    position: 1,
    hidden: false,
    picture: null,
    ...values,
  })
  const places = (held: number, values: Partial<AddOn> = {}) => {
    const { soldOut, placesLeft } = offeredAddOn(addOn(values), held)
    return [soldOut, placesLeft]
  }

  it('carries the picture the add-on has, and none when it has none', () => {
    const picture = { fileId: 'f', width: 800, height: 600 }

    expect(offeredAddOn(addOn({ picture }), 0).picture).toEqual(picture)
    expect(offeredAddOn(addOn(), 0).picture).toBeNull()
  })

  it('says how many places are left only below its threshold', () => {
    expect(places(0)).toEqual([false, null])
    expect(places(7)).toEqual([false, null])
    expect(places(8)).toEqual([false, 2])
    expect(places(10)).toEqual([true, 0])
    // More held than it has, after its capacity was lowered: still none left, never fewer.
    expect(places(12)).toEqual([true, 0])
  })

  it('never says how many are left without a threshold, and never runs out without a capacity', () => {
    expect(places(9, { placesLeftThreshold: null })).toEqual([false, null])
    expect(places(10, { placesLeftThreshold: null })).toEqual([true, null])
    const headcount = { kind: 'headcount', capacity: null, placesLeftThreshold: null } as const
    expect(places(1_000_000, headcount)).toEqual([false, null])
  })
})

describe('an item as the shop offers it', () => {
  const item = (stock: number | null, hidden = false): MerchandiseItem => ({
    id: 'i',
    editionId: 'e',
    name: 'Pin',
    description: '',
    amountMinor: 1500,
    perOrderLimit: 5,
    picturesIllustrative: false,
    position: 1,
    hidden: false,
    axes: [],
    variants: [{ id: 'v', valueIds: [], stock, hidden }],
    pictures: [],
  })
  const now = at('2027-02-01T00:00:00.000Z')
  const most = (stock: number | null, held = 0, deadline: string | null = null) =>
    offeredItem(
      item(stock),
      now,
      deadline ? at(deadline) : null,
      new Map([['v', held]]),
    ).variants.map((variant) => variant.maxQuantity)

  it('lets an order take what orders have not taken of a variant, up to the limit an order', () => {
    expect(most(100)).toEqual([5])
    expect(most(4)).toEqual([4])
    expect(most(4, 3)).toEqual([1])
    expect(most(4, 4)).toEqual([0])
    expect(most(4, 9)).toEqual([0])
  })

  it('sells an unlimited variant until the pre-order deadline, and nothing with none', () => {
    expect(most(null, 50, '2027-02-01T00:00:00.001Z')).toEqual([5])
    // The deadline itself is past it.
    expect(most(null, 50, '2027-02-01T00:00:00.000Z')).toEqual([0])
    expect(most(null)).toEqual([0])
  })

  it('leaves a hidden variant out', () => {
    expect(offeredItem(item(10, true), now, null, new Map()).variants).toEqual([])
  })
})

describe('the documents the shop links', () => {
  const document = (
    kind: EditionDocument['kind'],
    versions: string[],
    hidden = false,
  ): Pick<EditionDocument, 'kind' | 'title' | 'hidden' | 'versions'> => ({
    kind,
    title: `A ${kind}`,
    hidden,
    versions: versions.map((id) => ({ id }) as EditionDocument['versions'][number]),
  })

  it('are the newest version of each document shown, and none of a hidden one or one with no version', () => {
    expect(
      shownDocuments([
        document('shop-terms', ['v2', 'v1']),
        document('privacy-policy', ['p1'], true),
        document('other', []),
        document('edition-rules', ['r1']),
      ]),
    ).toEqual([
      { kind: 'shop-terms', title: 'A shop-terms', versionId: 'v2' },
      { kind: 'edition-rules', title: 'A edition-rules', versionId: 'r1' },
    ])
  })

  it('beside the seller are the shop terms and the privacy policy alone, in their order', () => {
    const shown = shownDocuments([
      document('shop-terms', ['t1']),
      document('privacy-policy', ['p1']),
      document('edition-rules', ['r1']),
      document('other', ['o1']),
    ])
    expect(sellerDocuments(shown).map((shop) => shop.versionId)).toEqual(['t1', 'p1'])
  })
})
