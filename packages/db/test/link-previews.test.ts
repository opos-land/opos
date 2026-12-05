import { describe, expect, it } from 'vitest'
import { createEdition, createTenant, global, inTenant, migrator } from './db'

// The previews of shared links (docs/specs/0024-link-previews.md): a picture of the convention's
// page and of an edition's page and its shop, each a row pointing at a file of its own tenant and
// edition, and a description of each.

const SHA = 'e'.repeat(64)

interface Place {
  tenant: string
  edition: string
}

async function place(): Promise<Place> {
  const tenant = await createTenant()
  return { tenant: tenant.id, edition: await createEdition(tenant.id) }
}

const one = async (query: Promise<{ id: string }[]>) => (await query)[0]!.id

const picture = (tenant: string, edition: string | null = null) =>
  one(migrator`
    insert into uploaded_files
      (tenant_id, edition_id, kind, content_type, size, sha256, name, width, height)
    values (${tenant}, ${edition}, ${edition ? 'edition-link-preview' : 'convention-link-preview'},
      'image/png', 10, ${SHA}, 'p.png', 1200, 630)
    returning id
  `)

const conventionPicture = (tenant: string, file: string) =>
  migrator`insert into tenant_link_preview_images (tenant_id, file_id) values (${tenant}, ${file})`

const editionPicture = (at: Place, page: string, file: string) =>
  migrator`
    insert into edition_link_preview_images (tenant_id, edition_id, page, file_id)
    values (${at.tenant}, ${at.edition}, ${page}, ${file})
  `

describe("the picture of the convention's page", () => {
  it('points at a file of its own tenant, one a tenant', async () => {
    const [a, b] = await Promise.all([createTenant(), createTenant()])

    await expect(conventionPicture(a.id, await picture(b.id))).rejects.toThrow(
      /tenant_link_preview_images_file_fk/,
    )
    await conventionPicture(a.id, await picture(a.id))
    await expect(conventionPicture(a.id, await picture(a.id))).rejects.toThrow(
      /tenant_link_preview_images_pkey/,
    )
  })

  it('goes with its tenant', async () => {
    const tenant = await createTenant()
    await conventionPicture(tenant.id, await picture(tenant.id))

    await migrator`delete from tenants where id = ${tenant.id}`

    expect(
      await migrator`select 1 from tenant_link_preview_images where tenant_id = ${tenant.id}`,
    ).toHaveLength(0)
  })

  it('is put and taken away by the application role, which changes none in place', async () => {
    const tenant = await createTenant()
    const file = await picture(tenant.id)

    await inTenant(
      tenant.id,
      (sql) =>
        sql`insert into tenant_link_preview_images (tenant_id, file_id) values (${tenant.id}, ${file})`,
    )
    await expect(
      inTenant(tenant.id, (sql) => sql`update tenant_link_preview_images set file_id = file_id`),
    ).rejects.toThrow(/permission denied/)
    await inTenant(tenant.id, (sql) => sql`delete from tenant_link_preview_images`)
  })
})

describe("the picture of an edition's page and of its shop", () => {
  it('points at a file of its own edition, a file once, one a page', async () => {
    const [a, b] = await Promise.all([place(), place()])
    const elsewhere = { tenant: a.tenant, edition: await createEdition(a.tenant) }
    const mine = await picture(a.tenant, a.edition)
    await editionPicture(a, 'edition', mine)

    await expect(editionPicture(a, 'edition', await picture(a.tenant, a.edition))).rejects.toThrow(
      /edition_link_preview_images_pkey/,
    )
    await expect(editionPicture(a, 'shop', mine)).rejects.toThrow(
      /edition_link_preview_images_file_unique/,
    )
    for (const foreign of [b, elsewhere]) {
      await expect(
        editionPicture(a, 'shop', await picture(foreign.tenant, foreign.edition)),
      ).rejects.toThrow(/edition_link_preview_images_file_fk/)
    }
    await expect(
      editionPicture(
        { tenant: a.tenant, edition: b.edition },
        'shop',
        await picture(a.tenant, a.edition),
      ),
    ).rejects.toThrow(/edition_link_preview_images_edition_fk/)
    await editionPicture(a, 'shop', await picture(a.tenant, a.edition))
  })

  it('is the picture of the edition page or of the shop alone', async () => {
    const at = await place()

    await expect(
      editionPicture(at, 'programme', await picture(at.tenant, at.edition)),
    ).rejects.toThrow(/edition_link_preview_images_page/)
  })

  it('keeps the file it points at, and goes with the edition, its file with it', async () => {
    const at = await place()
    const file = await picture(at.tenant, at.edition)
    await editionPicture(at, 'edition', file)

    await expect(
      inTenant(at.tenant, (sql) => sql`delete from uploaded_files where id = ${file}`),
    ).rejects.toThrow(/edition_link_preview_images_file_fk/)
    await inTenant(at.tenant, (sql) => sql`delete from editions where id = ${at.edition}`)

    for (const table of ['edition_link_preview_images', 'uploaded_files']) {
      expect(
        await migrator.unsafe(`select 1 from ${table} where edition_id = '${at.edition}'`),
      ).toHaveLength(0)
    }
  })

  it('is put and taken away by the application role, which changes none in place', async () => {
    const at = await place()
    const file = await picture(at.tenant, at.edition)

    await inTenant(
      at.tenant,
      (sql) => sql`
        insert into edition_link_preview_images (tenant_id, edition_id, page, file_id)
        values (${at.tenant}, ${at.edition}, 'shop', ${file})
      `,
    )
    for (const statement of [
      "update edition_link_preview_images set page = 'edition'",
      'update edition_link_preview_images set file_id = file_id',
    ]) {
      await expect(inTenant(at.tenant, (sql) => sql.unsafe(statement))).rejects.toThrow(
        /permission denied/,
      )
    }
    await inTenant(at.tenant, (sql) => sql`delete from edition_link_preview_images`)
  })

  it('is read by its own tenant alone, and across tenants by the file it points at alone', async () => {
    const [a, b] = await Promise.all([place(), place()])
    const file = await picture(b.tenant, b.edition)
    await editionPicture(b, 'edition', file)

    expect(
      await inTenant(a.tenant, (sql) => sql`select 1 from edition_link_preview_images`),
    ).toHaveLength(0)
    // The sweep tells a picture's file from one nothing points at, and reads nothing else of it.
    expect(
      await global`select file_id from edition_link_preview_images where file_id = ${file}`,
    ).toEqual([{ file_id: file }])
    await expect(global`select page from edition_link_preview_images`).rejects.toThrow(
      /permission denied/,
    )
  })
})

// docs/specs/0024-link-previews.md, D1: one line of 1 to 200 characters, or none.
describe('the description of a preview', () => {
  const rows = async () => {
    const at = await place()
    await migrator`insert into edition_shops (tenant_id, edition_id) values (${at.tenant}, ${at.edition})`
    return [
      ['tenants', 'id', at.tenant],
      ['editions', 'id', at.edition],
      ['edition_shops', 'edition_id', at.edition],
    ] as const
  }
  const set = (table: string, key: string, id: string, value: string | null) =>
    migrator.unsafe(`update ${table} set link_preview_description = $1 where ${key} = $2`, [
      value,
      id,
    ])

  it('is none until it is set, and is set and cleared by the application role', async () => {
    const at = await place()
    await migrator`insert into edition_shops (tenant_id, edition_id) values (${at.tenant}, ${at.edition})`

    await inTenant(at.tenant, async (sql) => {
      await sql`update tenants set link_preview_description = 'Fantastyka w Poznaniu'`
      await sql`update editions set link_preview_description = 'Trzy dni gier'`
      await sql`update edition_shops set link_preview_description = 'Bilety już są'`
    })
    expect(
      await migrator`
        select t.link_preview_description as convention, e.link_preview_description as edition,
          s.link_preview_description as shop
        from tenants t join editions e on e.tenant_id = t.id
        join edition_shops s on s.edition_id = e.id
        where t.id = ${at.tenant}
      `,
    ).toEqual([
      { convention: 'Fantastyka w Poznaniu', edition: 'Trzy dni gier', shop: 'Bilety już są' },
    ])
    await inTenant(at.tenant, (sql) => sql`update editions set link_preview_description = null`)
  })

  it.each([
    ['an empty one', ''],
    ['a blank one', '   '],
    ['one over 200 characters', 'o'.repeat(201)],
    ['one of two lines', 'Trzy dni\ngier'],
  ])('refuses %s', async (_, value) => {
    for (const [table, key, id] of await rows()) {
      await expect(set(table, key, id, value)).rejects.toThrow(
        new RegExp(`${table}_link_preview_description`),
      )
    }
  })

  it('takes one of 200 characters', async () => {
    for (const [table, key, id] of await rows()) await set(table, key, id, 'o'.repeat(200))
  })

  it('is no column the role working across tenants reads', async () => {
    for (const table of ['tenants', 'editions', 'edition_shops']) {
      await expect(
        global.unsafe(`select link_preview_description from ${table} limit 1`),
      ).rejects.toThrow(/permission denied/)
    }
  })
})
