import { randomUUID } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import { type AdminStatistics } from '@opos/contract'
import { migrationDb, migrationUrl, type Transaction } from '@opos/db'
import { sql, TransactionRollbackError } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type AdminDbService } from '../src/modules/admin/admin-db.service'
import { AdminStatisticsDb } from '../src/modules/admin/admin-statistics.db'
import { createApp } from './app'
import { adminAccount, adminHeaders, closeAdminDb, sessionToken } from './admins'
import { deleteCreatedAccounts } from './auth'
import {
  addEdition,
  addLogo,
  addOrder,
  closeTenantDb,
  deleteCreatedTenants,
  openShop,
  suspend,
  tenantWithHead,
} from './tenants'

// The statistics of the platform (docs/specs/0035-platform-statistics.md). Who may read them is
// tested with every admin route, in admin.test.ts.

let app: NestExpressApplication
let token: string
const db = migrationDb(migrationUrl())

beforeAll(async () => {
  app = await createApp()
  token = await sessionToken((await adminAccount()).id)
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await closeAdminDb()
  await db.$client.end()
  await app.close()
})

const read = async () => {
  const res = await request(app.getHttpServer()).get('/admin/statistics').set(adminHeaders(token))
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body as AdminStatistics
}

/**
 * The statistics before and after a change made in a transaction that is then rolled back. The
 * numbers are those of the whole platform and the other tests write beside this one: the
 * transaction reads one snapshot, so nothing but its own change tells the two apart.
 */
async function around(change: (tx: Transaction) => Promise<unknown>, now?: Date) {
  let read: { before: AdminStatistics; after: AdminStatistics } | undefined
  await db
    .transaction(
      async (tx) => {
        const statistics = new AdminStatisticsDb({ connection: tx } as unknown as AdminDbService)
        const before = await statistics.statistics(now)
        await change(tx)
        read = { before, after: await statistics.statistics(now) }
        tx.rollback()
      },
      { isolationLevel: 'repeatable read' },
    )
    .catch((error: unknown) => {
      if (!(error instanceof TransactionRollbackError)) throw error
    })
  return read!
}

/** By how much each number of a group changed, those that did not left out. */
const changed = (before: Record<string, number>, after: Record<string, number>) =>
  Object.fromEntries(
    Object.keys(after)
      .map((key) => [key, after[key]! - before[key]!] as const)
      .filter(([, by]) => by !== 0),
  )

/** An account as Supabase Auth writes its user, created at `createdAt`. */
async function addAccount(
  tx: Transaction,
  { confirmed = true, createdAt }: { confirmed?: boolean; createdAt?: string } = {},
) {
  const id = randomUUID()
  await tx.execute(sql`
    insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
    values (${id}, ${`statistics-${id}@example.test`},
      ${confirmed ? sql`now()` : sql`null`}, '{}'::jsonb)
  `)
  if (createdAt) {
    await tx.execute(sql`update accounts set created_at = ${createdAt} where id = ${id}`)
  }
  return id
}

const daysAgo = (days: number, seconds = 0) =>
  new Date(Date.now() - days * 86_400_000 - seconds * 1000).toISOString()

describe('GET /admin/statistics', () => {
  it('answers the numbers and the tenants, and nothing of what they sell', async () => {
    const tenant = await tenantWithHead()
    const editionId = await addEdition(tenant.id, { isPublished: true, name: 'A telling name' })
    await openShop(tenant.id, editionId)
    await addLogo(tenant.id)
    await addOrder(tenant.id, editionId)

    const answer = await read()

    expect(Object.keys(answer).sort()).toEqual(
      ['accounts', 'editions', 'months', 'tenantRows', 'tenants', 'waiting'].sort(),
    )
    expect(answer.tenantRows.find((row) => row.id === tenant.id)).toEqual({
      id: tenant.id,
      name: `Tenant ${tenant.slug}`,
      timezone: 'Europe/Warsaw',
      suspended: false,
      stage: 'open-shop',
      nearestEdition: {
        startsAt: new Date('2027-06-01').toISOString(),
        endsAt: new Date('2027-06-03').toISOString(),
        isPublished: true,
      },
      fileBytes: 10,
    })
    expect(JSON.stringify(answer)).not.toContain('A telling name')
    expect(JSON.stringify(answer)).not.toContain(tenant.head.email)
  })

  it('shows a tenant with no edition and a suspended one', async () => {
    const [bare, off] = await Promise.all([tenantWithHead(), tenantWithHead()])
    await suspend(off.id)

    const { tenantRows } = await read()

    expect(tenantRows.find((row) => row.id === bare.id)).toMatchObject({
      suspended: false,
      stage: 'no-edition',
      nearestEdition: null,
      fileBytes: 0,
    })
    expect(tenantRows.find((row) => row.id === off.id)).toMatchObject({ suspended: true })
  })
})

describe('the numbers of tenants and editions', () => {
  it('follow a tenant from its first edition to its open shop, and let a suspended one go', async () => {
    const tenant = await tenantWithHead()
    const insert = (tx: Transaction, isPublished: boolean) =>
      tx.execute(sql`
        insert into editions (tenant_id, slug, name, starts_at, ends_at, is_published)
        values (${tenant.id}, '2099', '2099', '2099-06-01', '2099-06-03', ${isPublished})
      `)
    const open = (tx: Transaction) =>
      tx.execute(sql`
        insert into edition_shops (tenant_id, edition_id, opened_at)
        select tenant_id, id, now() from editions where tenant_id = ${tenant.id}
      `)

    const draft = await around((tx) => insert(tx, false))
    expect(changed(draft.before.tenants, draft.after.tenants)).toEqual({ withEdition: 1 })
    expect(changed(draft.before.editions, draft.after.editions)).toEqual({ unpublished: 1 })

    const hidden = await around(async (tx) => {
      await insert(tx, false)
      await open(tx)
    })
    expect(changed(hidden.before.tenants, hidden.after.tenants)).toEqual({ withEdition: 1 })

    const selling = await around(async (tx) => {
      await insert(tx, true)
      await open(tx)
    })
    expect(changed(selling.before.tenants, selling.after.tenants)).toEqual({
      withEdition: 1,
      withPublishedEdition: 1,
      withOpenShop: 1,
    })
    expect(changed(selling.before.editions, selling.after.editions)).toEqual({ coming: 1 })

    const off = await around(async (tx) => {
      await insert(tx, true)
      await tx.execute(sql`update tenants set suspended_at = now() where id = ${tenant.id}`)
    })
    expect(changed(off.before.tenants, off.after.tenants)).toEqual({ active: -1, suspended: 1 })
    expect(changed(off.before.editions, off.after.editions)).toEqual({})
  })
})

describe('the numbers of accounts', () => {
  it('count the unconfirmed ones apart, and nothing else of them', async () => {
    const { before, after } = await around((tx) => addAccount(tx, { confirmed: false }))

    expect(changed(before.accounts, after.accounts)).toEqual({ unconfirmed: 1 })
    expect(after.months).toEqual(before.months)
  })

  it('tell the last 30 days from the 30 before and from what is older', async () => {
    const { before, after } = await around(async (tx) => {
      await addAccount(tx)
      await addAccount(tx, { createdAt: daysAgo(31) })
      await addAccount(tx, { createdAt: daysAgo(59) })
      await addAccount(tx, { createdAt: daysAgo(61) })
    })

    expect(changed(before.accounts, after.accounts)).toEqual({
      confirmed: 4,
      recent: 1,
      recentBefore: 2,
    })
  })

  it('count two-factor authentication and a published profile', async () => {
    const { before, after } = await around(async (tx) => {
      const [secured, shown, hidden] = [
        await addAccount(tx),
        await addAccount(tx),
        await addAccount(tx),
      ]
      await tx.execute(sql`
        insert into auth.mfa_factors
          (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
        values (${randomUUID()}, ${secured}, 'Authenticator', 'totp', 'verified', now(), now(),
          'JBSWY3DPEHPK3PXP')
      `)
      await tx.execute(sql`
        insert into account_profiles (account_id, published_at)
        values (${shown}, now()), (${hidden}, null)
      `)
    })

    expect(changed(before.accounts, after.accounts)).toEqual({
      confirmed: 3,
      recent: 3,
      twoFactor: 1,
      publishedProfiles: 1,
    })
  })

  // Midnight in Warsaw is 23:00 UTC in winter and 22:00 in summer.
  it('put an account in the month of Polish time, for the last twelve of them', async () => {
    const { before, after } = await around(async (tx) => {
      await addAccount(tx, { createdAt: '2098-03-31T21:59:59Z' })
      await addAccount(tx, { createdAt: '2098-03-31T22:00:00Z' })
      await addAccount(tx, { createdAt: '2098-12-31T22:59:59Z' })
      await addAccount(tx, { createdAt: '2098-12-31T23:00:00Z' })
    }, new Date('2099-03-15T12:00:00Z'))

    expect(before.months.every(({ accounts }) => accounts === 0)).toBe(true)
    expect(after.months).toHaveLength(12)
    expect(after.months.filter(({ accounts }) => accounts > 0)).toEqual([
      { month: '2098-04', accounts: 1 },
      { month: '2098-12', accounts: 1 },
      { month: '2099-01', accounts: 1 },
    ])
  })
})

describe('what waits for an admin', () => {
  it('is the open reports with the oldest of them, and the reviews asked for', async () => {
    const oldest = '2020-01-02T03:04:05.000Z'
    const { before, after } = await around(async (tx) => {
      const [reported, asking, silent] = [
        await addAccount(tx),
        await addAccount(tx),
        await addAccount(tx),
      ]
      await tx.execute(sql`
        insert into account_profiles
          (account_id, taken_down_at, taken_down_reason, taken_down_after_report, review_requested_at)
        values (${reported}, null, null, null, null), (${asking}, now(), 'spam', false, now()),
          (${silent}, now(), 'spam', false, null)
      `)
      await tx.execute(sql`
        insert into profile_reports (account_id, reason, created_at, closed_at)
        values (${reported}, 'spam', ${oldest}, null), (${reported}, 'spam', now(), null),
          (${reported}, 'spam', '2019-01-01', now())
      `)
    })

    expect(after.waiting.openReports - before.waiting.openReports).toBe(2)
    expect(after.waiting.oldestOpenReportAt).toBe(oldest)
    expect(after.waiting.reviewRequests - before.waiting.reviewRequests).toBe(1)
  })
})
