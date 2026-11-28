import { type ListedEdition } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { countryAt, mapPins, OUTLINES } from './map'

const edition = (id: string, point: [number, number] | null, venueCity: string | null = null) =>
  ({
    id,
    slug: id,
    name: id,
    startsAt: '2027-06-01T08:00:00.000Z',
    endsAt: '2027-06-03T18:00:00.000Z',
    venueCity,
    venueLatitude: point?.[0] ?? null,
    venueLongitude: point?.[1] ?? null,
    tenant: { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw', logo: null },
  }) as ListedEdition

describe('mapPins', () => {
  it('pins the editions that have a point, in the order they come, and leaves the others out', () => {
    const pins = mapPins([
      edition('a', [50.0647, 19.945], 'Kraków'),
      edition('nowhere', null, 'Gdańsk'),
      edition('b', [54.352, 18.6466], 'Gdańsk'),
    ])

    expect(pins.map((pin) => [pin.city, pin.editions.map((e) => e.id)])).toEqual([
      ['Kraków', ['a']],
      ['Gdańsk', ['b']],
    ])
    expect(pins[0]).toMatchObject({ lat: 50.0647, lng: 19.945 })
  })

  it('puts editions at one place under one pin', () => {
    const pins = mapPins([
      edition('a', [52.4064, 16.9252], 'Poznań'),
      edition('b', [50.0647, 19.945], 'Kraków'),
      // A street away: the same pin on a map of countries.
      edition('c', [52.4081, 16.9301], 'Poznań'),
    ])

    expect(pins.map((pin) => pin.editions.map((e) => e.id))).toEqual([['a', 'c'], ['b']])
    expect(new Set(pins.map((pin) => pin.key)).size).toBe(2)
  })
})

describe('countryAt', () => {
  it('names the country a point lies in, and none for the sea or beyond the map', () => {
    expect(countryAt(52.4064, 16.9252)).toBe('PL')
    expect(countryAt(50.0755, 14.4378)).toBe('CZ')
    expect(countryAt(52.52, 13.405)).toBe('DE')
    // The Baltic, between Gdańsk and Sweden.
    expect(countryAt(55.6, 18.2)).toBeNull()
    expect(countryAt(40.4168, -3.7038)).toBeNull()
  })
})

describe('OUTLINES', () => {
  it('holds each country once, by its two-letter code, with rings of latitude and longitude pairs', () => {
    const codes = OUTLINES.countries.map((country) => country.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const country of OUTLINES.countries) {
      expect(country.code).toMatch(/^[A-Z]{2}$/)
      for (const ring of country.rings) expect(ring.length % 2).toBe(0)
    }
  })
})
