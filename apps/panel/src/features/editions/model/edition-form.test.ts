import { fromZonedWallTime } from '@opos/i18n'
import { describe, expect, it } from 'vitest'
import {
  editionBody,
  editionFormSchema,
  endsAtProblem,
  formatVenuePoint,
  parseVenuePoint,
} from './edition-form'

const valid = {
  name: 'Convention A 2027',
  slug: '2027',
  startsAt: '2027-05-01T10:00',
  endsAt: '2027-05-03T18:00',
  venueName: '',
  venueAddress: '',
  venueCity: '',
  venuePoint: '',
}
const warsaw = (value: string) => fromZonedWallTime(value, 'Europe/Warsaw')?.toISOString() ?? null

describe('editionFormSchema', () => {
  it('accepts an edition that ends after it starts', () => {
    expect(editionFormSchema.safeParse(valid).success).toBe(true)
  })

  it('refuses an end before the start, on the end field', () => {
    const result = editionFormSchema.safeParse({ ...valid, endsAt: '2027-04-30T10:00' })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['endsAt'])
  })

  it.each(['', 'Edition 2027', 'a'.repeat(41)])('refuses the slug %j', (slug) => {
    expect(editionFormSchema.safeParse({ ...valid, slug }).success).toBe(false)
  })

  it('refuses an empty name', () => {
    expect(editionFormSchema.safeParse({ ...valid, name: '   ' }).success).toBe(false)
  })

  it('takes a venue, each part on its own', () => {
    expect(editionFormSchema.safeParse({ ...valid, venueCity: 'Poznań' }).success).toBe(true)
    expect(
      editionFormSchema.safeParse({
        ...valid,
        venueName: 'Congress Hall',
        venueAddress: '1 Main St',
        venueCity: 'Poznań',
      }).success,
    ).toBe(true)
  })

  it.each([
    ['venueName', 201],
    ['venueAddress', 301],
    ['venueCity', 101],
  ])('refuses a %s of %i characters, on its own field', (field, length) => {
    const result = editionFormSchema.safeParse({ ...valid, [field]: 'x'.repeat(length) })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual([field])
  })

  it('takes the point of the venue as a map copies it', () => {
    expect(editionFormSchema.safeParse({ ...valid, venuePoint: '52.4064, 16.9252' }).success).toBe(
      true,
    )
  })

  it.each(['Poznań', '52.4064', '91, 16.9252'])(
    'refuses the venue point %j, on its own field',
    (venuePoint) => {
      const result = editionFormSchema.safeParse({ ...valid, venuePoint })

      expect(result.success).toBe(false)
      expect(result.error?.issues.map((issue) => issue.path)).toEqual([['venuePoint']])
    },
  )
})

describe('parseVenuePoint', () => {
  it.each([
    ['52.4064, 16.9252', 52.4064, 16.9252],
    ['52.4064,16.9252', 52.4064, 16.9252],
    ['52.4064 16.9252', 52.4064, 16.9252],
    ['  52.4064 ,\t16.9252 ', 52.4064, 16.9252],
    ['-33.8688, 151.2093', -33.8688, 151.2093],
    ['40.7128, -74.006', 40.7128, -74.006],
    ['+52, 16', 52, 16],
    ['0, 0', 0, 0],
    ['90, -180', 90, -180],
    ['-90, 180', -90, 180],
  ])('reads %j, the latitude and then the longitude', (text, latitude, longitude) => {
    expect(parseVenuePoint(text)).toEqual({ latitude, longitude })
  })

  // A decimal comma is told from the comma between the two numbers by the space after the first.
  it.each([
    ['52,4064 16,9252', 52.4064, 16.9252],
    ['52,4064, 16,9252', 52.4064, 16.9252],
    ['-33,8688  151,2093', -33.8688, 151.2093],
  ])('reads %j, written with decimal commas', (text, latitude, longitude) => {
    expect(parseVenuePoint(text)).toEqual({ latitude, longitude })
  })

  it('keeps seven decimal places, about a centimetre', () => {
    expect(parseVenuePoint('52.40640123456789, 16.92520987654321')).toEqual({
      latitude: 52.4064012,
      longitude: 16.9252099,
    })
    expect(parseVenuePoint('-0.00000001, 0.00000001')).toEqual({ latitude: 0, longitude: 0 })
  })

  it.each(['', '   '])('reads the empty field %j as no point', (text) => {
    expect(parseVenuePoint(text)).toBeNull()
  })

  it.each([
    'Poznań',
    '52.4064',
    '52.4064,',
    ', 16.9252',
    '52.4064, 16.9252, 80',
    '52.4064; 16.9252',
    '52.4064N, 16.9252E',
    '52°24′23″N 16°55′31″E',
    '1e1, 2',
    '.5, .5',
    '52., 16.',
    '0x10, 16',
  ])('does not read %j', (text) => {
    expect(parseVenuePoint(text)).toBeUndefined()
  })

  // Where the decimal commas and the comma between the numbers cannot be told apart.
  it.each(['52,4064,16,9252', '52,4064', '52.4064, 16,9252', '52,4064 16', '52,4064;16,9252'])(
    'does not guess at %j',
    (text) => {
      expect(parseVenuePoint(text)).toBeUndefined()
    },
  )

  it.each(['90.0000001, 0', '-90.1, 0', '0, 180.0000001', '0, -181', '152.4064, 16.9252'])(
    'does not read %j, which lies off the map',
    (text) => {
      expect(parseVenuePoint(text)).toBeUndefined()
    },
  )
})

describe('formatVenuePoint', () => {
  it('writes a point as the field takes it', () => {
    expect(formatVenuePoint({ venueLatitude: 52.4064, venueLongitude: 16.9252 })).toBe(
      '52.4064, 16.9252',
    )
    expect(formatVenuePoint({ venueLatitude: -90, venueLongitude: 180 })).toBe('-90, 180')
    expect(formatVenuePoint({ venueLatitude: 0, venueLongitude: 100 })).toBe('0, 100')
  })

  it('writes a number of degrees in full, however small or long', () => {
    expect(formatVenuePoint({ venueLatitude: 0.0000001, venueLongitude: -0.0000001 })).toBe(
      '0.0000001, -0.0000001',
    )
    expect(formatVenuePoint({ venueLatitude: 52.40640123456789, venueLongitude: -1e-9 })).toBe(
      '52.4064012, 0',
    )
  })

  it('writes no point as an empty field', () => {
    expect(formatVenuePoint({ venueLatitude: null, venueLongitude: null })).toBe('')
  })

  it.each([
    [52.4064, 16.9252],
    [-33.8688, 151.2093],
    [50.0755, 14.4378],
    [0.0000001, -179.9999999],
    [90, -180],
  ])('writes %d, %d so that the field reads the same point back', (latitude, longitude) => {
    const text = formatVenuePoint({ venueLatitude: latitude, venueLongitude: longitude })

    expect(parseVenuePoint(text)).toEqual({ latitude, longitude })
  })
})

describe('endsAtProblem', () => {
  const endsAtIssue = (endsAt: string) =>
    editionFormSchema
      .safeParse({ ...valid, endsAt })
      .error?.issues.find((issue) => issue.path[0] === 'endsAt')?.code

  it('reports an empty end as missing, not as out of order', () => {
    expect(endsAtProblem(endsAtIssue(''))).toBe('missing')
  })

  it('reports an end before the start as out of order', () => {
    expect(endsAtProblem(endsAtIssue('2027-04-30T10:00'))).toBe('order')
  })

  it('reports an end that names no instant as missing', () => {
    // Set by the form when the zone has no such time.
    expect(endsAtProblem('zone')).toBe('missing')
  })

  it('reports nothing without an error', () => {
    expect(endsAtProblem(undefined)).toBeNull()
  })
})

describe('editionBody', () => {
  it("sends the dates as instants of the tenant's zone", () => {
    expect(editionBody(valid, warsaw)).toEqual({
      name: 'Convention A 2027',
      slug: '2027',
      startsAt: '2027-05-01T08:00:00.000Z',
      endsAt: '2027-05-03T16:00:00.000Z',
      venueName: null,
      venueAddress: null,
      venueCity: null,
      venueLatitude: null,
      venueLongitude: null,
    })
  })

  it('sends the point of the venue as its latitude and its longitude', () => {
    expect(editionBody({ ...valid, venuePoint: ' 52.4064, 16.9252 ' }, warsaw)).toMatchObject({
      venueLatitude: 52.4064,
      venueLongitude: 16.9252,
    })
  })

  it('sends the venue trimmed, and a part left empty or of spaces alone as none', () => {
    expect(
      editionBody(
        { ...valid, venueName: '  Congress Hall ', venueAddress: '   ', venueCity: 'Poznań' },
        warsaw,
      ),
    ).toMatchObject({ venueName: 'Congress Hall', venueAddress: null, venueCity: 'Poznań' })
  })

  it('gives up on a date that names no instant', () => {
    expect(editionBody({ ...valid, startsAt: 'soon' }, warsaw)).toBeNull()
  })
})
