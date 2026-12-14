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

/**
 * A statement with more parameters than this is sent unprepared. Its text mostly changes with its
 * input, a list of ids or the rows of an insert, so each length would be a statement of its own
 * that its connection keeps until it closes.
 */
export const MAX_PREPARED_PARAMETERS = 100

type Scoped = (sql: postgres.TransactionSql) => unknown

/**
 * The client with every statement Drizzle sends prepared. Drizzle hands a statement to postgres.js
 * through `unsafe`, which prepares nothing unless asked: a statement with parameters is then
 * described first and run on the answer, two round trips to the database, and nothing is sent
 * behind it meanwhile. Prepared, it is kept on its connection, runs in one round trip from its
 * second time there, and the statements issued without waiting between them travel together
 * (docs/ARCHITECTURE.md, API conventions). A transaction and a savepoint hand on a client of
 * their own, which prepares the same way.
 */
function preparing<Client extends postgres.Sql | postgres.TransactionSql>(client: Client): Client {
  return new Proxy(client, {
    get(target, key) {
      if (key === 'unsafe') {
        return (query: string, ...rest: unknown[]) => {
          const [parameters, options] = rest
          // Sent with no list of parameters, as Drizzle never does: as it was sent.
          if (!Array.isArray(parameters)) {
            return (target.unsafe as (...args: unknown[]) => unknown)(query, ...rest)
          }
          return target.unsafe(query, parameters as never[], {
            ...(options as postgres.UnsafeQueryOptions | undefined),
            prepare: parameters.length <= MAX_PREPARED_PARAMETERS,
          })
        }
      }
      if (key === 'begin' || key === 'savepoint') {
        const open = Reflect.get(target, key) as (...args: unknown[]) => unknown
        return (...args: unknown[]) => {
          const scoped = args.pop() as Scoped
          return open(...args, (sql: postgres.TransactionSql) => scoped(preparing(sql)))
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
  })
  return drizzle({ client: preparing(client), schema, casing: 'snake_case' })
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
