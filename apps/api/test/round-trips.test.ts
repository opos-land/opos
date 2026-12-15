import { type NestExpressApplication } from '@nestjs/platform-express'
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
  it('a tenant read: 8 with its one statement', async () => {
    // The account, the tenant by its slug, BEGIN, the tenant context, the suspension, the
    // membership, the handler's statement, COMMIT.
    expect(await proxy.roundTrips(() => as(tenant.head).get('/probe/editions'))).toBe(8)
  })

  it('an edition read: 8, the edition access in place of a statement of the handler', async () => {
    expect(await proxy.roundTrips(() => as(org).get(`/probe/editions/${edition}`))).toBe(8)
  })

  it('an edition write: 17, checked in a transaction of its own and again under the lock', async () => {
    // The account and the tenant, then the check (BEGIN, context, suspension, membership, edition
    // access, COMMIT), then the write's own transaction, the same with the three statements of
    // the tenant's write lock.
    expect(await proxy.roundTrips(() => as(org).put(`/probe/editions/${edition}`))).toBe(17)
  })

  it('a transaction opened for a tenant found by its slug: 7 with its one statement', async () => {
    // The account and the tenant, then BEGIN, the tenant context, the suspension, the handler's
    // statement, COMMIT.
    expect(await proxy.roundTrips(() => as(org).get(`/probe/with-tenant/${tenant.slug}`))).toBe(7)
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
})
