import { describe, expect, it } from 'vitest'
import { createEdition, createTenant, inTenant, migrator } from './db'

// An edition's map (docs/specs/0021-edition-map.md): the venue's note, the travel options and the
// spots, each row its tenant's and its edition's.

interface Place {
  tenant: string
  edition: string
}

async function place(): Promise<Place> {
  const tenant = await createTenant()
  return { tenant: tenant.id, edition: await createEdition(tenant.id) }
}

const travelOption = async (at: Place, values: Record<string, unknown> = {}) => {
  const row = {
    tenant_id: at.tenant,
    edition_id: at.edition,
    kind: 'tram',
    name: 'Zabłocie',
    lines: ['3', '9', '24'],
    position: 1,
    ...values,
  }
  const [inserted] = await migrator<{ id: string }[]>`
    insert into edition_travel_options ${migrator(row)} returning id
  `
  return inserted!.id
}

const spot = async (at: Place, values: Record<string, unknown> = {}) => {
  const row = {
    tenant_id: at.tenant,
    edition_id: at.edition,
    kind: 'entrance',
    name: 'Wejście główne',
    latitude: 50.0471,
    longitude: 19.9604,
    position: 1,
    ...values,
  }
  const [inserted] = await migrator<{ id: string }[]>`
    insert into edition_spots ${migrator(row)} returning id
  `
  return inserted!.id
}

describe("the note of an edition's venue", () => {
  const setNote = (edition: string, note: string | null) =>
    migrator`update editions set venue_note = ${note} where id = ${edition}`

  it('takes a note of 300 characters and none', async () => {
    const at = await place()

    await setNote(at.edition, 'n'.repeat(300))
    await setNote(at.edition, null)
  })

  it.each([
    ['a blank note', ' \n '],
    ['a note over 300 characters', 'n'.repeat(301)],
  ])('refuses %s', async (_, note) => {
    const at = await place()

    await expect(setNote(at.edition, note)).rejects.toThrow(/editions_venue_note/)
  })

  it('is set by the application role', async () => {
    const at = await place()

    await inTenant(
      at.tenant,
      (sql) => sql`update editions set venue_note = 'Tramwajem.' where id = ${at.edition}`,
    )
  })
})

describe('edition_travel_options', () => {
  it('belongs to an edition of its own tenant', async () => {
    const [a, b] = await Promise.all([place(), place()])

    await expect(travelOption({ tenant: a.tenant, edition: b.edition })).rejects.toThrow(
      /edition_travel_options_edition_fk/,
    )
  })

  it.each([
    ['an unknown kind', { kind: 'ferry' }, /invalid input value for enum/],
    ['a blank name', { name: ' ' }, /edition_travel_options_name/],
    ['a name over 100 characters', { name: 'n'.repeat(101) }, /edition_travel_options_name/],
    ['13 lines', { lines: Array.from({ length: 13 }, (_, at) => String(at)) }, /_lines/],
    ['a blank line', { lines: [' '] }, /edition_travel_options_lines/],
    ['a line over 10 characters', { lines: ['l'.repeat(11)] }, /edition_travel_options_lines/],
    ['lines on a car park', { kind: 'car-park' }, /edition_travel_options_lines/],
    ['a walk of no minute', { walk_minutes: 0 }, /edition_travel_options_walk_minutes/],
    ['a walk over 120 minutes', { walk_minutes: 121 }, /edition_travel_options_walk_minutes/],
    ['a blank description', { description: ' ' }, /edition_travel_options_description/],
    [
      'a description over 200 characters',
      { description: 'd'.repeat(201) },
      /edition_travel_options_description/,
    ],
    ['half a point', { latitude: 50 }, /edition_travel_options_point_whole/],
    [
      'a point out of range',
      { latitude: 91, longitude: 19 },
      /edition_travel_options_point_in_range/,
    ],
    [
      'a point on a route',
      { kind: 'route', lines: [], latitude: 50, longitude: 19 },
      /edition_travel_options_route_point/,
    ],
    ['a place below the first', { position: 0 }, /edition_travel_options_position/],
  ])('refuses %s', async (_, values, constraint) => {
    await expect(travelOption(await place(), values)).rejects.toThrow(constraint)
  })

  it('takes every bound and a route with no point', async () => {
    const at = await place()

    await travelOption(at, {
      name: 'n'.repeat(100),
      lines: Array.from({ length: 12 }, () => 'l'.repeat(10)),
      walk_minutes: 120,
      description: 'd'.repeat(200),
      latitude: -90,
      longitude: 180,
    })
    await travelOption(at, { kind: 'route', lines: [], walk_minutes: 1, position: 2 })
    await travelOption(at, { kind: 'bike-racks', lines: [], position: 3 })
  })

  it('is changed and moved by the application role, never moved to another edition', async () => {
    const at = await place()
    const id = await travelOption(at)

    await inTenant(
      at.tenant,
      (sql) => sql`
        update edition_travel_options
        set kind = 'bus', name = 'Fabryczna', lines = '{158}', walk_minutes = 3,
            description = 'Pod halą.', latitude = 50, longitude = 19, position = 2
        where id = ${id}
      `,
    )
    await expect(
      inTenant(at.tenant, (sql) => sql`update edition_travel_options set edition_id = edition_id`),
    ).rejects.toThrow(/permission denied/)
    await inTenant(at.tenant, (sql) => sql`delete from edition_travel_options where id = ${id}`)

    expect(await migrator`select 1 from edition_travel_options where id = ${id}`).toHaveLength(0)
  })

  it('goes with the edition', async () => {
    const at = await place()
    await travelOption(at)

    await inTenant(at.tenant, (sql) => sql`delete from editions where id = ${at.edition}`)

    expect(
      await migrator`select 1 from edition_travel_options where edition_id = ${at.edition}`,
    ).toHaveLength(0)
  })
})

describe('edition_spots', () => {
  it('belongs to an edition of its own tenant', async () => {
    const [a, b] = await Promise.all([place(), place()])

    await expect(spot({ tenant: a.tenant, edition: b.edition })).rejects.toThrow(
      /edition_spots_edition_fk/,
    )
  })

  it.each([
    ['an unknown kind', { kind: 'bar' }, /invalid input value for enum/],
    ['a blank name', { name: ' ' }, /edition_spots_name/],
    ['a name over 100 characters', { name: 'n'.repeat(101) }, /edition_spots_name/],
    ['a blank description', { description: ' ' }, /edition_spots_description/],
    ['a description over 200 characters', { description: 'd'.repeat(201) }, /_description/],
    ['blank opening hours', { opening_hours: ' ' }, /edition_spots_opening_hours/],
    ['opening hours over 100 characters', { opening_hours: 'h'.repeat(101) }, /_opening_hours/],
    ['no point', { latitude: null, longitude: null }, /null value in column "latitude"/],
    ['a point out of range', { longitude: 181 }, /edition_spots_point_in_range/],
    ['a place below the first', { position: 0 }, /edition_spots_position/],
  ])('refuses %s', async (_, values, constraint) => {
    await expect(spot(await place(), values)).rejects.toThrow(constraint)
  })

  it('takes every bound', async () => {
    await spot(await place(), {
      kind: 'first-aid',
      name: 'n'.repeat(100),
      description: 'd'.repeat(200),
      opening_hours: 'h'.repeat(100),
    })
  })

  it('is changed and moved by the application role, never moved to another edition', async () => {
    const at = await place()
    const id = await spot(at)

    await inTenant(
      at.tenant,
      (sql) => sql`
        update edition_spots
        set kind = 'ticket-desk', name = 'Kasa', description = 'W holu.',
            opening_hours = 'pt 14:00-22:00', latitude = 50, longitude = 19, position = 2
        where id = ${id}
      `,
    )
    await expect(
      inTenant(at.tenant, (sql) => sql`update edition_spots set edition_id = edition_id`),
    ).rejects.toThrow(/permission denied/)
    await inTenant(at.tenant, (sql) => sql`delete from edition_spots where id = ${id}`)

    expect(await migrator`select 1 from edition_spots where id = ${id}`).toHaveLength(0)
  })

  it('goes with the edition', async () => {
    const at = await place()
    await spot(at)

    await inTenant(at.tenant, (sql) => sql`delete from editions where id = ${at.edition}`)

    expect(
      await migrator`select 1 from edition_spots where edition_id = ${at.edition}`,
    ).toHaveLength(0)
  })
})
