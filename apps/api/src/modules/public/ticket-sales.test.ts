import { type TicketType } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { ticketSales } from './ticket-sales'

const NOW = new Date('2027-02-01T00:00:00.000Z')

const ticketType = (id: string, values: Partial<TicketType> = {}): TicketType => ({
  id,
  editionId: 'e',
  name: id,
  shortDescription: '',
  longDescription: '',
  capacity: null,
  saleStartsAt: '2027-01-01T00:00:00.000Z',
  saleEndsAt: '2027-06-01T00:00:00.000Z',
  ageBands: ['adult'],
  discountsExcluded: false,
  shownOutsideSaleWindow: false,
  position: 1,
  hidden: false,
  tiers: [
    {
      amountMinor: 12000,
      startsAt: '2027-01-01T00:00:00.000Z',
      endsAt: '2027-06-01T00:00:00.000Z',
    },
  ],
  supporterPrices: [],
  perks: [],
  addOnIds: [],
  merchandiseItemIds: [],
  ...values,
})

const priced = (id: string, amountMinor: number, values: Partial<TicketType> = {}) =>
  ticketType(id, {
    tiers: [{ ...ticketType(id).tiers[0]!, amountMinor }],
    ...values,
  })

const none = new Map<string, number>()

describe('where the ticket sales of a listed edition stand', () => {
  it('are on sale from the lowest price a ticket costs now to the highest', () => {
    expect(ticketSales(true, [priced('a', 12000), priced('b', 6000)], none, NOW)).toEqual({
      state: 'on-sale',
      fromMinor: 6000,
      toMinor: 12000,
    })
    expect(ticketSales(true, [priced('a', 0)], none, NOW)).toEqual({
      state: 'on-sale',
      fromMinor: 0,
      toMinor: 0,
    })
  })

  it('leave out a hidden ticket type, one sold out and one outside its sale window', () => {
    const types = [
      priced('cheap but hidden', 1000, { hidden: true }),
      priced('sold out', 3000, { capacity: 2 }),
      priced('ended', 4000, { saleEndsAt: '2027-01-15T00:00:00.000Z' }),
      priced('on sale', 6000),
    ]

    expect(ticketSales(true, types, new Map([['sold out', 2]]), NOW)).toEqual({
      state: 'on-sale',
      fromMinor: 6000,
      toMinor: 6000,
    })
  })

  it('price a ticket type at the tier in force, not at a later one', () => {
    const tiers = [
      {
        amountMinor: 8000,
        startsAt: '2027-01-01T00:00:00.000Z',
        endsAt: '2027-03-01T00:00:00.000Z',
      },
      {
        amountMinor: 9000,
        startsAt: '2027-03-01T00:00:00.000Z',
        endsAt: '2027-06-01T00:00:00.000Z',
      },
    ]

    expect(ticketSales(true, [ticketType('a', { tiers })], none, NOW)).toMatchObject({
      fromMinor: 8000,
      toMinor: 8000,
    })
  })

  it('have not started while the shop is closed, whatever its ticket types say', () => {
    expect(ticketSales(false, [priced('a', 12000)], none, NOW)).toEqual({ state: 'not-yet' })
  })

  it('have not started while a ticket type is still to come, shown before its window or not', () => {
    const later = { saleStartsAt: '2027-03-01T00:00:00.000Z' }

    expect(ticketSales(true, [ticketType('a', later)], none, NOW)).toEqual({ state: 'not-yet' })
    expect(
      ticketSales(true, [ticketType('a', { ...later, shownOutsideSaleWindow: true })], none, NOW),
    ).toEqual({ state: 'not-yet' })
    // One sold out does not hide that another the shop shows is still to come.
    expect(
      ticketSales(
        true,
        [
          priced('b', 3000, { capacity: 1 }),
          ticketType('a', { ...later, shownOutsideSaleWindow: true }),
        ],
        new Map([['b', 1]]),
        NOW,
      ),
    ).toEqual({ state: 'not-yet' })
  })

  // The list says what the shop's offer shows: a ticket type the shop hides until its window is
  // not told while another one stands in the offer.
  it('say nothing of a ticket type to come that the shop hides, while it shows another', () => {
    const later = { saleStartsAt: '2027-03-01T00:00:00.000Z' }

    expect(
      ticketSales(
        true,
        [priced('b', 3000, { capacity: 1 }), ticketType('a', later)],
        new Map([['b', 1]]),
        NOW,
      ),
    ).toEqual({ state: 'sold-out' })
    expect(
      ticketSales(
        true,
        [
          ticketType('b', { saleEndsAt: '2027-01-15T00:00:00.000Z', shownOutsideSaleWindow: true }),
          ticketType('a', later),
        ],
        none,
        NOW,
      ),
    ).toEqual({ state: 'closed' })
  })

  it('have not started in an open shop with no ticket type, or with hidden ones alone', () => {
    expect(ticketSales(true, [], none, NOW)).toEqual({ state: 'not-yet' })
    expect(ticketSales(true, [priced('a', 1000, { hidden: true })], none, NOW)).toEqual({
      state: 'not-yet',
    })
  })

  it('are sold out while a ticket type ran out and none is on sale or to come, and over once none sells', () => {
    const ended = { saleEndsAt: '2027-01-15T00:00:00.000Z' }

    expect(
      ticketSales(true, [priced('a', 3000, { capacity: 1 })], new Map([['a', 1]]), NOW),
    ).toEqual({ state: 'sold-out' })
    expect(
      ticketSales(
        true,
        [priced('a', 3000, { capacity: 1 }), ticketType('b', ended)],
        new Map([['a', 1]]),
        NOW,
      ),
    ).toEqual({ state: 'sold-out' })
    expect(ticketSales(true, [ticketType('b', ended)], none, NOW)).toEqual({ state: 'closed' })
  })
})
