import { describe, expect, it } from 'vitest'
import { createEditionSchema, editionSchema, updateEditionSchema } from './editions'

const valid = {
  slug: '2027',
  name: 'Convention A 2027',
  startsAt: '2027-06-01T09:00:00Z',
  endsAt: '2027-06-03T18:00:00Z',
}

const refused = (result: { success: boolean }) => expect(result.success).toBe(false)

describe('the venue of an edition', () => {
  const venue = {
    venueName: null,
    venueAddress: null,
    venueCity: null,
    venueLatitude: 52.4064,
    venueLongitude: 16.9252,
    venueNote: null,
  }

  it('is part of an edition as the panel reads it, its note too', () => {
    const edition = {
      id: '3f2a8f0e-5b0c-4a53-9d5e-0d2f6f1f7a11',
      ...valid,
      isActive: false,
      isPublished: false,
    }

    expect(editionSchema.parse({ ...edition, ...venue })).toMatchObject(venue)
    refused(editionSchema.safeParse(edition))
  })

  // It is set on the edition's map page alone (docs/specs/0021-edition-map.md, V2).
  it.each([
    ['a name', { venueName: 'Congress Hall' }],
    ['a city', { venueCity: 'Poznań' }],
    ['a point', { venueLatitude: 52.4064, venueLongitude: 16.9252 }],
    ['a note', { venueNote: 'By tram.' }],
  ])('is no part of a new or a changed edition: refuses %s', (_, body) => {
    refused(createEditionSchema.safeParse({ ...valid, ...body }))
    refused(updateEditionSchema.safeParse(body))
  })

  it('leaves a new and a changed edition as they were', () => {
    expect(createEditionSchema.parse(valid)).toEqual(valid)
    expect(updateEditionSchema.parse({ name: 'Renamed' })).toEqual({ name: 'Renamed' })
  })
})
