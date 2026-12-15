import { sql } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { appDb } from '../src/client'
import { appPassword, migrator, unique, url } from './db'

// A session the server ends in the middle of a transaction, as the runtime roles' timeouts do
// (RUNTIME_TIMEOUTS of src/client.ts), fails that transaction alone: nothing escapes the process,
// nothing the transaction writes afterwards is stored, and the pool goes on with a new session
// (docs/adr/0177-carry-a-patch-of-postgres-js-pinned-to-an-exact-version.md).

// A test bounds its sessions to 300, which Postgres reads as milliseconds.
const appUrl = url('opos_app', appPassword)
const schema = `postgres_session_${unique()}`

beforeAll(async () => {
  await migrator`create schema ${migrator(schema)}`
  await migrator`create table ${migrator(schema)}.writes (id int primary key)`
  await migrator`grant usage on schema ${migrator(schema)} to opos_app`
  await migrator`grant select, insert on ${migrator(schema)}.writes to opos_app`
})

afterAll(async () => {
  await migrator`drop schema ${migrator(schema)} cascade`
})

const escaped: unknown[] = []
const record = (error: unknown) => void escaped.push(error)

beforeEach(async () => {
  escaped.length = 0
  process.on('uncaughtException', record)
  process.on('unhandledRejection', record)
  await migrator`truncate ${migrator(schema)}.writes`
})

afterEach(() => {
  process.off('uncaughtException', record)
  process.off('unhandledRejection', record)
})

/** Ends a pool at once, so that a connection left broken cannot hold a test past its assertions. */
const close = (client: postgres.Sql) => client.end({ timeout: 1 })

/** Long enough for what a closed connection leaves on a timer to run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 200))

const stored = async () =>
  (await migrator<{ id: number }[]>`select id from ${migrator(schema)}.writes order by id`).map(
    (row) => row.id,
  )

describe('a transaction whose session the server ends while its statement runs', () => {
  it('rejects, and nothing escapes the process', async () => {
    const client = postgres(appUrl, {
      max: 1,
      onnotice: () => {},
      connection: { transaction_timeout: 300 },
    })
    try {
      await expect(client.begin((tx) => tx`select pg_sleep(2)`)).rejects.toThrow()
      await settle()

      expect(escaped).toEqual([])
      expect(await client`select 1 as one`).toEqual([{ one: 1 }])
    } finally {
      await close(client)
    }
  })

  it('rejects through the client of the API, and nothing escapes the process', async () => {
    const db = appDb(appUrl, { max: 1 })
    try {
      await db.execute(sql`set transaction_timeout = '300ms'`)
      await expect(
        db.transaction(async (tx) => {
          await tx.execute(sql`select pg_sleep(2)`)
        }),
      ).rejects.toThrow()
      await settle()

      expect(escaped).toEqual([])
      expect(await db.execute(sql`select 1 as one`)).toEqual([{ one: 1 }])
    } finally {
      await close(db.$client)
    }
  })
})

describe('a transaction whose idle session the server ends', () => {
  it('refuses what it writes afterwards on the reconnected connection, and stores nothing', async () => {
    const client = postgres(appUrl, {
      max: 1,
      onnotice: () => {},
      connection: { idle_in_transaction_session_timeout: 300 },
    })
    const resumed = Promise.withResolvers<void>()
    const late = Promise.withResolvers<string>()
    try {
      const transaction = client.begin(async (tx) => {
        await tx`insert into ${tx(schema)}.writes values (1)`
        await resumed.promise
        late.resolve(
          await tx`insert into ${tx(schema)}.writes values (2)`.then(
            () => 'written',
            () => 'refused',
          ),
        )
      })
      await expect(transaction).rejects.toThrow()
      // Another statement takes the pool's one connection, which opens a new session
      expect(await client`select 1 as one`).toEqual([{ one: 1 }])
      resumed.resolve()

      expect(await late.promise).toBe('refused')
      await settle()
      expect(escaped).toEqual([])
      expect(await stored()).toEqual([])
    } finally {
      await close(client)
    }
  })

  it('refuses what it writes afterwards through the client of the API, and stores nothing', async () => {
    const db = appDb(appUrl, { max: 1 })
    const resumed = Promise.withResolvers<void>()
    const late = Promise.withResolvers<string>()
    try {
      const transaction = db.transaction(async (tx) => {
        await tx.execute(sql`set local idle_in_transaction_session_timeout = '300ms'`)
        await tx.execute(sql`insert into ${sql.identifier(schema)}.writes values (1)`)
        await resumed.promise
        late.resolve(
          await tx.execute(sql`insert into ${sql.identifier(schema)}.writes values (2)`).then(
            () => 'written',
            () => 'refused',
          ),
        )
      })
      await expect(transaction).rejects.toThrow()
      expect(await db.execute(sql`select 1 as one`)).toEqual([{ one: 1 }])
      resumed.resolve()

      expect(await late.promise).toBe('refused')
      await settle()
      expect(escaped).toEqual([])
      expect(await stored()).toEqual([])
    } finally {
      await close(db.$client)
    }
  })
})

describe('the first statement on a connection whose session the server ended', () => {
  it('takes no error of the session that ended', async () => {
    const client = postgres(appUrl, {
      max: 1,
      onnotice: () => {},
      connection: { transaction_timeout: 300 },
    })
    try {
      await expect(client`select pg_sleep(2)`).rejects.toThrow()

      expect(await client`select 1 as one`).toEqual([{ one: 1 }])
    } finally {
      await close(client)
    }
  })
})

// A connection reserved for a session-level lock, as the file sweep of the API holds one
describe('a reserved connection whose session the server ends', () => {
  it('refuses its later statements, goes back to the pool, and nothing escapes the process', async () => {
    const ended = Promise.withResolvers<void>()
    const client = postgres(appUrl, {
      max: 1,
      onnotice: () => {},
      onclose: () => ended.resolve(),
      connection: { idle_session_timeout: 300 },
    })
    try {
      const reserved = await client.reserve()
      await reserved`select 1`
      await ended.promise

      const late = reserved`select 1`.then(
        () => 'answered',
        () => 'refused',
      )
      await settle()
      expect(escaped).toEqual([])
      expect(await late).toBe('refused')

      reserved.release()
      const next = client`select 1 as one`.execute()
      await settle()
      expect(escaped).toEqual([])
      expect(await next).toEqual([{ one: 1 }])
    } finally {
      await close(client)
    }
  })
})
