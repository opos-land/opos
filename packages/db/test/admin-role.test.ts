import { describe, expect, it } from 'vitest'
import { adminInserts, adminReads, adminUpdates, adminWrites } from '../src/verify'
import { admin, app, global, migrator } from './db'

// opos_admin bypasses RLS, so its privileges are its only limit. db:verify refuses what it holds
// beyond its lists; this holds the lists and the grants of the migrations together from the
// other side, table by table: the role reaches what a list names and nothing else.

const tables = await migrator<{ name: string }[]>`
  select c.relname as name from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  order by 1
`

const columnsOf = async (table: string) =>
  (
    await migrator<{ column: string }[]>`
      select a.attname as column from pg_attribute a
      where a.attrelid = ${'public.' + table}::regclass and a.attnum > 0 and not a.attisdropped
    `
  ).map((row) => row.column)

describe('opos_admin', () => {
  it('lists only tables and columns that exist', async () => {
    const existing = new Set<string>()
    for (const { name } of tables) {
      existing.add(`${name} INSERT`).add(`${name} DELETE`)
      for (const column of await columnsOf(name)) existing.add(`${name}.${column}`)
    }
    for (const entry of [...adminReads, ...adminWrites, ...adminInserts, ...adminUpdates]) {
      expect(existing.has(entry), entry).toBe(true)
    }
  })

  // `default values`, `= null` and a `false` condition reach the privilege check before anything
  // else, so only a missing privilege can refuse them.
  it.each(tables.map((table) => table.name))(
    'reaches of %s what its lists name and nothing else',
    async (table) => {
      for (const column of await columnsOf(table)) {
        const read = admin.unsafe(`select ${column} from ${table} limit 1`)
        if (adminReads.includes(`${table}.${column}`)) await read
        else await expect(read, `select ${column}`).rejects.toThrow(/permission denied/)

        const update = admin.unsafe(`update ${table} set ${column} = null where false`)
        if (adminUpdates.includes(`${table}.${column}`)) await update
        else await expect(update, `update ${column}`).rejects.toThrow(/permission denied/)
      }
      const insert = admin.unsafe(`insert into ${table} default values`)
      const inserts =
        adminWrites.includes(`${table} INSERT`) ||
        adminInserts.some((entry) => entry.startsWith(`${table}.`))
      if (inserts) {
        // The privilege holds, so a constraint refuses the empty row instead.
        await expect(insert, 'insert').rejects.not.toThrow(/permission denied/)
      } else await expect(insert, 'insert').rejects.toThrow(/permission denied/)

      const remove = admin.unsafe(`delete from ${table} where false`)
      if (adminWrites.includes(`${table} DELETE`)) await remove
      else await expect(remove, 'delete').rejects.toThrow(/permission denied/)

      await expect(admin.unsafe(`truncate ${table}`), 'truncate').rejects.toThrow(
        /permission denied/,
      )
    },
  )

  // The statistics count what a tenant has, never what it sells
  // (docs/adr/0204-let-the-admin-count-editions-shops-and-files-across-tenants-and-never-orders.md).
  it('reads the dates and states of editions, writes none, and reaches nothing a tenant sells', () => {
    const readOf = (table: string) =>
      adminReads
        .filter((entry) => entry.startsWith(`${table}.`))
        .map((entry) => entry.slice(table.length + 1))
        .sort()

    expect(readOf('editions')).toEqual(['ends_at', 'id', 'is_published', 'starts_at', 'tenant_id'])
    expect(readOf('edition_shops')).toEqual(['edition_id', 'opened_at', 'tenant_id'])
    expect(readOf('uploaded_files')).toEqual(['size', 'tenant_id'])
    const sales = tables
      .map((table) => table.name)
      .filter((name) =>
        /^(order|ticket|add_on|merchandise|discount_|payment_|shop_|fake_provider)/.test(name),
      )
    expect(sales).toContain('orders')
    expect(sales).toContain('payment_provider_accounts')
    for (const table of sales) expect(readOf(table), table).toEqual([])

    const written = [...adminWrites, ...adminInserts, ...adminUpdates]
    for (const table of ['editions', 'edition_shops', 'uploaded_files', ...sales])
      expect(
        written.filter((entry) => entry.startsWith(`${table}.`) || entry.startsWith(`${table} `)),
      ).toEqual([])
  })

  it('suspends and restores a tenant, which opos_app and opos_app_global cannot', async () => {
    for (const sql of [app, global]) {
      await expect(
        sql.unsafe(`update tenants set suspended_at = now() where false`),
      ).rejects.toThrow(/permission denied/)
    }
    await admin.unsafe(`update tenants set suspended_at = now() where false`)
  })

  it.each(['admins', 'admin_actions'])(
    'keeps %s from opos_app and opos_app_global',
    async (table) => {
      for (const sql of [app, global]) {
        await expect(sql.unsafe(`select * from ${table} limit 1`)).rejects.toThrow(
          /permission denied/,
        )
        await expect(sql.unsafe(`insert into ${table} default values`)).rejects.toThrow(
          /permission denied/,
        )
      }
    },
  )

  it.each(['retired_tenant_slugs'])('shares %s with no runtime role', async (table) => {
    for (const sql of [app, global, admin]) {
      await expect(sql.unsafe(`select * from ${table} limit 1`)).rejects.toThrow(
        /permission denied/,
      )
      await expect(sql.unsafe(`delete from ${table} where false`)).rejects.toThrow(
        /permission denied/,
      )
    }
  })
})
