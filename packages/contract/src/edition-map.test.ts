import { describe, expect, it } from 'vitest'
import {
  createSpotSchema,
  createTravelOptionSchema,
  MAX_SPOTS,
  MAX_TRAVEL_OPTIONS,
  setVenueSchema,
  spotsContract,
  travelOptionsContract,
  updateSpotSchema,
  updateTravelOptionSchema,
  venueContract,
} from './edition-map'
import { errorCodes } from './errors'
import { contract } from './index'
import { publicEditionSchema, publicGettingThereSchema } from './public'

// An edition's map (docs/specs/0021-edition-map.md).

const refused = (result: { success: boolean }) => expect(result.success).toBe(false)

const venue = {
  venueName: 'Congress Hall',
  venueAddress: '1 Main St',
  venueCity: 'Poznań',
  venueLatitude: 52.4064,
  venueLongitude: 16.9252,
  venueNote: 'By tram.',
}

describe('the venue', () => {
  it('is set whole: each part, its point and its note, null to clear one', () => {
    expect(setVenueSchema.parse({ ...venue, venueName: '  Congress Hall ' })).toEqual(venue)
    const none = Object.fromEntries(Object.keys(venue).map((key) => [key, null]))
    expect(setVenueSchema.parse(none)).toEqual(none)
    refused(setVenueSchema.safeParse({ venueName: 'Congress Hall' }))
  })

  it.each([
    ['an empty name', { venueName: '' }],
    ['a name of spaces alone', { venueName: '   ' }],
    ['a name over 200 characters', { venueName: 'n'.repeat(201) }],
    ['an address over 300 characters', { venueAddress: 'a'.repeat(301) }],
    ['a city over 100 characters', { venueCity: 'c'.repeat(101) }],
    ['a city that is no text', { venueCity: 7 }],
    ['a blank note', { venueNote: ' \n ' }],
    ['a note over 300 characters', { venueNote: 'n'.repeat(301) }],
    ['another field', { venueFloor: 2 }],
  ])('refuses %s', (_, body) => {
    refused(setVenueSchema.safeParse({ ...venue, ...body }))
  })

  it('keeps the lines of its note', () => {
    expect(setVenueSchema.parse({ ...venue, venueNote: ' First.\r\nSecond. ' }).venueNote).toBe(
      'First.\nSecond.',
    )
    expect(setVenueSchema.parse({ ...venue, venueNote: 'n'.repeat(300) }).venueNote).toHaveLength(
      300,
    )
  })

  it('reaches the poles and both ends of the longitude', () => {
    for (const ends of [
      { venueLatitude: 90, venueLongitude: 180 },
      { venueLatitude: -90, venueLongitude: -180 },
    ]) {
      expect(setVenueSchema.parse({ ...venue, ...ends })).toMatchObject(ends)
    }
  })

  it.each([
    ['a latitude north of the pole', { venueLatitude: 90.0001 }, 'venueLatitude'],
    ['a longitude west of -180', { venueLongitude: -180.0001 }, 'venueLongitude'],
    ['a latitude as text', { venueLatitude: '52.4064' }, 'venueLatitude'],
    ['a longitude that is no number', { venueLongitude: Number.NaN }, 'venueLongitude'],
    ['a latitude beside a cleared longitude', { venueLongitude: null }, 'venueLongitude'],
    ['a cleared latitude beside a longitude', { venueLatitude: null }, 'venueLatitude'],
  ])('refuses %s, on its own field', (_, body, field) => {
    const result = setVenueSchema.safeParse({ ...venue, ...body })
    refused(result)
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]])
  })

  it("shows its note on the edition's page", () => {
    expect(Object.keys(publicEditionSchema.shape)).toContain('venueNote')
  })
})

const tram = {
  kind: 'tram',
  name: 'Zabłocie',
  lines: ['3', '9', '24'],
  walkMinutes: 4,
  description: 'Towards the river.',
  point: { latitude: 50.0489, longitude: 19.9561 },
}

describe('a travel option', () => {
  it('is added with its kind and name alone, the rest left empty', () => {
    expect(createTravelOptionSchema.parse({ kind: 'bike-racks', name: ' Racks ' })).toEqual({
      kind: 'bike-racks',
      name: 'Racks',
      lines: [],
      walkMinutes: null,
      description: null,
      point: null,
    })
    expect(createTravelOptionSchema.parse(tram)).toEqual(tram)
  })

  it('takes every bound', () => {
    expect(
      createTravelOptionSchema.safeParse({
        ...tram,
        name: 'n'.repeat(100),
        lines: Array.from({ length: 12 }, () => 'l'.repeat(10)),
        walkMinutes: 120,
        description: 'd'.repeat(200),
      }).success,
    ).toBe(true)
    expect(createTravelOptionSchema.parse({ ...tram, lines: [' 3 '] }).lines).toEqual(['3'])
  })

  it.each([
    ['an unknown kind', { kind: 'ferry' }],
    ['a blank name', { name: ' ' }],
    ['a name over 100 characters', { name: 'n'.repeat(101) }],
    ['13 lines', { lines: Array.from({ length: 13 }, (_, at) => String(at)) }],
    ['a blank line', { lines: [' '] }],
    ['a line over 10 characters', { lines: ['l'.repeat(11)] }],
    ['a walk of no minute', { walkMinutes: 0 }],
    ['a walk of part of a minute', { walkMinutes: 1.5 }],
    ['a walk over 120 minutes', { walkMinutes: 121 }],
    ['a description over 200 characters', { description: 'd'.repeat(201) }],
    ['a description of two lines', { description: 'One.\nTwo.' }],
    ['a point out of range', { point: { latitude: 0, longitude: 181 } }],
    ['half a point', { point: { latitude: 0 } }],
  ])('refuses %s', (_, body) => {
    refused(createTravelOptionSchema.safeParse({ ...tram, ...body }))
  })

  it('names lines on a stop or a station alone (T2)', () => {
    for (const kind of ['metro', 'tram', 'bus', 'train']) {
      expect(createTravelOptionSchema.safeParse({ ...tram, kind }).success).toBe(true)
    }
    for (const kind of ['car-park', 'bike-racks', 'route']) {
      const result = createTravelOptionSchema.safeParse({ ...tram, kind, point: null })
      refused(result)
      expect(result.error?.issues.map((issue) => issue.path)).toEqual([['lines']])
      expect(
        createTravelOptionSchema.safeParse({ ...tram, kind, lines: [], point: null }).success,
      ).toBe(true)
    }
  })

  it('stands on no point when it is a route (T3)', () => {
    const result = createTravelOptionSchema.safeParse({ ...tram, kind: 'route', lines: [] })
    refused(result)
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['point']])
  })

  it('is changed whole, or moved alone', () => {
    expect(updateTravelOptionSchema.parse(tram)).toEqual(tram)
    expect(updateTravelOptionSchema.parse({ position: 2 })).toEqual({ position: 2 })
    refused(updateTravelOptionSchema.safeParse({ name: 'Renamed' }))
    refused(updateTravelOptionSchema.safeParse({ ...tram, position: 2 }))
    refused(updateTravelOptionSchema.safeParse({ ...tram, kind: 'route', lines: [] }))
    refused(updateTravelOptionSchema.safeParse({ position: 0 }))
  })
})

const entrance = {
  kind: 'entrance',
  name: 'Main entrance',
  description: 'From the street.',
  openingHours: 'Fri 16:00 – Sun 18:00',
  point: { latitude: 50.0471, longitude: 19.9604 },
}

describe('a spot', () => {
  it('is added with its kind, name and point, the rest left empty', () => {
    expect(
      createSpotSchema.parse({ kind: 'first-aid', name: 'Medic', point: entrance.point }),
    ).toEqual({
      kind: 'first-aid',
      name: 'Medic',
      description: null,
      openingHours: null,
      point: entrance.point,
    })
    expect(createSpotSchema.parse(entrance)).toEqual(entrance)
  })

  it.each([
    ['an unknown kind', { kind: 'bar' }],
    ['a blank name', { name: ' ' }],
    ['a name over 100 characters', { name: 'n'.repeat(101) }],
    ['a description over 200 characters', { description: 'd'.repeat(201) }],
    ['opening hours over 100 characters', { openingHours: 'h'.repeat(101) }],
    ['no point', { point: null }],
    ['a point out of range', { point: { latitude: 91, longitude: 0 } }],
  ])('refuses %s', (_, body) => {
    refused(createSpotSchema.safeParse({ ...entrance, ...body }))
  })

  it('takes every bound', () => {
    expect(
      createSpotSchema.safeParse({
        ...entrance,
        name: 'n'.repeat(100),
        description: 'd'.repeat(200),
        openingHours: 'h'.repeat(100),
      }).success,
    ).toBe(true)
  })

  it('is changed whole, or moved alone', () => {
    expect(updateSpotSchema.parse(entrance)).toEqual(entrance)
    expect(updateSpotSchema.parse({ position: 3 })).toEqual({ position: 3 })
    refused(updateSpotSchema.safeParse({ name: 'Renamed' }))
  })
})

describe("an edition's map in the contract", () => {
  it('holds its routes', () => {
    expect(contract.venue).toBe(venueContract)
    expect(contract.travelOptions).toBe(travelOptionsContract)
    expect(contract.spots).toBe(spotsContract)
    expect(contract.public.gettingThere).toBeDefined()
  })

  it('refuses past its limits with codes of their own', () => {
    expect(MAX_TRAVEL_OPTIONS).toBe(30)
    expect(MAX_SPOTS).toBe(30)
    expect(errorCodes).toEqual(
      expect.arrayContaining(['travel-option.limit-reached', 'spot.limit-reached']),
    )
  })

  it('shows anyone the entries of a published edition without their places', () => {
    const shape = publicGettingThereSchema.shape
    expect(Object.keys(shape.travelOptions.element.shape).sort()).toEqual([
      'description',
      'id',
      'kind',
      'lines',
      'name',
      'point',
      'walkMinutes',
    ])
    expect(Object.keys(shape.spots.element.shape).sort()).toEqual([
      'description',
      'id',
      'kind',
      'name',
      'openingHours',
      'point',
    ])
  })
})
