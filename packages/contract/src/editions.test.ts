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
  it('is part of an edition as the panel reads it', () => {
    expect(Object.keys(editionSchema.shape)).toEqual(
      expect.arrayContaining(['venueName', 'venueAddress', 'venueCity']),
    )
  })

  it('is optional when an edition is created, each part on its own', () => {
    expect(createEditionSchema.parse(valid)).toEqual(valid)
    expect(createEditionSchema.parse({ ...valid, venueCity: 'Poznań' })).toEqual({
      ...valid,
      venueCity: 'Poznań',
    })
  })

  it('is trimmed, and a part is cleared with null', () => {
    expect(
      updateEditionSchema.parse({ venueName: '  Congress Hall ', venueAddress: null }),
    ).toEqual({ venueName: 'Congress Hall', venueAddress: null })
  })

  it.each([
    ['an empty name', { venueName: '' }],
    ['a name of spaces alone', { venueName: '   ' }],
    ['a name over 200 characters', { venueName: 'n'.repeat(201) }],
    ['an address over 300 characters', { venueAddress: 'a'.repeat(301) }],
    ['a city over 100 characters', { venueCity: 'c'.repeat(101) }],
    ['a city that is no text', { venueCity: 7 }],
  ])('refuses %s', (_, body) => {
    refused(createEditionSchema.safeParse({ ...valid, ...body }))
    refused(updateEditionSchema.safeParse(body))
  })
})

describe("the point of an edition's venue", () => {
  const point = { venueLatitude: 52.4064, venueLongitude: 16.9252 }
  const none = { venueLatitude: null, venueLongitude: null }

  it('is part of an edition as the panel reads it, a number each or null', () => {
    const edition = {
      id: '3f2a8f0e-5b0c-4a53-9d5e-0d2f6f1f7a11',
      ...valid,
      isActive: false,
      isPublished: false,
      venueName: null,
      venueAddress: null,
      venueCity: null,
    }

    expect(editionSchema.parse({ ...edition, ...point })).toMatchObject(point)
    expect(editionSchema.parse({ ...edition, ...none })).toMatchObject(none)
    refused(editionSchema.safeParse(edition))
  })

  it('is optional when an edition is created or changed', () => {
    expect(createEditionSchema.parse({ ...valid, ...point })).toEqual({ ...valid, ...point })
    expect(updateEditionSchema.parse(point)).toEqual(point)
    expect(updateEditionSchema.parse({ name: 'Renamed' })).toEqual({ name: 'Renamed' })
  })

  it('is cleared with two nulls', () => {
    expect(createEditionSchema.parse({ ...valid, ...none })).toEqual({ ...valid, ...none })
    expect(updateEditionSchema.parse(none)).toEqual(none)
  })

  it('reaches the poles and both ends of the longitude', () => {
    for (const ends of [
      { venueLatitude: 90, venueLongitude: 180 },
      { venueLatitude: -90, venueLongitude: -180 },
      { venueLatitude: 0, venueLongitude: 0 },
    ]) {
      expect(updateEditionSchema.parse(ends)).toEqual(ends)
    }
  })

  it.each([
    [
      'a latitude north of the pole',
      { venueLatitude: 90.0001, venueLongitude: 0 },
      'venueLatitude',
    ],
    [
      'a latitude south of the pole',
      { venueLatitude: -90.0001, venueLongitude: 0 },
      'venueLatitude',
    ],
    ['a longitude east of 180', { venueLatitude: 0, venueLongitude: 180.0001 }, 'venueLongitude'],
    ['a longitude west of -180', { venueLatitude: 0, venueLongitude: -180.0001 }, 'venueLongitude'],
    ['a latitude as text', { venueLatitude: '52.4064', venueLongitude: 16.9252 }, 'venueLatitude'],
    [
      'a longitude that is no number',
      { venueLatitude: 0, venueLongitude: Number.NaN },
      'venueLongitude',
    ],
    ['a longitude without end', { venueLatitude: 0, venueLongitude: Infinity }, 'venueLongitude'],
    ['a latitude and no longitude', { venueLatitude: 52.4064 }, 'venueLongitude'],
    ['a longitude and no latitude', { venueLongitude: 16.9252 }, 'venueLatitude'],
    [
      'a latitude beside a cleared longitude',
      { venueLatitude: 52.4064, venueLongitude: null },
      'venueLongitude',
    ],
    [
      'a cleared latitude beside a longitude',
      { venueLatitude: null, venueLongitude: 16.9252 },
      'venueLatitude',
    ],
    ['a cleared latitude alone', { venueLatitude: null }, 'venueLongitude'],
    ['a cleared longitude alone', { venueLongitude: null }, 'venueLatitude'],
  ])('refuses %s, on its own field', (_, body, field) => {
    for (const result of [
      createEditionSchema.safeParse({ ...valid, ...body }),
      updateEditionSchema.safeParse(body),
    ]) {
      refused(result)
      expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]])
    }
  })
})
