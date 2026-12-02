import { describe, expect, it } from 'vitest'
import {
  formatPoint,
  pickedPoint,
  spotBody,
  spotFields,
  travelOptionBody,
  travelOptionFields,
  venueBody,
  venueFields,
} from './map-forms'

// What the forms of an edition's map hold and send (docs/specs/0021-edition-map.md). The API
// checks every field again.

const point = { latitude: 50.0471, longitude: 19.9604 }

describe('a point', () => {
  it('is picked where the map was pressed, to about a decimetre', () => {
    expect(pickedPoint({ lat: 50.047112345, lng: 19.960487654 })).toEqual({
      latitude: 50.047112,
      longitude: 19.960488,
    })
    expect(pickedPoint({ lat: -0.0000001, lng: 0.0000001 })).toEqual({ latitude: 0, longitude: 0 })
  })

  it('is written as its latitude and its longitude', () => {
    expect(formatPoint(point)).toBe('50.0471, 19.9604')
    expect(formatPoint({ latitude: -33.8688, longitude: 151.2 })).toBe('-33.8688, 151.2')
  })
})

describe('the venue form', () => {
  const edition = {
    venueName: 'Hall',
    venueAddress: null,
    venueCity: 'Kraków',
    venueLatitude: 50.0471,
    venueLongitude: 19.9604,
    venueNote: null,
  }

  it('starts from the venue as it is', () => {
    expect(venueFields(edition)).toEqual({
      name: 'Hall',
      address: '',
      city: 'Kraków',
      note: '',
      point,
    })
    expect(venueFields({ ...edition, venueLatitude: null, venueLongitude: null }).point).toBeNull()
  })

  it('sends the venue whole, trimmed, a part left empty as none', () => {
    expect(
      venueBody({ name: ' Hall ', address: '  ', city: 'Kraków', note: ' By tram.\r\n', point }),
    ).toEqual({
      body: {
        venueName: 'Hall',
        venueAddress: null,
        venueCity: 'Kraków',
        venueLatitude: 50.0471,
        venueLongitude: 19.9604,
        venueNote: 'By tram.',
      },
    })
    expect(venueBody({ name: '', address: '', city: '', note: '', point: null })).toEqual({
      body: {
        venueName: null,
        venueAddress: null,
        venueCity: null,
        venueLatitude: null,
        venueLongitude: null,
        venueNote: null,
      },
    })
  })

  it('says which part is too long', () => {
    expect(
      venueBody({
        name: 'n'.repeat(201),
        address: 'a'.repeat(301),
        city: 'c'.repeat(101),
        note: 'n'.repeat(301),
        point: null,
      }),
    ).toEqual({ problems: ['name', 'address', 'city', 'note'] })
  })
})

describe('the travel option form', () => {
  it('starts empty as a tram, or from the travel option as it is', () => {
    expect(travelOptionFields()).toEqual({
      kind: 'tram',
      name: '',
      lines: '',
      walkMinutes: '',
      description: '',
      point: null,
    })
    expect(
      travelOptionFields({
        kind: 'bus',
        name: 'Fabryczna',
        lines: ['158', '184'],
        walkMinutes: 3,
        description: null,
        point,
      }),
    ).toEqual({
      kind: 'bus',
      name: 'Fabryczna',
      lines: '158, 184',
      walkMinutes: '3',
      description: '',
      point,
    })
  })

  it('sends the lines parted by commas or spaces, and the walk in whole minutes', () => {
    expect(
      travelOptionBody({
        kind: 'tram',
        name: ' Zabłocie ',
        lines: ' 3, 9  24,',
        walkMinutes: ' 4 ',
        description: '',
        point,
      }),
    ).toEqual({
      body: {
        kind: 'tram',
        name: 'Zabłocie',
        lines: ['3', '9', '24'],
        walkMinutes: 4,
        description: null,
        point,
      },
    })
  })

  it('drops the lines off a stop or a station and the point off a route (T2, T3)', () => {
    const read = travelOptionBody({
      kind: 'route',
      name: 'From the station',
      lines: '3',
      walkMinutes: '',
      description: 'Over the bridge.',
      point,
    })
    expect(read).toEqual({
      body: {
        kind: 'route',
        name: 'From the station',
        lines: [],
        walkMinutes: null,
        description: 'Over the bridge.',
        point: null,
      },
    })
  })

  it.each([
    ['name', { name: ' ' }],
    ['name', { name: 'n'.repeat(101) }],
    ['lines', { lines: Array.from({ length: 13 }, (_, at) => at).join(' ') }],
    ['lines', { lines: 'l'.repeat(11) }],
    ['walkMinutes', { walkMinutes: '0' }],
    ['walkMinutes', { walkMinutes: '121' }],
    ['walkMinutes', { walkMinutes: '2.5' }],
    ['walkMinutes', { walkMinutes: 'soon' }],
    ['description', { description: 'd'.repeat(201) }],
  ])('says the %s is wrong: %j', (field, changes) => {
    const read = travelOptionBody({ ...travelOptionFields(), name: 'Stop', ...changes })
    expect(read).toEqual({ problems: [field] })
  })
})

describe('the spot form', () => {
  it('starts empty as an entrance, or from the spot as it is', () => {
    expect(spotFields()).toEqual({
      kind: 'entrance',
      name: '',
      description: '',
      openingHours: '',
      point: null,
    })
    expect(
      spotFields({
        kind: 'ticket-desk',
        name: 'Desk',
        description: 'In the hall.',
        openingHours: null,
        point,
      }),
    ).toEqual({
      kind: 'ticket-desk',
      name: 'Desk',
      description: 'In the hall.',
      openingHours: '',
      point,
    })
  })

  it('sends the spot trimmed, an empty part as none', () => {
    expect(
      spotBody({ kind: 'food', name: ' Café ', description: '', openingHours: ' 9–18 ', point }),
    ).toEqual({
      body: { kind: 'food', name: 'Café', description: null, openingHours: '9–18', point },
    })
  })

  it('asks for a point (S1) and parts within their bounds', () => {
    expect(spotBody({ ...spotFields(), name: 'Gate' })).toEqual({ problems: ['point'] })
    expect(
      spotBody({
        ...spotFields(),
        name: 'n'.repeat(101),
        description: 'd'.repeat(201),
        openingHours: 'h'.repeat(101),
        point,
      }),
    ).toEqual({ problems: ['name', 'description', 'openingHours'] })
  })
})
