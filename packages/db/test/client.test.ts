import { type AddressInfo, connect, createServer, type Server, Socket } from 'node:net'
import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it, vi } from 'vitest'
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

// A statement leaves in one write, and a batch of statements in several once it is long. With
// Nagle's algorithm on, the kernel keeps a later write back until the database acknowledged the
// first, which it does with its answer: one round trip more for every long batch.
describe('the sockets of a pool', () => {
  const appUrl = url('opos_app', appPassword)

  const opening = {
    opos_app: () => appDb(appUrl, { max: 1 }),
    opos_app_global: () => globalDb(url('opos_app_global', appGlobalPassword), { max: 1 }),
    opos_admin: () => adminDb(url('opos_admin', adminPassword), { max: 1 }),
    postgres: () => migrationDb(migrationUrl()),
  }

  it.each(Object.keys(opening) as (keyof typeof opening)[])(
    "opens the socket of %s with Nagle's algorithm off, naming its host",
    async (role) => {
      const noDelay = vi.spyOn(Socket.prototype, 'setNoDelay')
      const db = opening[role]()
      try {
        await db.execute(sql`select 1`)

        const database = new URL(migrationUrl())
        expect(noDelay).toHaveBeenCalledTimes(1)
        expect(noDelay).toHaveBeenCalledWith(true)
        // The host is what postgres.js names to TLS as the server it expects.
        expect(noDelay.mock.contexts[0]).toMatchObject({
          host: database.hostname,
          port: Number(database.port || 5432),
        })
      } finally {
        noDelay.mockRestore()
        await db.$client.end()
      }
    },
  )

  // A pool's sockets connect to one host on its port: a list of hosts or a Unix socket would be
  // connected to the first host alone, again and again.
  it('is refused for a list of hosts or a Unix socket, before anything connects', () => {
    const { host, hostname } = new URL(appUrl)
    const several = appUrl.replace(`@${host}`, `@${hostname}:1,${host}`)
    expect(() => appDb(several)).toThrow(/one host/)

    // A URL with no host takes PGHOST, which may name the directory of a Unix socket.
    vi.stubEnv('PGHOST', '/var/run/postgresql')
    try {
      expect(() => appDb('postgres:///postgres')).toThrow(/one host/)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('fails each statement of a pool whose address the network refuses at once', async () => {
    // An address the kernel refuses as the socket connects, where a port nothing listens on is
    // refused a moment later: the error is there before postgres.js could listen for it, unless
    // the socket connects only once postgres.js has it. Every statement, the first too, opens its
    // connection from a timer, where such an error would otherwise end the process.
    const refused = new URL(appUrl)
    refused.hostname = '255.255.255.255'
    const db = appDb(refused.toString(), { max: 1 })
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        // Refused as the socket connects, whatever code the system gives it: Linux answers
        // ENETUNREACH, macOS EAFNOSUPPORT.
        await expect(db.execute(sql`select 1`)).rejects.toMatchObject({
          cause: { syscall: 'connect' },
        })
      }
    } finally {
      // Nothing is open to wait for.
      await db.$client.end({ timeout: 1 })
    }
  })

  it('fails each statement of a pool whose port cannot be connected to at all', async () => {
    // Node refuses a port out of range by throwing from the connect itself, where any other
    // failure of the connect is raised on the socket: thrown from the microtask the socket
    // connects in, it would end the process and leave the statement waiting. A URL names no such
    // port, but PGPORT does for a URL that names none.
    const noPort = new URL(appUrl)
    noPort.port = ''
    vi.stubEnv('PGPORT', '65536')
    let db: ReturnType<typeof appDb> | undefined
    try {
      db = appDb(noPort.toString(), { max: 1 })
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await expect(db.execute(sql`select 1`)).rejects.toMatchObject({
          cause: { code: 'ERR_SOCKET_BAD_PORT' },
        })
      }
    } finally {
      vi.unstubAllEnvs()
      // Nothing is open to wait for.
      await db?.$client.end({ timeout: 1 })
    }
  })

  it('serves a statement again once the database it could not reach is back', async () => {
    const database = new URL(appUrl)
    /** Hands every connection on to the database. */
    const forwarding = (port: number) =>
      new Promise<Server>((resolve) => {
        const server = createServer((client) => {
          const onward = connect(Number(database.port || 5432), database.hostname)
          client.pipe(onward).pipe(client)
          for (const [socket, other] of [
            [client, onward],
            [onward, client],
          ] as const) {
            socket.on('error', () => other.destroy()).on('close', () => other.destroy())
          }
        }).listen(port, '127.0.0.1', () => resolve(server))
      })
    // A port nothing listens on: taken once, then given back.
    const first = await forwarding(0)
    const { port } = first.address() as AddressInfo
    await new Promise((resolve) => first.close(resolve))
    const through = new URL(appUrl)
    through.hostname = '127.0.0.1'
    through.port = String(port)
    // One connection: a failed attempt that kept it would leave the pool with none.
    const db = appDb(through.toString(), { max: 1 })
    let server: Server | undefined
    try {
      await expect(db.execute(sql`select 1`)).rejects.toMatchObject({
        cause: { code: 'ECONNREFUSED' },
      })
      await expect(db.execute(sql`select 1`)).rejects.toMatchObject({
        cause: { code: 'ECONNREFUSED' },
      })

      server = await forwarding(port)

      expect(await db.execute(sql`select 1 as one`)).toEqual([{ one: 1 }])
    } finally {
      // After a failed assertion the pool may still be trying to connect: not waited for.
      await db.$client.end({ timeout: 1 })
      await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)))
    }
  })
})
