import { describe, expect, it } from 'vitest'
import { createEdition, createTenant, global, inTenant, migrator } from './db'

// An edition's partners (docs/specs/0018-edition-partners.md): sections, the partners in them and
// their logos. Every row is its tenant's and its edition's, and points only at rows of the same
// two.

const SHA = 'd'.repeat(64)

interface Place {
  tenant: string
  edition: string
}

async function place(): Promise<Place> {
  const tenant = await createTenant()
  return { tenant: tenant.id, edition: await createEdition(tenant.id) }
}

/** Another edition of the same tenant: a row of it is as foreign as another tenant's. */
const sibling = async (at: Place): Promise<Place> => ({
  tenant: at.tenant,
  edition: await createEdition(at.tenant),
})

const one = async (query: Promise<{ id: string }[]>) => (await query)[0]!.id

const section = (at: Place, values: Record<string, unknown> = {}) => {
  const row = {
    tenant_id: at.tenant,
    edition_id: at.edition,
    name: 'Sponsors',
    position: 1,
    ...values,
  }
  return one(migrator`insert into partner_sections ${migrator(row)} returning id`)
}

const partner = (at: Place, sectionId: string, values: Record<string, unknown> = {}) => {
  const row = {
    tenant_id: at.tenant,
    edition_id: at.edition,
    section_id: sectionId,
    name: 'Partner',
    size: 'medium',
    position: 1,
    ...values,
  }
  return one(migrator`insert into partners ${migrator(row)} returning id`)
}

const logoFile = (at: Place, kind = 'partner-logo') =>
  one(migrator`
    insert into uploaded_files
      (tenant_id, edition_id, kind, content_type, size, sha256, name, width, height)
    values (${at.tenant}, ${at.edition}, ${kind}, 'image/png', 10, ${SHA}, 'l.png', 10, 10)
    returning id
  `)

const logo = (at: Place, partnerId: string, fileId: string) =>
  migrator`
    insert into partner_logos (tenant_id, edition_id, partner_id, file_id)
    values (${at.tenant}, ${at.edition}, ${partnerId}, ${fileId})
  `

describe('partner_sections', () => {
  it('belongs to an edition of its own tenant', async () => {
    const [a, b] = await Promise.all([place(), place()])

    await expect(section({ tenant: a.tenant, edition: b.edition })).rejects.toThrow(
      /partner_sections_edition_fk/,
    )
  })

  it.each([
    ['a blank name', { name: ' ' }, /partner_sections_name/],
    ['a name over 80 characters', { name: 's'.repeat(81) }, /partner_sections_name/],
    ['a place below the first', { position: 0 }, /partner_sections_position/],
  ])('refuses %s', async (_, values, constraint) => {
    await expect(section(await place(), values)).rejects.toThrow(constraint)
  })

  it('is renamed and moved by the application role, never moved to another edition', async () => {
    const at = await place()
    const id = await section(at)

    await inTenant(
      at.tenant,
      (sql) =>
        sql`update partner_sections set name = 'Media partners', position = 2 where id = ${id}`,
    )
    await expect(
      inTenant(at.tenant, (sql) => sql`update partner_sections set edition_id = edition_id`),
    ).rejects.toThrow(/permission denied/)
    await inTenant(at.tenant, (sql) => sql`delete from partner_sections where id = ${id}`)
  })

  it('goes with the edition', async () => {
    const at = await place()
    await section(at)

    await inTenant(at.tenant, (sql) => sql`delete from editions where id = ${at.edition}`)

    expect(
      await migrator`select 1 from partner_sections where edition_id = ${at.edition}`,
    ).toHaveLength(0)
  })
})

describe('partners', () => {
  it('stands in a section of its own tenant and edition', async () => {
    const [a, b] = await Promise.all([place(), place()])
    const elsewhere = await sibling(a)

    for (const foreign of [b, elsewhere]) {
      await expect(partner(a, await section(foreign))).rejects.toThrow(/partners_section_fk/)
    }
  })

  it.each([
    ['a blank name', { name: ' ' }, /partners_name/],
    ['a name over 120 characters', { name: 'p'.repeat(121) }, /partners_name/],
    ['a blank description', { description: ' ' }, /partners_description/],
    ['a description over 300 characters', { description: 'd'.repeat(301) }, /partners_description/],
    ['a blank link', { url: ' ' }, /partners_url/],
    ['a link over 2000 characters', { url: `https://${'u'.repeat(1993)}` }, /partners_url/],
    ['a place below the first', { position: 0 }, /partners_position/],
    ['a size of no box', { size: 'huge' }, /invalid input value for enum partner_size/],
  ])('refuses %s', async (_, values, constraint) => {
    const at = await place()
    await expect(partner(at, await section(at), values)).rejects.toThrow(constraint)
  })

  it('takes a link and a description, each optional, and is medium unless sized', async () => {
    const at = await place()
    const id = await partner(at, await section(at), {
      url: 'https://partner.example',
      description: 'Board games since 1999.',
    })
    const bare = await one(migrator`
      insert into partners (tenant_id, edition_id, section_id, name, position)
      values (${at.tenant}, ${at.edition}, ${await section(at, { position: 2 })}, 'Bare', 1)
      returning id
    `)

    expect(
      await migrator`select id, size, url, description, hidden_at from partners
        where id in ${migrator([id, bare])} order by name`,
    ).toEqual([
      { id: bare, size: 'medium', url: null, description: null, hidden_at: null },
      {
        id,
        size: 'medium',
        url: 'https://partner.example',
        description: 'Board games since 1999.',
        hidden_at: null,
      },
    ])
  })

  // A partner's section is a pointer the application role never rewrites (docs/ARCHITECTURE.md,
  // Tenant isolation): the API moves a partner by deleting it and adding it again, with its
  // identifier, in the section it goes to.
  it('is changed in place by the application role, its section and its edition never', async () => {
    const at = await place()
    const [sponsors, media] = [await section(at), await section(at, { position: 2 })]
    const id = await partner(at, sponsors)

    await inTenant(
      at.tenant,
      (sql) => sql`
        update partners set position = 2, size = 'large', hidden_at = now(), name = 'Renamed',
          url = null, description = null
        where id = ${id}
      `,
    )
    for (const column of ['section_id', 'edition_id']) {
      await expect(
        inTenant(at.tenant, (sql) =>
          sql.unsafe(`update partners set ${column} = ${column} where id = '${id}'`),
        ),
      ).rejects.toThrow(/permission denied/)
    }
    expect(await migrator`select section_id from partners where id = ${id}`).toEqual([
      { section_id: sponsors },
    ])
    expect(media).not.toBe(sponsors)
  })

  it('is added again with its identifier in another section of its edition, and goes with it', async () => {
    const at = await place()
    const [sponsors, media] = [await section(at), await section(at, { position: 2 })]
    const id = await partner(at, sponsors)

    await inTenant(at.tenant, async (sql) => {
      await sql`delete from partners where id = ${id}`
      await sql`
        insert into partners (id, tenant_id, edition_id, section_id, name, position)
        values (${id}, ${at.tenant}, ${at.edition}, ${media}, 'Partner', 1)
      `
    })
    await inTenant(at.tenant, (sql) => sql`delete from partner_sections where id = ${media}`)

    expect(await migrator`select 1 from partners where id = ${id}`).toHaveLength(0)
  })

  it('is deleted by the application role', async () => {
    const at = await place()
    const id = await partner(at, await section(at))

    await inTenant(at.tenant, (sql) => sql`delete from partners where id = ${id}`)

    expect(await migrator`select 1 from partners where id = ${id}`).toHaveLength(0)
  })
})

// docs/specs/0018-edition-partners.md, L1: a partner may have one logo, an uploaded image.
describe('the logo of a partner', () => {
  it('points at a file of its own edition, a file once, and a partner has one', async () => {
    const [a, b] = await Promise.all([place(), place()])
    const elsewhere = await sibling(a)
    const sponsors = await section(a)
    const [first, second] = [await partner(a, sponsors), await partner(a, sponsors)]
    const mine = await logoFile(a)
    await logo(a, first, mine)

    await expect(logo(a, first, await logoFile(a))).rejects.toThrow(/partner_logos_pkey/)
    await expect(logo(a, second, mine)).rejects.toThrow(/partner_logos_file_unique/)
    for (const foreign of [b, elsewhere]) {
      await expect(logo(a, second, await logoFile(foreign))).rejects.toThrow(
        /partner_logos_file_fk/,
      )
      await expect(
        logo(a, await partner(foreign, await section(foreign)), await logoFile(a)),
      ).rejects.toThrow(/partner_logos_partner_fk/)
    }
  })

  it('keeps the file it points at, and goes with its partner and its section', async () => {
    const at = await place()
    const sponsors = await section(at)
    const [first, second] = [await partner(at, sponsors), await partner(at, sponsors)]
    const [file, other] = [await logoFile(at), await logoFile(at)]
    await logo(at, first, file)
    await logo(at, second, other)

    await expect(
      inTenant(at.tenant, (sql) => sql`delete from uploaded_files where id = ${file}`),
    ).rejects.toThrow(/partner_logos_file_fk/)
    await inTenant(at.tenant, (sql) => sql`delete from partners where id = ${first}`)
    await inTenant(at.tenant, (sql) => sql`delete from partner_sections where id = ${sponsors}`)

    expect(
      await migrator`select 1 from partner_logos where partner_id in ${migrator([first, second])}`,
    ).toHaveLength(0)
    // The files are released by the API, which deletes their rows once nothing points at them.
    await inTenant(
      at.tenant,
      (sql) => sql`delete from uploaded_files where id in ${sql([file, other])}`,
    )
  })

  it('goes with the edition, its file with it', async () => {
    const at = await place()
    await logo(at, await partner(at, await section(at)), await logoFile(at))

    await inTenant(at.tenant, (sql) => sql`delete from editions where id = ${at.edition}`)

    for (const table of ['partner_logos', 'partners', 'uploaded_files']) {
      expect(
        await migrator.unsafe(`select 1 from ${table} where edition_id = '${at.edition}'`),
      ).toHaveLength(0)
    }
  })

  it('is put and taken away by the application role, which changes none in place', async () => {
    const at = await place()
    const id = await partner(at, await section(at))
    const file = await logoFile(at)

    await inTenant(
      at.tenant,
      (sql) => sql`
        insert into partner_logos (tenant_id, edition_id, partner_id, file_id)
        values (${at.tenant}, ${at.edition}, ${id}, ${file})
      `,
    )
    await expect(
      inTenant(at.tenant, (sql) => sql`update partner_logos set file_id = file_id`),
    ).rejects.toThrow(/permission denied/)
    await inTenant(at.tenant, (sql) => sql`delete from partner_logos where partner_id = ${id}`)
  })

  it('is read by its own tenant alone, and across tenants by the file it points at alone', async () => {
    const [a, b] = await Promise.all([place(), place()])
    const file = await logoFile(b)
    await logo(b, await partner(b, await section(b)), file)

    expect(await inTenant(a.tenant, (sql) => sql`select 1 from partner_logos`)).toHaveLength(0)
    expect(await inTenant(a.tenant, (sql) => sql`select 1 from partners`)).toHaveLength(0)
    // The sweep tells a logo's file from one nothing points at, and reads nothing else of it.
    expect(await global`select file_id from partner_logos where file_id = ${file}`).toEqual([
      { file_id: file },
    ])
    await expect(global`select partner_id from partner_logos`).rejects.toThrow(/permission denied/)
    await expect(global`select name from partners`).rejects.toThrow(/permission denied/)
  })
})

// docs/specs/0018-edition-partners.md, R1: partners is a permission of the edition level.
describe('the partners permission', () => {
  it('is none until granted, and the application role grants it', async () => {
    const tenant = await createTenant()
    const edition = await createEdition(tenant.id)
    await migrator`
      insert into edition_memberships (tenant_id, tenant_membership_id, edition_id)
      select ${tenant.id}, id, ${edition} from tenant_memberships where tenant_id = ${tenant.id}
    `
    const access = () =>
      migrator<{ edition_page_access: string }[]>`
        select edition_page_access from edition_memberships where edition_id = ${edition}
      `
    expect(await access()).toEqual([{ edition_page_access: 'none' }])

    await inTenant(
      tenant.id,
      (sql) => sql`update edition_memberships set edition_page_access = 'write'
        where edition_id = ${edition}`,
    )

    expect(await access()).toEqual([{ edition_page_access: 'write' }])
    // The memberships of an account are read across tenants, its partners with them.
    expect(
      await global`select edition_page_access from edition_memberships where edition_id = ${edition}`,
    ).toEqual([{ edition_page_access: 'write' }])
  })
})
