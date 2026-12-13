import { describe, expect, it } from 'vitest'
import { createEdition, createTenant, inTenant, migrator } from './db'

// Age band messages and blocks (docs/specs/0026-age-band-messages-and-blocks.md): the fourth band,
// senior, from a third age of the edition's shop, a ticket type that allows it, and the edition's
// settings of each band, one row a band set.

interface Place {
  tenant: string
  edition: string
}

async function place(): Promise<Place> {
  const tenant = await createTenant()
  return { tenant: tenant.id, edition: await createEdition(tenant.id) }
}

const shop = (at: Place, values: Record<string, unknown> = {}) =>
  migrator`
    insert into edition_shops ${migrator({ tenant_id: at.tenant, edition_id: at.edition, ...values })}
  `

const ticketType = (at: Place, values: Record<string, unknown> = {}) =>
  migrator`
    insert into ticket_types ${migrator({
      tenant_id: at.tenant,
      edition_id: at.edition,
      name: 'Standard',
      sale_starts_at: '2026-01-01T00:00:00Z',
      sale_ends_at: '2026-06-01T00:00:00Z',
      allows_child: false,
      allows_teen: false,
      allows_adult: true,
      position: 1,
      ...values,
    })}
    returning id
  `.then((rows) => (rows as unknown as { id: string }[])[0]!.id)

const band = (at: Place, values: Record<string, unknown> = {}) =>
  migrator`
    insert into edition_age_bands ${migrator({
      tenant_id: at.tenant,
      edition_id: at.edition,
      band: 'child',
      ...values,
    })}
  `

describe('the senior band', () => {
  it('is a value of the age band enum, after adult', async () => {
    const rows = await migrator<{ enumlabel: string }[]>`
      select enumlabel from pg_enum
      where enumtypid = 'public.age_band'::regtype order by enumsortorder
    `
    expect(rows.map((row) => row.enumlabel)).toEqual(['child', 'teen', 'adult', 'senior'])
  })

  it('starts no shop with a senior age', async () => {
    const at = await place()
    await shop(at, { teen_from_age: 13, adult_from_age: 18 })

    const [row] = await migrator`
      select senior_from_age from edition_shops where edition_id = ${at.edition}
    `
    expect(row).toEqual({ senior_from_age: null })
  })

  it.each([
    ['a senior age without the other two', { senior_from_age: 65 }],
    [
      'a senior age no older than the adult age',
      { teen_from_age: 13, adult_from_age: 18, senior_from_age: 18 },
    ],
    [
      'a senior age below the adult age',
      { teen_from_age: 13, adult_from_age: 18, senior_from_age: 10 },
    ],
    ['a senior age past any age', { teen_from_age: 13, adult_from_age: 18, senior_from_age: 151 }],
  ])('is refused for %s', async (_, values) => {
    await expect(shop(await place(), values)).rejects.toThrow(/edition_shops_age_bands/)
  })

  it('takes an age above the adult age, at most 150', async () => {
    await shop(await place(), { teen_from_age: 13, adult_from_age: 18, senior_from_age: 65 })
    await shop(await place(), { teen_from_age: 13, adult_from_age: 18, senior_from_age: 150 })
  })

  it('is set and cleared by the application role with the other ages', async () => {
    const at = await place()
    await shop(at, { teen_from_age: 13, adult_from_age: 18 })

    await inTenant(
      at.tenant,
      (sql) => sql`update edition_shops set senior_from_age = 65 where edition_id = ${at.edition}`,
    )
    await inTenant(
      at.tenant,
      (sql) =>
        sql`update edition_shops set senior_from_age = null where edition_id = ${at.edition}`,
    )
  })
})

describe('ticket_types.allows_senior', () => {
  it('starts false and counts as an allowed band', async () => {
    const at = await place()
    const id = await ticketType(at)

    const [saved] = await migrator`select allows_senior from ticket_types where id = ${id}`
    expect(saved).toEqual({ allows_senior: false })

    await ticketType(at, { allows_adult: false, allows_senior: true })
    await expect(ticketType(at, { allows_adult: false })).rejects.toThrow(/ticket_types_age_bands/)
  })

  it('is changed by the application role', async () => {
    const at = await place()
    await ticketType(at)

    await inTenant(
      at.tenant,
      (sql) => sql`update ticket_types set allows_senior = true where edition_id = ${at.edition}`,
    )
  })
})

describe('edition_age_bands', () => {
  it('belongs to an edition of its own tenant, and goes with it', async () => {
    const [a, b] = await Promise.all([place(), place()])

    await expect(band({ tenant: a.tenant, edition: b.edition }, { message: 'x' })).rejects.toThrow(
      /edition_age_bands_edition_fk/,
    )

    await band(a, { message: 'Dzieci wchodzą bez biletu.' })
    await migrator`delete from editions where id = ${a.edition}`
    expect(
      await migrator`select 1 from edition_age_bands where edition_id = ${a.edition}`,
    ).toHaveLength(0)
  })

  it('holds one row a band of an edition', async () => {
    const at = await place()
    await band(at, { message: 'm' })
    await band(at, { band: 'teen', message: 'm' })

    await expect(band(at, { message: 'again' })).rejects.toThrow(/edition_age_bands_pkey/)
    await expect(band(at, { band: 'elder', message: 'm' })).rejects.toThrow(/age_band/)
    await band(at, { band: 'senior', message: 'm' })
  })

  it.each([
    ['a blocked band without a message', { blocked: true }, /edition_age_bands_blocked_message/],
    ['a blank message', { message: '   ' }, /edition_age_bands_message/],
    ['a message over 1000 characters', { message: 'm'.repeat(1001) }, /edition_age_bands_message/],
  ])('refuses %s', async (_, values, constraint) => {
    await expect(band(await place(), values)).rejects.toThrow(constraint)
  })

  it('takes a blocked band with a message, and an unblocked one with none', async () => {
    const at = await place()
    await band(at, { blocked: true, message: 'm'.repeat(1000) })
    await band(at, { band: 'teen', blocked: false, message: null })

    const rows = await migrator`
      select band, blocked from edition_age_bands where edition_id = ${at.edition} order by band
    `
    expect(rows).toEqual([
      { band: 'child', blocked: true },
      { band: 'teen', blocked: false },
    ])
  })

  it('is written, changed and deleted by the application role, its edition and band never', async () => {
    const at = await place()

    await inTenant(
      at.tenant,
      (sql) => sql`
        insert into edition_age_bands (tenant_id, edition_id, band, message)
        values (${at.tenant}, ${at.edition}, 'child', 'm')
      `,
    )
    await inTenant(
      at.tenant,
      (sql) => sql`update edition_age_bands set blocked = true, message = 'n'`,
    )
    await expect(
      inTenant(at.tenant, (sql) => sql`update edition_age_bands set band = 'teen'`),
    ).rejects.toThrow(/permission denied/)
    await expect(
      inTenant(at.tenant, (sql) => sql`update edition_age_bands set edition_id = edition_id`),
    ).rejects.toThrow(/permission denied/)
    await inTenant(at.tenant, (sql) => sql`delete from edition_age_bands`)
  })

  it('records when a row last changed', async () => {
    const at = await place()
    await band(at, { message: 'm' })
    await migrator`
      update edition_age_bands set updated_at = '2020-01-01', created_at = '2020-01-01'
      where tenant_id = ${at.tenant}
    `

    await inTenant(at.tenant, (sql) => sql`update edition_age_bands set message = 'n'`)

    const [row] = await migrator`
      select updated_at > created_at as changed from edition_age_bands where tenant_id = ${at.tenant}
    `
    expect(row).toEqual({ changed: true })
  })

  it("is read and written by its own tenant alone, another tenant's edition refused", async () => {
    const [a, b] = await Promise.all([place(), place()])
    await band(b, { blocked: true, message: 'm' })

    expect(await inTenant(a.tenant, (sql) => sql`select 1 from edition_age_bands`)).toHaveLength(0)
    await expect(
      inTenant(
        a.tenant,
        (sql) => sql`
          insert into edition_age_bands (tenant_id, edition_id, band, message)
          values (${b.tenant}, ${b.edition}, 'teen', 'm')
        `,
      ),
    ).rejects.toThrow(/row-level security/)
    await expect(
      inTenant(
        a.tenant,
        (sql) => sql`
          insert into edition_age_bands (tenant_id, edition_id, band, message)
          values (${a.tenant}, ${b.edition}, 'teen', 'm')
        `,
      ),
    ).rejects.toThrow(/edition_age_bands_edition_fk/)
    await inTenant(a.tenant, (sql) => sql`update edition_age_bands set message = 'x'`)
    await inTenant(a.tenant, (sql) => sql`delete from edition_age_bands`)
    expect(
      await migrator`select 1 from edition_age_bands where tenant_id = ${b.tenant}`,
    ).toHaveLength(1)
  })
})
