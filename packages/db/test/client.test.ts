import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import {
  adminDb,
  appDb,
  globalDb,
  MAX_PREPARED_PARAMETERS,
  migrationDb,
  RUNTIME_TIMEOUTS,
} from '../src/client'
import { migrationUrl } from '../src/migration-url'
import { setTenantContext } from '../src/rls'
import { adminPassword, appGlobalPassword, appPassword, createTenant, url } from './db'

// A runtime session takes its limits from its role, which db:roles writes from RUNTIME_TIMEOUTS,
// and sends only application_name; the migration pool sends no limit of its own.

const pools = {
  opos_app: appDb(url('opos_app', appPassword), { max: 1 }),
  opos_app_global: globalDb(url('opos_app_global', appGlobalPassword), { max: 1 }),
  opos_admin: adminDb(url('opos_admin', adminPassword), { max: 1 }),
  postgres: migrationDb(migrationUrl()),
}

afterAll(async () => {
  await Promise.all(Object.values(pools).map((db) => db.$client.end()))
})

const limits = Object.keys(RUNTIME_TIMEOUTS)

const settingsOf = async (role: keyof typeof pools) => {
  const [row] = await pools[role].execute<Record<keyof typeof RUNTIME_TIMEOUTS, string>>(sql`
    select current_setting('statement_timeout') as statement_timeout,
      current_setting('idle_in_transaction_session_timeout') as idle_in_transaction_session_timeout,
      current_setting('transaction_timeout') as transaction_timeout
  `)
  return row
}

/** Where a session's setting came from: `user` is its role, `client` a startup parameter. */
const sourceOf = async (role: keyof typeof pools, setting: string) => {
  const [row] = await pools[role].execute<{ source: string }>(
    sql`select source from pg_settings where name = ${setting}`,
  )
  return row?.source
}

describe('connection settings', () => {
  it.each(['opos_app', 'opos_app_global', 'opos_admin'] as const)(
    'bounds every session as %s from its role',
    async (role) => {
      expect(await settingsOf(role)).toEqual(RUNTIME_TIMEOUTS)
      for (const limit of limits) expect(await sourceOf(role, limit), limit).toBe('user')
    },
  )

  it.each([
    ['opos_app', 'opos-app'],
    ['opos_app_global', 'opos-app-global'],
    ['opos_admin', 'opos-admin'],
  ] as const)('sends application_name as %s', async (role, name) => {
    const [row] = await pools[role].execute<{ name: string }>(
      sql`select current_setting('application_name') as name`,
    )

    expect(row).toEqual({ name })
    expect(await sourceOf(role, 'application_name')).toBe('client')
  })

  it.each([
    ['a cancelled statement', "set local statement_timeout = '100ms'", 0],
    ['an ended session', "set local idle_in_transaction_session_timeout = '100ms'", 300],
  ] as const)('reuses no tenant context after %s', async (_, bound, idleMs) => {
    const tenant = await createTenant()
    const db = appDb(url('opos_app', appPassword), { max: 1 })
    try {
      await expect(
        db.transaction(async (tx) => {
          await setTenantContext(tx, tenant.id)
          await tx.execute(sql.raw(bound))
          await new Promise((resolve) => setTimeout(resolve, idleMs))
          await tx.execute(sql`select pg_sleep(1)`)
        }),
      ).rejects.toThrow()
      const [row] = await db.execute<{ tenant_id: string | null }>(
        sql`select nullif(current_setting('app.tenant_id', true), '') as tenant_id`,
      )
      expect(row).toEqual({ tenant_id: null })
    } finally {
      await db.$client.end()
    }
  })

  it('sends no limit from the migration pool', async () => {
    for (const limit of limits) {
      expect(await sourceOf('postgres', limit), limit).not.toBe('client')
    }
  })
})

// A statement with parameters that is not prepared is described first and run on the answer: two
// round trips, and nothing travels behind it meanwhile. Prepared, it stays on its connection and
// runs in one.
describe('prepared statements', () => {
  /** How many statements whose text holds `marker` the pool's one connection keeps prepared. */
  const preparedWith = async (db: ReturnType<typeof appDb>, marker: string) => {
    const [row] = await db.execute<{ kept: number }>(
      sql`select count(*)::int as kept from pg_prepared_statements where statement like ${`%${marker}%`}`,
    )
    return row!.kept
  }

  const withPool = async (run: (db: ReturnType<typeof appDb>) => Promise<void>) => {
    const db = appDb(url('opos_app', appPassword), { max: 1 })
    try {
      await run(db)
    } finally {
      await db.$client.end()
    }
  }

  it('keeps a statement with parameters prepared on its connection, once', () =>
    withPool(async (db) => {
      await db.execute(sql`select ${1}::int as kept_outside`)
      await db.execute(sql`select ${2}::int as kept_outside`)

      expect(await preparedWith(db, 'as kept_outside')).toBe(1)
    }))

  it('keeps the statements of a transaction prepared too', () =>
    withPool(async (db) => {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select ${1}::int as kept_inside`)
      })

      expect(await preparedWith(db, 'as kept_inside')).toBe(1)
    }))

  it('keeps the statements of a savepoint prepared, and the transaction usable after it fails', () =>
    withPool(async (db) => {
      await db.transaction(async (tx) => {
        await tx.transaction((inner) => inner.execute(sql`select ${1}::int as kept_nested`))
        await expect(
          tx.transaction(async (inner) => {
            await inner.execute(sql`select ${1}::int as kept_nested`)
            throw new Error('rolled back')
          }),
        ).rejects.toThrow('rolled back')
        await tx.execute(sql`select ${2}::int as kept_nested`)
      })

      expect(await preparedWith(db, 'as kept_nested')).toBe(1)
    }))

  it('answers statements issued together each with its own rows, run in the order issued', () =>
    withPool(async (db) => {
      const tenant = await createTenant()
      // The read needs the context the statement before it sets: row security refuses it else.
      // Twice: the first time each statement is still prepared, alone.
      for (const time of ['first', 'second']) {
        const [, rows] = await db.transaction((tx) =>
          Promise.all([
            setTenantContext(tx, tenant.id),
            tx.execute<{ id: string }>(sql`select id from tenants where slug = ${tenant.slug}`),
          ]),
        )
        expect(rows, time).toEqual([{ id: tenant.id }])
      }
    }))

  it('leaves a statement sent with no list of parameters as it was sent', () =>
    withPool(async (db) => {
      expect(await db.$client.unsafe('select 1 as one')).toEqual([{ one: 1 }])
    }))

  const withParameters = (count: number, name: string) =>
    sql`select array[${sql.join(
      Array.from({ length: count }, (_, i) => sql`${i}::int`),
      sql`, `,
    )}] as ${sql.raw(name)}`

  it('prepares a statement with as many parameters as the bound', () =>
    withPool(async (db) => {
      await db.execute(withParameters(MAX_PREPARED_PARAMETERS, 'kept_at_bound'))

      expect(await preparedWith(db, 'as kept_at_bound')).toBe(1)
    }))

  it('prepares no statement with more parameters than the bound, in a transaction either', () =>
    withPool(async (db) => {
      await db.execute(withParameters(MAX_PREPARED_PARAMETERS + 1, 'kept_never'))
      await db.transaction((tx) =>
        tx.execute(withParameters(MAX_PREPARED_PARAMETERS + 1, 'kept_never')),
      )

      expect(await preparedWith(db, 'as kept_never')).toBe(0)
    }))
})
