import { type AgeBand, type Offer } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { ids, offer } from '../pages/offer.fixture'
import {
  bandMessage,
  bandRange,
  blockedBands,
  choosableBands,
  isBlocked,
  freeTicketTypes,
} from './age-bands'

const withSettings = (
  changes: Partial<Offer['ageBandSettings']>,
  seniorFromAge: number | null = null,
): Offer => {
  const base = offer()
  return {
    ...base,
    ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge },
    ageBandSettings: { ...base.ageBandSettings, ...changes },
  }
}

const free = (id: string, overrides: Partial<Offer['ticketTypes'][number]> = {}) => ({
  ...offer().ticketTypes[0]!,
  id,
  name: `Free ${id}`,
  priceMinor: 0,
  supporterPrices: [],
  ageBands: ['senior' as const],
  ...overrides,
})

describe('bandRange', () => {
  it('bounds each band by the edition ages', () => {
    const ages = { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 }
    expect(bandRange('child', ages)).toEqual({ from: null, to: 12 })
    expect(bandRange('teen', ages)).toEqual({ from: 13, to: 17 })
    expect(bandRange('adult', ages)).toEqual({ from: 18, to: 64 })
    expect(bandRange('senior', ages)).toEqual({ from: 65, to: null })
  })

  it('leaves the adult band open when there is no senior age', () => {
    const ages = { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null }
    expect(bandRange('adult', ages)).toEqual({ from: 18, to: null })
  })
})

describe('choosableBands', () => {
  it('lists senior only where the edition sets a senior age', () => {
    expect(choosableBands(withSettings({}))).toEqual(['child', 'teen', 'adult'])
    expect(choosableBands(withSettings({}, 65))).toEqual(['child', 'teen', 'adult', 'senior'])
  })
})

describe('blocked bands', () => {
  const blocked = {
    child: { blocked: true, message: 'Children enter free.' },
    senior: { blocked: true, message: 'Seniors are guests.' },
  }

  it('names the blocked bands that exist, in band order', () => {
    expect(blockedBands(withSettings(blocked, 65))).toEqual(['child', 'senior'])
    // A senior band the edition has no age for does not exist, so there is nothing to show.
    expect(blockedBands(withSettings(blocked))).toEqual(['child'])
  })

  it('says whether a band is blocked and what the edition says of it', () => {
    const shop = withSettings(
      { teen: { blocked: false, message: 'Bring the form.' }, ...blocked },
      65,
    )
    expect(isBlocked(shop, 'child')).toBe(true)
    expect(isBlocked(shop, 'teen')).toBe(false)
    expect(isBlocked(shop, null)).toBe(false)
    expect(bandMessage(shop, 'teen')).toBe('Bring the form.')
    expect(bandMessage(shop, 'adult')).toBeNull()
    expect(bandMessage(shop, null)).toBeNull()
  })
})

describe('freeTicketTypes', () => {
  const shop = (types: Offer['ticketTypes']): Offer => ({
    ...withSettings({}, 65),
    ticketTypes: [offer().ticketTypes[0]!, ...types],
  })
  const paid = { ticketTypeId: ids.standard as string | null, ageBand: 'senior' as AgeBand | null }

  it('offers a free ticket type on sale that allows the band chosen, for a paid one', () => {
    const found = freeTicketTypes(shop([free('f1')]), paid)
    expect(found.map((type) => type.id)).toEqual(['f1'])
  })

  it('offers none for a band no free ticket type allows', () => {
    const adult = { ...paid, ageBand: 'adult' as const }
    expect(freeTicketTypes(shop([free('f1')]), adult)).toEqual([])
  })

  it('offers none that is not on sale', () => {
    const closed = free('f1', { state: 'sold-out' })
    expect(freeTicketTypes(shop([closed]), paid)).toEqual([])
  })

  it('offers none on a free ticket type, nor before a band is chosen, nor for merchandise alone', () => {
    const base = shop([free('f1'), free('f2')])
    expect(freeTicketTypes(base, { ...paid, ticketTypeId: 'f1' })).toEqual([])
    expect(freeTicketTypes(base, { ...paid, ageBand: null })).toEqual([])
    expect(freeTicketTypes(base, { ...paid, ticketTypeId: null })).toEqual([])
  })

  it('offers none for a ticket type with no price shown', () => {
    const hidden = shop([free('f1')])
    hidden.ticketTypes[0] = { ...hidden.ticketTypes[0]!, priceMinor: null }
    expect(freeTicketTypes(hidden, paid)).toEqual([])
  })
})
