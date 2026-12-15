import { type AddressInfo, connect, createServer, type Server, Socket } from 'node:net'
import { eq, sql } from 'drizzle-orm'
import { integer, pgTable, text } from 'drizzle-orm/pg-core'
import { afterAll, describe, expect, it, vi } from 'vitest'
import {
  adminDb,
  appDb,
  describedFirst,
  globalDb,
  migrationDb,
  RUNTIME_TIMEOUTS,
} from '../src/client'
import { migrationUrl } from '../src/migration-url'
import { tenants } from '../src/schema'
import { setTenantContext } from '../src/rls'
import { adminPassword, appGlobalPassword, appPassword, createTenant, url } from './db'
import { flightCounter } from './flights'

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

// A statement with parameters that postgres.js has the server describe first costs two round
// trips, and nothing travels behind it meanwhile. Sent with describe: false
// (patches/postgres@3.4.10.patch), it costs one from its first run, and none is kept on a
// connection, where a migration would leave it stale.
describe('statements in one round trip', () => {
  type Pool = ReturnType<typeof appDb>

  /** How many statements the pool's one connection keeps prepared. */
  const kept = async (db: Pool) => {
    const [row] = await db.execute<{ kept: number }>(
      sql`select count(*)::int as kept from pg_prepared_statements`,
    )
    return row!.kept
  }

  /** A pool of one connection, opened before `run` so that a count holds its statements alone. */
  const withPool = async (
    run: (db: Pool) => Promise<void>,
    target = url('opos_app', appPassword),
    make = appDb,
  ) => {
    const db = make(target, { max: 1 })
    try {
      await db.$client`select 1`
      await run(db)
    } finally {
      // At once: a statement left waiting would hold the test past its failed assertion.
      await db.$client.end({ timeout: 1 })
    }
  }

  /** The same pool, through a proxy that counts its round trips. */
  const counted = async (
    run: (db: Pool, count: (step: () => Promise<unknown>) => Promise<number>) => Promise<void>,
    target = url('opos_app', appPassword),
    make = appDb,
  ) => {
    const counter = await flightCounter(target)
    try {
      await withPool((db) => run(db, (step) => counter.count(step)), counter.url, make)
    } finally {
      await counter.close()
    }
  }

  it('keeps no statement on its connection, in a transaction, a savepoint or outside one', () =>
    withPool(async (db) => {
      await db.execute(sql`select ${1}::int as kept_outside`)
      await db.transaction(async (tx) => {
        await tx.execute(sql`select ${1}::int as kept_inside`)
        await tx.transaction((inner) => inner.execute(sql`select ${1}::int as kept_nested`))
        await expect(
          tx.transaction(async (inner) => {
            await inner.execute(sql`select ${1}::int as kept_nested`)
            throw new Error('rolled back')
          }),
        ).rejects.toThrow('rolled back')
        // The transaction stays usable after its savepoint failed.
        await tx.execute(sql`select ${2}::int as kept_nested`)
      })

      expect(await kept(db)).toBe(0)
    }))

  it('sends a statement with parameters in one round trip from its first run', () =>
    counted(async (db, count) => {
      expect(await count(() => db.execute(sql`select ${1}::int as first`))).toBe(1)
      expect(await count(() => db.execute(sql`select ${2}::int as first`))).toBe(1)
    }))

  it('sends a statement in a savepoint in one round trip', () =>
    counted(async (db, count) => {
      await db.transaction((tx) =>
        tx.transaction(async (inner) => {
          expect(await count(() => inner.execute(sql`select ${1}::int as nested`))).toBe(1)
        }),
      )
    }))

  it('sends the statements of a transaction issued together in one round trip, the first time', async () => {
    const tenant = await createTenant()
    await counted(async (db, count) => {
      const trips = await count(() =>
        db.transaction((tx) =>
          Promise.all([
            setTenantContext(tx, tenant.id),
            tx.execute(sql`select id from tenants where slug = ${tenant.slug}`),
            tx.execute(sql`select ${tenant.id}::uuid as again`),
          ]),
        ),
      )
      // BEGIN, the three together, COMMIT.
      expect(trips).toBe(3)
    })
  })

  it('answers statements issued together each with its own rows, run in the order issued', async () => {
    const tenant = await createTenant()
    await withPool(async (db) => {
      // The read needs the context the statement before it sets: row security refuses it else.
      const [, rows] = await db.transaction((tx) =>
        Promise.all([
          setTenantContext(tx, tenant.id),
          tx.execute<{ id: string }>(sql`select id from tenants where slug = ${tenant.slug}`),
        ]),
      )
      expect(rows).toEqual([{ id: tenant.id }])

      const values = ['a', 'b', 'c', 'd']
      const answers = await Promise.all(
        values.map((value) => db.execute<{ value: string }>(sql`select ${value} as value`)),
      )
      expect(answers).toEqual(values.map((value) => [{ value }]))
    })
  })

  // Rows of 2 parameters each, more than the 100 a prepared statement used to be bound to.
  const testRows = pgTable('client_test_rows', {
    id: integer().primaryKey(),
    name: text().notNull(),
  })

  it('sends an insert of more than 100 parameters in one round trip', () =>
    counted(
      async (db, count) => {
        await db.execute(
          sql`create temporary table client_test_rows (id int primary key, name text not null)`,
        )
        const values = Array.from({ length: 60 }, (_, id) => ({ id, name: `row ${id}` }))

        expect(await count(() => db.insert(testRows).values(values))).toBe(1)
        expect(await db.select().from(testRows).orderBy(testRows.id)).toEqual(values)
      },
      migrationUrl(),
      migrationDb,
    ))

  // postgres.js writes an array, a date or an object by the type the server gives its parameter.
  it('describes first a statement holding an array, counts it, and answers it', () =>
    counted(async (db, count) => {
      let answer: unknown
      const trips = await count(async () => {
        answer = await db.execute(sql`select ${sql.param(['a', 'b,c'])}::text[] as list`)
      })

      expect(answer).toEqual([{ list: ['a', 'b,c'] }])
      expect(trips).toBe(2)
      expect(describedFirst.last).toBe('select $1::text[] as list')
      const { count: before } = describedFirst
      expect(before).toBeGreaterThan(0)
      // A statement of strings, numbers, booleans and nulls is not counted.
      await db.execute(
        sql`select ${'a'} as text, ${1} as number, ${true} as flag, ${null} as nothing`,
      )
      expect(describedFirst).toEqual({ count: before, last: 'select $1::text[] as list' })
    }))

  it('sends strings, numbers, bigints, booleans, bytes and nulls in one round trip, uncounted', () =>
    counted(async (db, count) => {
      const before = { ...describedFirst }
      let answer: unknown
      const trips = await count(async () => {
        answer = await db.execute(
          sql`select ${'a'} as text, ${1}::int as number, ${2n} as big, ${true} as flag,
            ${new Uint8Array([1, 2])} as bytes, ${null}::text as nothing`,
        )
      })

      expect(trips).toBe(1)
      expect(answer).toEqual([
        { text: 'a', number: 1, big: '2', flag: true, bytes: Buffer.from([1, 2]), nothing: null },
      ])
      expect(describedFirst).toEqual(before)
    }))

  it('leaves a statement sent with no list of parameters as it was sent', () =>
    withPool(async (db) => {
      expect(await db.$client.unsafe('select 1 as one')).toEqual([{ one: 1 }])
    }))

  // postgres.js 3.4.9 rejected the statement running before one that fails to build, and left the
  // connection's later answers to the wrong statements.
  it('rejects a statement that fails to build, and no other statement on its connection', () =>
    withPool(async (db) => {
      // Drizzle sends a query once it is awaited: each is sent here while the one before runs.
      const sent = (
        query: PromiseLike<unknown>,
      ): PromiseLike<{ rows?: unknown; error?: unknown }> =>
        query.then(
          (rows) => ({ rows }),
          (error: unknown) => ({ error }),
        )
      const next = () => new Promise((resolve) => setImmediate(resolve))
      const slow = sent(db.execute(sql`select ${'before'} as value from pg_sleep(0.05)`))
      await next()
      const broken = sent(
        db
          .select({ id: tenants.id })
          .from(tenants)
          .where(eq(tenants.id, undefined as unknown as string)),
      )
      await next()
      const after = sent(db.execute(sql`select ${'after'} as value`))

      expect(await slow).toEqual({ rows: [{ value: 'before' }] })
      expect((await broken).error).toBeInstanceOf(Error)
      expect(await after).toEqual({ rows: [{ value: 'after' }] })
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
