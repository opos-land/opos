import { describe, expect, it } from 'vitest'
import { globalReads } from '../src/verify'
import { app, createEdition, createTenant, global, inTenant, migrator } from './db'

// The verification link of a shop (docs/specs/0030-shop-verification-link.md): a token kept as a
// hash, found across tenants by it, and ended in place.

interface Place {
  tenant: string
  edition: string
}

async function place(): Promise<Place> {
  const tenant = await createTenant()
  return { tenant: tenant.id, edition: await createEdition(tenant.id) }
}

let made = 0
const hash = () => `${(made += 1)}`.padStart(64, 'e')

const link = (at: Place, values: Record<string, unknown> = {}) =>
  migrator`
    insert into shop_verification_links ${migrator({
      tenant_id: at.tenant,
      edition_id: at.edition,
      token_hash: hash(),
      expires_at: '2099-01-01',
      ...values,
    })}
    returning id
  `

describe('shop_verification_links', () => {
  it('holds the link of an edition that its tenant owns', async () => {
    const a = await place()
    const b = await place()
    await link(a)
    await expect(link({ tenant: a.tenant, edition: b.edition })).rejects.toThrow(
      /shop_verification_links_edition_fk/,
    )
  })

  it('keeps one hash once', async () => {
    const at = await place()
    const same = hash()
    await link(at, { token_hash: same })
    await expect(link(at, { token_hash: same, ended_at: new Date() })).rejects.toThrow(
      /shop_verification_links_token_hash_unique/,
    )
  })

  it('keeps one link of an edition that has not ended, and any number that have', async () => {
    const at = await place()
    await link(at)
    await expect(link(at)).rejects.toThrow(/shop_verification_links_open_unique/)
    await link(at, { ended_at: new Date() })
    await link(at, { ended_at: new Date() })
  })

  it('goes with its edition', async () => {
    const at = await place()
    await link(at)
    await migrator`delete from editions where id = ${at.edition}`
    const rows =
      await migrator`select 1 from shop_verification_links where tenant_id = ${at.tenant}`
    expect(rows).toHaveLength(0)
  })

  it('lets opos_app select, insert and end a link, and change nothing else of it', async () => {
    const at = await place()
    const id = await inTenant(at.tenant, async (sql) => {
      const [row] = await sql<{ id: string }[]>`
        insert into shop_verification_links (tenant_id, edition_id, token_hash, expires_at)
        values (${at.tenant}, ${at.edition}, ${hash()}, now() + interval '14 days')
        returning id
      `
      await sql`update shop_verification_links set ended_at = now() where id = ${row!.id}`
      return row!.id
    })
    expect(id).toBeTruthy()
    for (const statement of [
      `update shop_verification_links set expires_at = now()`,
      `update shop_verification_links set token_hash = 'x'`,
      `update shop_verification_links set edition_id = edition_id`,
      `update shop_verification_links set tenant_id = tenant_id`,
      `delete from shop_verification_links`,
    ]) {
      await expect(
        inTenant(at.tenant, (sql) => sql.unsafe(statement)),
        statement,
      ).rejects.toThrow(/permission denied/)
    }
  })

  it('shows a link to its own tenant alone', async () => {
    const a = await place()
    const b = await place()
    await link(a)
    const seen = await inTenant(b.tenant, (sql) => sql`select id from shop_verification_links`)
    expect(seen).toHaveLength(0)
    await expect(
      app.begin(async (sql) => {
        await sql`select set_config('app.tenant_id', ${b.tenant}, true)`
        await sql`
          insert into shop_verification_links (tenant_id, edition_id, token_hash, expires_at)
          values (${a.tenant}, ${a.edition}, ${hash()}, '2099-01-01')
        `
      }),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('a verification link across tenants', () => {
  it('is found by the hash of its token, which answers its tenant alone', async () => {
    const at = await place()
    const token = hash()
    await link(at, { token_hash: token })

    const found = await global`
      select tenant_id from shop_verification_links where token_hash = ${token}
    `

    expect(found).toEqual([{ tenant_id: at.tenant }])
  })

  it('lets opos_app_global read nothing else of a link, and write nothing', async () => {
    const columns = await migrator<{ column: string }[]>`
      select a.attname as column from pg_attribute a
      where a.attrelid = 'public.shop_verification_links'::regclass
        and a.attnum > 0 and not a.attisdropped
    `
    const reads = globalReads
      .filter((read) => read.startsWith('shop_verification_links.'))
      .map((read) => read.split('.')[1])
    expect(reads.sort()).toEqual(['tenant_id', 'token_hash'])
    for (const { column } of columns) {
      const read = global.unsafe(`select ${column} from shop_verification_links limit 1`)
      if (reads.includes(column)) await read
      else await expect(read, column).rejects.toThrow(/permission denied/)
    }
    for (const statement of [
      'delete from shop_verification_links where false',
      'update shop_verification_links set ended_at = now() where false',
      `insert into shop_verification_links (tenant_id) values (gen_random_uuid())`,
    ]) {
      await expect(global.unsafe(statement), statement).rejects.toThrow(/permission denied/)
    }
  })
})
