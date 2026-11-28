import { describe, expect, it } from 'vitest'
import { createEdition, createTenant, inTenant, migrator } from './db'

// A convention's logo (docs/specs/0014-edition-list-and-edition-page.md): a row of tenant_logos
// pointing at the convention's own file, at most one a tenant.

const SHA = 'b'.repeat(64)

const file = async (tenantId: string, editionId: string | null = null) => {
  const [row] = await migrator<{ id: string }[]>`
    insert into uploaded_files (tenant_id, edition_id, kind, content_type, size, sha256, name, width, height)
    values (${tenantId}, ${editionId}, 'convention-logo', 'image/png', 10, ${SHA}, 'logo.png', 4, 3)
    returning id
  `
  return row!.id
}

const logo = (tenantId: string, fileId: string) =>
  migrator`insert into tenant_logos (tenant_id, file_id) values (${tenantId}, ${fileId})`

const logosOf = (tenantId: string) =>
  migrator`select file_id from tenant_logos where tenant_id = ${tenantId}`

describe('tenant_logos', () => {
  it('refuses a file of another tenant', async () => {
    const [a, b] = await Promise.all([createTenant(), createTenant()])
    const foreign = await file(b.id)

    await expect(logo(a.id, foreign)).rejects.toThrow(/tenant_logos_file_fk/)
  })

  it('refuses a second logo of one tenant', async () => {
    const tenant = await createTenant()
    await logo(tenant.id, await file(tenant.id))

    await expect(logo(tenant.id, await file(tenant.id))).rejects.toThrow(/tenant_logos_pkey/)
  })

  it('goes with its file', async () => {
    const tenant = await createTenant()
    const fileId = await file(tenant.id)
    await logo(tenant.id, fileId)

    await inTenant(tenant.id, (sql) => sql`delete from uploaded_files where id = ${fileId}`)

    expect(await logosOf(tenant.id)).toHaveLength(0)
  })

  it('goes with its tenant', async () => {
    const tenant = await createTenant()
    await logo(tenant.id, await file(tenant.id))

    await migrator`delete from tenants where id = ${tenant.id}`

    expect(await logosOf(tenant.id)).toHaveLength(0)
  })
})

describe('the venue of an edition', () => {
  it('is empty until it is set', async () => {
    const tenant = await createTenant()
    const edition = await createEdition(tenant.id)

    const [row] = await migrator<
      { name: string | null; address: string | null; city: string | null }[]
    >`
      select venue_name as name, venue_address as address, venue_city as city
      from editions where id = ${edition}
    `

    expect(row).toEqual({ name: null, address: null, city: null })
  })

  it.each(['venue_name', 'venue_address', 'venue_city'])('refuses an empty %s', async (column) => {
    const tenant = await createTenant()
    const edition = await createEdition(tenant.id)

    await expect(
      migrator.unsafe(`update editions set ${column} = '  ' where id = '${edition}'`),
    ).rejects.toThrow(/editions_venue_/)
  })
})

// The point of the venue on a map: a latitude and a longitude in degrees, both or neither.
describe("the point of an edition's venue", () => {
  const editionOf = async () => createEdition((await createTenant()).id)
  const set = (edition: string, assignments: string) =>
    migrator.unsafe(`update editions set ${assignments} where id = '${edition}'`)
  const point = (edition: string) => migrator<
    { latitude: number | null; longitude: number | null }[]
  >`
    select venue_latitude as latitude, venue_longitude as longitude
    from editions where id = ${edition}
  `

  it('is empty until it is set, and then holds the point as it was given', async () => {
    const edition = await editionOf()
    expect(await point(edition)).toEqual([{ latitude: null, longitude: null }])

    await set(edition, 'venue_latitude = 52.4064, venue_longitude = 16.9252')

    expect(await point(edition)).toEqual([{ latitude: 52.4064, longitude: 16.9252 }])
  })

  it.each([
    ['a latitude with no longitude', 'venue_latitude = 52.4064'],
    ['a longitude with no latitude', 'venue_longitude = 16.9252'],
  ])('refuses %s', async (_, assignments) => {
    await expect(set(await editionOf(), assignments)).rejects.toThrow(/editions_venue_point_whole/)
  })

  it('refuses a point that loses one of its two', async () => {
    const edition = await editionOf()
    await set(edition, 'venue_latitude = 52.4064, venue_longitude = 16.9252')

    await expect(set(edition, 'venue_longitude = null')).rejects.toThrow(
      /editions_venue_point_whole/,
    )
  })

  it.each([
    ['a latitude north of the pole', 'venue_latitude = 90.0001, venue_longitude = 0'],
    ['a latitude south of the pole', 'venue_latitude = -90.0001, venue_longitude = 0'],
    ['a longitude east of 180', 'venue_latitude = 0, venue_longitude = 180.0001'],
    ['a longitude west of -180', 'venue_latitude = 0, venue_longitude = -180.0001'],
    ['a latitude that is no number', "venue_latitude = 'NaN', venue_longitude = 0"],
    ['a longitude without end', "venue_latitude = 0, venue_longitude = 'Infinity'"],
  ])('refuses %s', async (_, assignments) => {
    await expect(set(await editionOf(), assignments)).rejects.toThrow(
      /editions_venue_point_in_range/,
    )
  })

  it('takes the poles and the two ends of the longitude', async () => {
    const edition = await editionOf()

    await set(edition, 'venue_latitude = 90, venue_longitude = 180')
    await set(edition, 'venue_latitude = -90, venue_longitude = -180')

    expect(await point(edition)).toEqual([{ latitude: -90, longitude: -180 }])
  })
})
