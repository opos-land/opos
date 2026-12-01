import { type NestExpressApplication } from '@nestjs/platform-express'
import {
  type Edition,
  MAX_SPOTS,
  MAX_TRAVEL_OPTIONS,
  type PublicGettingThere,
  type Spot,
  type TravelOption,
} from '@opos/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import {
  addEdition,
  addSpots,
  addTravelOptions,
  closeTenantDb,
  deleteCreatedTenants,
  setPublished,
  suspend,
  tenantWithHead,
} from './tenants'

// An edition's map (docs/specs/0021-edition-map.md): the venue, the travel options and the spots
// an org sets behind the permission of the edition's page, shown to everyone on a published
// edition's page. Which permission each route needs is checked in route-requirements.test.ts;
// these cover what the routes do.

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

let app: NestExpressApplication

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const anyone = () => request(app.getHttpServer())

/** A tenant of its own with one edition. */
async function convention() {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id)
  const as = (method: Method, path: string, body?: object, at = edition) => {
    const agent = anyone()
    const req = agent[method](`/editions/${at}${path}`)
      .use(session(t.head.token))
      .set('X-Tenant-Slug', t.slug)
    return body ? req.send(body) : req
  }
  const options = async () =>
    (await as('get', '/travel-options').expect(200)).body as TravelOption[]
  const spots = async () => (await as('get', '/spots').expect(200)).body as Spot[]
  const addOption = async (name: string, body: object = {}) =>
    (await as('post', '/travel-options', { kind: 'tram', name, ...body }).expect(201))
      .body as TravelOption
  const addSpot = async (name: string, body: object = {}) =>
    (await as('post', '/spots', { kind: 'entrance', name, point, ...body }).expect(201))
      .body as Spot
  return { t, edition, as, options, spots, addOption, addSpot }
}

const point = { latitude: 50.0471, longitude: 19.9604 }

const venue = {
  venueName: 'Congress Hall',
  venueAddress: '1 Main St',
  venueCity: 'Poznań',
  venueLatitude: 52.4064,
  venueLongitude: 16.9252,
  venueNote: 'By tram.',
}

const names = (entries: { name: string }[]) => entries.map((entry) => entry.name)

describe("an edition's venue", () => {
  it('is set whole, trimmed, and cleared with nulls', async () => {
    const c = await convention()

    const set = (
      await c.as('put', '/venue', { ...venue, venueName: '  Congress Hall ' }).expect(200)
    ).body as Edition
    expect(set).toMatchObject(venue)
    expect((await c.as('get', '').expect(200)).body).toMatchObject(venue)

    const none = Object.fromEntries(Object.keys(venue).map((key) => [key, null]))
    expect((await c.as('put', '/venue', none).expect(200)).body).toMatchObject(none)
  })

  it.each([
    ['an empty name', { venueName: '' }, 'venueName'],
    ['a city over 100 characters', { venueCity: 'c'.repeat(101) }, 'venueCity'],
    ['a note over 300 characters', { venueNote: 'n'.repeat(301) }, 'venueNote'],
    ['a latitude north of the pole', { venueLatitude: 90.1 }, 'venueLatitude'],
    ['a latitude beside a cleared longitude', { venueLongitude: null }, 'venueLongitude'],
  ])('refuses a venue with %s', async (_, body, field) => {
    const c = await convention()

    const res = await c.as('put', '/venue', { ...venue, ...body }).expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field } })
  })

  it("is set on the edition's map page alone, no longer with the edition (V2)", async () => {
    const c = await convention()

    for (const body of [{ venueCity: 'Poznań' }, { venueLatitude: 52.4, venueLongitude: 16.9 }]) {
      await c.as('patch', '', body).expect(400)
    }
    const created = await anyone()
      .post('/editions')
      .use(session(c.t.head.token))
      .set('X-Tenant-Slug', c.t.slug)
      .send({
        slug: 'placed',
        name: 'Placed',
        startsAt: '2030-06-01T09:00:00Z',
        endsAt: '2030-06-03T18:00:00Z',
        venueCity: 'Poznań',
      })
    expect(created.status).toBe(400)
  })

  it("is none of another tenant's edition", async () => {
    const [a, b] = await Promise.all([convention(), convention()])

    await a.as('put', '/venue', venue, b.edition).expect(404)
  })
})

describe("an edition's travel options", () => {
  it('are added last, with their fields as they were given', async () => {
    const c = await convention()
    expect(await c.options()).toEqual([])

    const tram = await c.addOption(' Zabłocie ', {
      lines: ['3', ' 9 '],
      walkMinutes: 4,
      description: 'Towards the river.',
      point,
    })
    const route = await c.addOption('From the station', { kind: 'route', walkMinutes: 15 })

    expect(tram).toEqual({
      id: tram.id,
      kind: 'tram',
      name: 'Zabłocie',
      lines: ['3', '9'],
      walkMinutes: 4,
      description: 'Towards the river.',
      point,
      position: 1,
    })
    expect(route).toMatchObject({ kind: 'route', lines: [], point: null, position: 2 })
  })

  it('are changed whole, moved and deleted, the rest closing ranks', async () => {
    const c = await convention()
    const [a, b, d] = [await c.addOption('A'), await c.addOption('B'), await c.addOption('D')]

    const changed = (
      await c
        .as('patch', `/travel-options/${b.id}`, {
          kind: 'car-park',
          name: 'C',
          walkMinutes: 1,
          point,
        })
        .expect(200)
    ).body as TravelOption
    expect(changed).toMatchObject({ kind: 'car-park', name: 'C', lines: [], point, position: 2 })

    await c.as('patch', `/travel-options/${d.id}`, { position: 1 }).expect(200)
    expect(names(await c.options())).toEqual(['D', 'A', 'C'])
    await c.as('patch', `/travel-options/${d.id}`, { position: 99 }).expect(200)
    expect(names(await c.options())).toEqual(['A', 'C', 'D'])

    await c.as('delete', `/travel-options/${a.id}`).expect(204)
    expect((await c.options()).map((o) => [o.name, o.position])).toEqual([
      ['C', 1],
      ['D', 2],
    ])
  })

  it('refuse lines off a stop or a station, a point on a route and fields out of bounds', async () => {
    const c = await convention()
    for (const body of [
      { kind: 'car-park', name: 'Lot', lines: ['1'] },
      { kind: 'route', name: 'Walk', point },
      { kind: 'tram', name: ' ' },
      { kind: 'tram', name: 'n'.repeat(101) },
      { kind: 'tram', name: 'Stop', lines: Array.from({ length: 13 }, (_, at) => String(at)) },
      { kind: 'tram', name: 'Stop', walkMinutes: 121 },
      { kind: 'ferry', name: 'Boat' },
    ]) {
      await c.as('post', '/travel-options', body).expect(400)
    }
    const tram = await c.addOption('Stop')
    await c
      .as('patch', `/travel-options/${tram.id}`, { kind: 'route', name: 'Stop', point })
      .expect(400)
    expect(await c.options()).toEqual([tram])
  })

  it('stop at the limit of an edition', async () => {
    const c = await convention()
    await addTravelOptions(c.t.id, c.edition, MAX_TRAVEL_OPTIONS)

    const res = await c.as('post', '/travel-options', { kind: 'bus', name: 'One more' }).expect(409)

    expect(res.body).toMatchObject({
      code: 'travel-option.limit-reached',
      params: { limit: MAX_TRAVEL_OPTIONS },
    })
    expect(await c.options()).toHaveLength(MAX_TRAVEL_OPTIONS)
  })

  it('are found in the edition the path names alone, and none of another tenant', async () => {
    const [c, b] = await Promise.all([convention(), convention()])
    const other = await addEdition(c.t.id)
    const mine = await c.addOption('Mine')
    const theirs = await b.addOption('Theirs')

    for (const [id, at] of [
      [mine.id, other],
      ['no-uuid', c.edition],
      [crypto.randomUUID(), c.edition],
      [theirs.id, c.edition],
    ] as const) {
      await c.as('patch', `/travel-options/${id}`, { position: 1 }, at).expect(404)
      await c.as('delete', `/travel-options/${id}`, undefined, at).expect(404)
    }
    expect(await c.options()).toEqual([mine])
    expect(await b.options()).toEqual([theirs])
  })
})

describe("an edition's spots", () => {
  it('are added last, changed whole, moved and deleted', async () => {
    const c = await convention()
    expect(await c.spots()).toEqual([])

    const gate = await c.addSpot('Gate', {
      description: 'From the street.',
      openingHours: 'Fri 16:00 – Sun 18:00',
    })
    const desk = await c.addSpot('Desk', { kind: 'ticket-desk' })
    expect(gate).toEqual({
      id: gate.id,
      kind: 'entrance',
      name: 'Gate',
      description: 'From the street.',
      openingHours: 'Fri 16:00 – Sun 18:00',
      point,
      position: 1,
    })

    const changed = (
      await c
        .as('patch', `/spots/${gate.id}`, {
          kind: 'sleeping-room',
          name: 'School',
          point: { latitude: 50, longitude: 19 },
        })
        .expect(200)
    ).body as Spot
    expect(changed).toMatchObject({ kind: 'sleeping-room', description: null, openingHours: null })

    await c.as('patch', `/spots/${desk.id}`, { position: 1 }).expect(200)
    expect(names(await c.spots())).toEqual(['Desk', 'School'])
    await c.as('delete', `/spots/${desk.id}`).expect(204)
    expect((await c.spots()).map((s) => [s.name, s.position])).toEqual([['School', 1]])
  })

  it('refuse a spot with no point or out of bounds', async () => {
    const c = await convention()
    for (const body of [
      { kind: 'entrance', name: 'Gate' },
      { kind: 'entrance', name: 'Gate', point: { latitude: 91, longitude: 0 } },
      { kind: 'entrance', name: 'Gate', point, openingHours: 'h'.repeat(101) },
      { kind: 'bar', name: 'Bar', point },
    ]) {
      await c.as('post', '/spots', body).expect(400)
    }
    expect(await c.spots()).toEqual([])
  })

  it('stop at the limit of an edition', async () => {
    const c = await convention()
    await addSpots(c.t.id, c.edition, MAX_SPOTS)

    const res = await c.as('post', '/spots', { kind: 'other', name: 'One more', point }).expect(409)

    expect(res.body).toMatchObject({ code: 'spot.limit-reached', params: { limit: MAX_SPOTS } })
  })

  it('are found in the edition the path names alone, and none of another tenant', async () => {
    const [c, b] = await Promise.all([convention(), convention()])
    const other = await addEdition(c.t.id)
    const mine = await c.addSpot('Mine')
    const theirs = await b.addSpot('Theirs')

    for (const [id, at] of [
      [mine.id, other],
      ['no-uuid', c.edition],
      [crypto.randomUUID(), c.edition],
      [theirs.id, c.edition],
    ] as const) {
      await c.as('patch', `/spots/${id}`, { position: 1 }, at).expect(404)
      await c.as('delete', `/spots/${id}`, undefined, at).expect(404)
    }
    expect(await c.spots()).toEqual([mine])
    expect(await b.spots()).toEqual([theirs])
  })
})

describe("an edition's way there as everyone reads it", () => {
  const publicly = (slug: string, editionSlug: string, path = '/getting-there') =>
    anyone().get(`/public/tenants/${slug}/editions/${editionSlug}${path}`)

  it('lists the travel options and spots of a published edition, without their places', async () => {
    const c = await convention()
    const route = await c.addOption('From the station', { kind: 'route' })
    const tram = await c.addOption('Zabłocie', { lines: ['3'], point })
    await c.as('patch', `/travel-options/${tram.id}`, { position: 1 }).expect(200)
    const gate = await c.addSpot('Gate', { openingHours: 'All day' })
    await c.as('put', '/venue', venue).expect(200)
    const { slug } = (await c.as('get', '').expect(200)).body as { slug: string }
    await publicly(c.t.slug, slug).expect(404)
    await setPublished(c.edition, true)

    const shown = (await publicly(c.t.slug, slug).expect(200)).body as PublicGettingThere

    expect(shown).toEqual({
      travelOptions: [
        {
          id: tram.id,
          kind: 'tram',
          name: 'Zabłocie',
          lines: ['3'],
          walkMinutes: null,
          description: null,
          point,
        },
        {
          id: route.id,
          kind: 'route',
          name: 'From the station',
          lines: [],
          walkMinutes: null,
          description: null,
          point: null,
        },
      ],
      spots: [
        {
          id: gate.id,
          kind: 'entrance',
          name: 'Gate',
          description: null,
          openingHours: 'All day',
          point,
        },
      ],
    })
    expect((await publicly(c.t.slug, slug, '').expect(200)).body).toMatchObject({
      venueNote: 'By tram.',
    })

    // Another convention's address answers nothing of this edition.
    const other = await convention()
    await publicly(other.t.slug, slug).expect(404)

    await suspend(c.t.id)
    await publicly(c.t.slug, slug).expect(404)
  })

  it('answers empty lists for an edition that has none', async () => {
    const c = await convention()
    const { slug } = (await c.as('get', '').expect(200)).body as { slug: string }
    await setPublished(c.edition, true)

    expect((await publicly(c.t.slug, slug).expect(200)).body).toEqual({
      travelOptions: [],
      spots: [],
    })
  })
})
