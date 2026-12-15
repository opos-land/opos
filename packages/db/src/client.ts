import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

export type Database = PostgresJsDatabase<typeof schema> & { $client: postgres.Sql }

export interface ConnectionOptions {
  max?: number
}

/**
 * How long a runtime session may let a statement, an idle transaction and a whole transaction hold
 * a connection. `pnpm db:roles` writes them as settings of the runtime roles, so a
 * session has them from its first query, through a pooler too; past a bound Postgres cancels the
 * statement or ends the session.
 */
export const RUNTIME_TIMEOUTS = {
  statement_timeout: '15s',
  idle_in_transaction_session_timeout: '15s',
  transaction_timeout: '30s',
}

type Scoped = (sql: postgres.TransactionSql) => unknown

/**
 * Whether postgres.js writes a value the same whatever type the server gives its parameter: a
 * string, a number and a bigint as their text, a boolean and bytes by the type it infers from
 * them. An array, a date or an object it writes by the type the server describes.
 */
const writtenAlike = (value: unknown) =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'bigint' ||
  typeof value === 'boolean' ||
  value instanceof Uint8Array

/**
 * How many statements this process has sent described first, and the text of the last. The tests
 * hold the API's at none: such a statement costs a round trip more, and the statements issued
 * behind it on its connection wait for it.
 */
export const describedFirst: { count: number; last: string | undefined } = {
  count: 0,
  last: undefined,
}

/**
 * The client with every statement Drizzle sends in one round trip. Drizzle hands a statement to
 * postgres.js through `unsafe`, which has the server describe a statement with parameters first and
 * sends the values on the answer: two round trips, and nothing is sent behind it meanwhile. Sent
 * with `describe: false` (patches/postgres@3.4.10.patch), the statement, its values and its run go
 * at once: one round trip from its first run, and the statements issued without waiting between
 * them travel together (docs/ARCHITECTURE.md, API conventions). The server parses and plans it on
 * every run, as it did before, and nothing of it stays on the connection. A statement holding a
 * value postgres.js writes by the server's type is still described first. A transaction and a
 * savepoint hand on a client of their own, which sends the same way.
 */
function oneTrip<Client extends postgres.Sql | postgres.TransactionSql>(client: Client): Client {
  return new Proxy(client, {
    get(target, key) {
      if (key === 'unsafe') {
        return (query: string, ...rest: unknown[]) => {
          const [parameters, options] = rest
          // Sent with no list of parameters, as Drizzle never does: as it was sent.
          if (!Array.isArray(parameters)) {
            return (target.unsafe as (...args: unknown[]) => unknown)(query, ...rest)
          }
          if (!parameters.every(writtenAlike)) {
            describedFirst.count += 1
            describedFirst.last = query
            return (target.unsafe as (...args: unknown[]) => unknown)(query, ...rest)
          }
          return target.unsafe(query, parameters as never[], {
            ...(options as postgres.UnsafeQueryOptions | undefined),
            describe: false,
          })
        }
      }
      if (key === 'begin' || key === 'savepoint') {
        const open = Reflect.get(target, key) as (...args: unknown[]) => unknown
        return (...args: unknown[]) => {
          const scoped = args.pop() as Scoped
          return open(...args, (sql: postgres.TransactionSql) => scoped(oneTrip(sql)))
        }
      }
      return Reflect.get(target, key) as unknown
    },
  })
}

function connect(url: string, applicationName: string, options: ConnectionOptions): Database {
  const client = postgres(url, {
    max: options.max ?? 10,
    connection: { application_name: applicationName },
    onnotice: () => {},
    // No statement is kept on a connection, those postgres.js sends itself neither: a
    // migration would leave a kept statement stale
    // (docs/adr/0178-send-every-statement-drizzle-sends-in-one-round-trip.md).
    prepare: false,
  })
  return drizzle({ client: oneTrip(client), schema, casing: 'snake_case' })
}

export const appDb = (url: string, options: ConnectionOptions = {}) =>
  connect(url, 'opos-app', options)

export const globalDb = (url: string, options: ConnectionOptions = {}) =>
  connect(url, 'opos-app-global', options)

/** The pool of opos_admin, which the admin routes alone use. */
export const adminDb = (url: string, options: ConnectionOptions = {}) =>
  connect(url, 'opos-admin', options)

export const migrationDb = (url: string, options: ConnectionOptions = {}) =>
  connect(url, 'opos-migration', { max: 1, ...options })
