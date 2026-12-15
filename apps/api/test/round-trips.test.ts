import { type NestExpressApplication } from '@nestjs/platform-express'
import { appDb } from '@opos/db'
import { sql } from 'drizzle-orm'
import postgres from 'postgres'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { deleteCreatedAccounts, session } from './auth'
import { ProbeModule } from './probe'
import { countingProxy, POOL_MAX } from './round-trips'
import {
  addEdition,
  addEditionAccess,
  addOrg,
  closeTenantDb,
  deleteCreatedTenants,
  member,
  type Member,
  tenantWithHead,
} from './tenants'

// What a request waits for before and around its handler, in round trips to the database. A
// deployed environment's database is tens of milliseconds away, so each one is felt: a change
// that adds one fails here and says so on purpose, and test/setup.ts fails a statement sent
// described first, which costs one more wherever it runs.

let app: NestExpressApplication
let proxy: Awaited<ReturnType<typeof countingProxy>>
let tenant: Awaited<ReturnType<typeof tenantWithHead>>
let edition: string
let org: Member

beforeAll(async () => {
  proxy = await countingProxy()
  app = await createApp(
    {
      DATABASE_URL: proxy.through(process.env.DATABASE_URL!),
      DATABASE_GLOBAL_URL: proxy.through(process.env.DATABASE_GLOBAL_URL!),
      DATABASE_POOL_MAX: POOL_MAX,
    },
    [ProbeModule],
  )
  await app.listen(0, '127.0.0.1')
  tenant = await tenantWithHead()
  edition = await addEdition(tenant.id)
  org = await member()
  const membership = await addOrg(tenant.id, org)
  await addEditionAccess(tenant.id, membership, edition, { program: 'write' })
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
  await proxy.close()
})

const as = (who: Member) => {
  const signed = (test: request.Test) =>
    test.use(session(who.token)).set('X-Tenant-Slug', tenant.slug)
  return {
    get: (path: string) => signed(request(app.getHttpServer()).get(path)).expect(200),
    put: (path: string) => signed(request(app.getHttpServer()).put(path)).send({}).expect(200),
  }
}

describe('the round trips of a request', () => {
  // What opens a tenant transaction does not wait for its own answers: the tenant context, the
  // suspension and, behind a requirement, the write lock, the membership and the edition access
  // travel together, and the server runs them in that order.

  it('a tenant read: 5 with its one statement', async () => {
    // The account beside the tenant by its slug, BEGIN, what opens the transaction, the handler's
    // statement, COMMIT.
    expect(await proxy.roundTrips(() => as(tenant.head).get('/probe/editions'))).toBe(5)
  })

  it('an edition read: 4, the edition access in what opens the transaction', async () => {
    expect(await proxy.roundTrips(() => as(org).get(`/probe/editions/${edition}`))).toBe(4)
  })

  it('an edition write: 8, checked in a transaction of its own and again under the lock', async () => {
    // The account beside the tenant, then the check (BEGIN, what opens it, COMMIT), then the
    // write's own transaction, the same with the tenant's write lock in what opens it. What opens
    // the write's own transaction is too long for one write of postgres.js, and Nagle's algorithm
    // holds its second piece until the first is acknowledged: one round trip more.
    expect(await proxy.roundTrips(() => as(org).put(`/probe/editions/${edition}`))).toBe(8)
  })

  it('a transaction opened for a tenant found by its slug: 6 with its one statement', async () => {
    // The account, the tenant, then BEGIN, what opens the transaction, the handler's statement,
    // COMMIT.
    expect(await proxy.roundTrips(() => as(org).get(`/probe/with-tenant/${tenant.slug}`))).toBe(6)
  })
})

describe('the count itself', () => {
  it('counts statements sent together once, and statements awaited in turn each', async () => {
    const sql = postgres(proxy.through(process.env.DATABASE_URL!), { max: 1, onnotice: () => {} })
    try {
      const one = () => sql`select 1 as one`
      const inTurn = async () => {
        await one()
        await one()
        await one()
      }
      expect(await proxy.roundTrips(inTurn)).toBe(3)
      expect(await proxy.roundTrips(() => Promise.all([one(), one(), one()]))).toBe(1)
    } finally {
      await sql.end()
    }
  })

  it('counts a batch too long for one write once', async () => {
    // postgres.js writes what it holds once that is over a kilobyte, and the rest behind it. The
    // kernel would keep the second write back until the first is acknowledged, were Nagle's
    // algorithm left on: a round trip more for every long batch.
    const db = appDb(proxy.through(process.env.DATABASE_URL!), { max: 1 })
    try {
      const long = 'x'.repeat(60)
      const batch = () =>
        db.transaction((tx) =>
          Promise.all(Array.from({ length: 40 }, () => tx.execute(sql`select ${long}::text`))),
        )
      // BEGIN, the batch, COMMIT.
      expect(await proxy.roundTrips(batch)).toBe(3)
    } finally {
      await db.$client.end()
    }
  })

  it('counts two pools that wait together once, and one after the other each', async () => {
    const pool = () =>
      postgres(proxy.through(process.env.DATABASE_URL!), { max: 1, onnotice: () => {} })
    const [first, second] = [pool(), pool()]
    try {
      const one = (sql: postgres.Sql) => sql`select 1 as one`
      const inTurn = async () => {
        await one(first)
        await one(second)
      }
      expect(await proxy.roundTrips(inTurn)).toBe(2)
      expect(await proxy.roundTrips(() => Promise.all([one(first), one(second)]))).toBe(1)
    } finally {
      await Promise.all([first.end(), second.end()])
    }
  })
})
