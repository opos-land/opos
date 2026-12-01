import { randomUUID } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { deleteCreatedAccounts, session, testEmail } from './auth'
import {
  addEdition,
  addEditionAccess,
  addHead,
  addOrg,
  closeTenantDb,
  countHeads,
  deleteCreatedTenants,
  holdOpen,
  type Member,
  member,
  sleep,
  tenantWithHead,
} from './tenants'

let app: NestExpressApplication
let a: Awaited<ReturnType<typeof tenantWithHead>>
let b: Awaited<ReturnType<typeof tenantWithHead>>
let nobody: Member
let reader: Member
let writer: Member
let target: Member
let targetId: string
let writerId: string
let editionA: string
let editionB: string
let lapsed: Member
let foreignMemberId: string

const later = new Date(Date.now() + 30 * 24 * 3600 * 1000)

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
  ;[a, b] = await Promise.all([tenantWithHead(), tenantWithHead()])
  ;[nobody, reader, writer, target] = await Promise.all([member(), member(), member(), member()])
  await addOrg(a.id, nobody)
  await addOrg(a.id, reader, { settings: 'read' })
  writerId = await addOrg(a.id, writer, { settings: 'write' })
  targetId = await addOrg(a.id, target)
  ;[editionA, editionB] = await Promise.all([addEdition(a.id), addEdition(b.id)])
  lapsed = await member()
  await addOrg(a.id, lapsed, { settings: 'write', expired: true })
  foreignMemberId = await addOrg(b.id, await member())
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

const call = (who: Member, method: Method, path: string, body?: object, slug = a.slug) => {
  const agent = request(app.getHttpServer())
  const req = agent[method](path).use(session(who.token)).set('X-Tenant-Slug', slug)
  return body ? req.send(body) : req
}

const slug = () => randomUUID().slice(0, 8)
const window = { startsAt: '2027-06-01T09:00:00Z', endsAt: '2027-06-03T18:00:00Z' }

describe('permission matrix (settings)', () => {
  const none = {
    programAccess: 'none',
    websiteContentAccess: 'none',
    editionPageAccess: 'none',
    ticketsAccess: 'none',
  }
  // Each allowed call is harmless to the shared fixtures and answers exactly `allowed`.
  const endpoints: {
    name: string
    needs: 'read' | 'write'
    allowed: number
    run: (who: Member, slug?: string) => request.Test
  }[] = [
    {
      name: 'GET members',
      needs: 'read',
      allowed: 200,
      run: (w, t) => call(w, 'get', '/tenants/current/members', undefined, t),
    },
    {
      name: 'GET edition members',
      needs: 'read',
      allowed: 200,
      run: (w, t) => call(w, 'get', `/editions/${editionA}/members`, undefined, t),
    },
    {
      name: 'PATCH tenant',
      needs: 'write',
      allowed: 200,
      run: (w, t) => call(w, 'patch', '/tenants/current', {}, t),
    },
    {
      name: 'POST member',
      needs: 'write',
      allowed: 409,
      run: (w, t) => call(w, 'post', '/tenants/current/members', { email: target.email }, t),
    },
    {
      name: 'PATCH member',
      needs: 'write',
      allowed: 200,
      run: (w, t) => call(w, 'patch', `/tenants/current/members/${targetId}`, {}, t),
    },
    {
      name: 'DELETE member',
      needs: 'write',
      allowed: 404,
      run: (w, t) => call(w, 'delete', `/tenants/current/members/${randomUUID()}`, undefined, t),
    },
    {
      name: 'POST edition',
      needs: 'write',
      allowed: 201,
      run: (w, t) => call(w, 'post', '/editions', { slug: slug(), name: 'Matrix', ...window }, t),
    },
    {
      name: 'PATCH edition',
      needs: 'write',
      allowed: 200,
      run: (w, t) => call(w, 'patch', `/editions/${editionA}`, {}, t),
    },
    {
      name: 'DELETE edition',
      needs: 'write',
      allowed: 404,
      run: (w, t) => call(w, 'delete', `/editions/${randomUUID()}`, undefined, t),
    },
    {
      name: 'POST activate',
      needs: 'write',
      allowed: 404,
      run: (w, t) => call(w, 'post', `/editions/${randomUUID()}/activate`, undefined, t),
    },
    {
      name: 'PUT edition member',
      needs: 'write',
      allowed: 200,
      run: (w, t) => call(w, 'put', `/editions/${editionA}/members/${targetId}`, none, t),
    },
    {
      name: 'DELETE edition member',
      needs: 'write',
      allowed: 404,
      run: (w, t) =>
        call(w, 'delete', `/editions/${editionA}/members/${randomUUID()}`, undefined, t),
    },
  ]

  const holders = () =>
    [
      ['none', nobody],
      ['read', reader],
      ['write', writer],
      ['head', a.head],
    ] as const

  it.each(endpoints)('$name needs settings=$needs', async ({ needs, allowed, run }) => {
    for (const [held, who] of holders()) {
      const ok = held === 'head' || held === 'write' || (held === 'read' && needs === 'read')
      const res = await run(who)
      if (ok) expect(res.status, held).toBe(allowed)
      else expect(res.body, held).toMatchObject({ code: 'permission.denied' })
    }
  })

  it.each(endpoints)(
    '$name refuses an expired org and a head of another tenant',
    async ({ run }) => {
      expect((await run(lapsed)).status).toBe(403)
      expect((await run(b.head, a.slug)).status).toBe(403)
    },
  )

  it('lets any member read the tenant and its editions', async () => {
    await call(nobody, 'get', '/tenants/current').expect(200)
    await call(nobody, 'get', '/editions').expect(200)
    await call(nobody, 'get', `/editions/${editionA}`).expect(200)
  })
})

describe('tenant isolation by path id', () => {
  const none = {
    programAccess: 'none',
    websiteContentAccess: 'none',
    editionPageAccess: 'none',
    ticketsAccess: 'none',
  }

  it("answers 404 for another tenant's member and edition on every route", async () => {
    const calls = [
      call(a.head, 'patch', `/tenants/current/members/${foreignMemberId}`, {
        settingsAccess: 'read',
      }),
      call(a.head, 'delete', `/tenants/current/members/${foreignMemberId}`),
      call(a.head, 'get', `/editions/${editionB}`),
      call(a.head, 'patch', `/editions/${editionB}`, { name: 'Taken over' }),
      call(a.head, 'delete', `/editions/${editionB}`),
      call(a.head, 'post', `/editions/${editionB}/activate`),
      call(a.head, 'get', `/editions/${editionB}/members`),
      call(a.head, 'put', `/editions/${editionB}/members/${targetId}`, none),
      call(a.head, 'put', `/editions/${editionA}/members/${foreignMemberId}`, none),
      call(a.head, 'delete', `/editions/${editionB}/members/${targetId}`),
      call(a.head, 'post', '/tenants/current/members', {
        email: testEmail(),
        editions: [{ editionId: editionB, ...none }],
      }),
    ]
    const statuses = (await Promise.all(calls)).map((res) => res.status)
    expect(statuses).toEqual(calls.map(() => 404))
  })

  it('answers 404 for a membership id that is not a uuid', async () => {
    const calls = [
      call(a.head, 'patch', '/tenants/current/members/not-a-uuid', { settingsAccess: 'read' }),
      call(a.head, 'delete', '/tenants/current/members/not-a-uuid'),
      call(writer, 'delete', '/tenants/current/members/not-a-uuid'),
      call(a.head, 'put', `/editions/${editionA}/members/not-a-uuid`, none),
      call(a.head, 'delete', `/editions/${editionA}/members/not-a-uuid`),
    ]
    const responses = await Promise.all(calls)
    expect(responses.map((res) => res.status)).toEqual(calls.map(() => 404))
    expect(responses[0]!.body).toMatchObject({ code: 'request.not-found' })
  })
})

describe('anti-escalation', () => {
  const patch = (who: Member, id: string, body: object) =>
    call(who, 'patch', `/tenants/current/members/${id}`, body)

  it('refuses the own membership', async () => {
    const res = await patch(writer, writerId, { brandingAccess: 'none' }).expect(403)
    expect(res.body).toMatchObject({ code: 'member.self' })
  })

  it('leaves heads to heads', async () => {
    const [head] = (await call(a.head, 'get', '/tenants/current/members')).body as {
      id: string
      role: string
    }[]
    expect(head).toMatchObject({ role: 'head' })
    const res = await patch(writer, head!.id, { settingsAccess: 'none' }).expect(403)
    expect(res.body).toMatchObject({ code: 'member.head-only' })
  })

  it('caps an org at their own permissions', async () => {
    expect((await patch(writer, targetId, { shopConfigAccess: 'read' })).body).toMatchObject({
      code: 'member.above-own',
    })
    expect((await patch(writer, targetId, { role: 'head' })).body).toMatchObject({
      code: 'member.above-own',
    })
    await patch(writer, targetId, { settingsAccess: 'read' }).expect(200)
  })

  it('refuses an expiry that does not parse', async () => {
    const res = await patch(writer, targetId, { expiresAt: '2099-01-01T00:00:00+99:00' })
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'expiresAt' } })
  })

  it('removes a member with 204 and no body', async () => {
    const leaving = await member()
    const id = await addOrg(a.id, leaving)

    const res = await call(writer, 'delete', `/tenants/current/members/${id}`)
    expect(res.status).toBe(204)
    expect(res.text).toBe('')
    await call(leaving, 'get', '/tenants/current').expect(403)
  })

  it('refuses removing oneself and an org removing a head', async () => {
    expect(
      (await call(writer, 'delete', `/tenants/current/members/${writerId}`)).body,
    ).toMatchObject({
      code: 'member.self',
    })
    const members = (await call(a.head, 'get', '/tenants/current/members')).body as {
      id: string
      role: string
    }[]
    const head = members.find((m) => m.role === 'head')!
    expect(
      (await call(writer, 'delete', `/tenants/current/members/${head.id}`)).body,
    ).toMatchObject({
      code: 'member.head-only',
    })
    expect(
      (await call(writer, 'delete', `/editions/${editionA}/members/${writerId}`)).body,
    ).toMatchObject({ code: 'member.self' })
  })

  it("keeps an expiring org's grants within its own access", async () => {
    const [temp, lasting] = await Promise.all([member(), member()])
    const tempId = await addOrg(a.id, temp, { settings: 'write', expiresAt: later })
    await addEditionAccess(a.id, tempId, editionA, { program: 'write' })
    const lastingId = await addOrg(a.id, lasting, { settings: 'read' })
    await addEditionAccess(a.id, lastingId, editionA, { program: 'read' })
    const program = (programAccess: string) => ({
      programAccess,
      websiteContentAccess: 'none',
      editionPageAccess: 'none',
      ticketsAccess: 'none',
    })
    const editionPath = `/editions/${editionA}/members/${lastingId}`
    const beyond = new Date(later.getTime() + 24 * 3600 * 1000).toISOString()
    const sooner = new Date(Date.now() + 24 * 3600 * 1000).toISOString()

    // lasting never expires: temp raises none of their permissions and extends no one past `later`.
    expect((await patch(temp, lastingId, { settingsAccess: 'write' })).body).toMatchObject({
      code: 'member.outlives-own',
    })
    expect((await call(temp, 'put', editionPath, program('write'))).body).toMatchObject({
      code: 'member.outlives-own',
    })
    await patch(temp, lastingId, { settingsAccess: 'none' }).expect(200)
    await call(temp, 'put', editionPath, program('none')).expect(200)
    await patch(temp, lastingId, { expiresAt: beyond }).expect(200)
    expect((await patch(temp, lastingId, { expiresAt: null })).body).toMatchObject({
      code: 'member.expiry-after-own',
    })

    // Shortened below `later`, lasting may receive what temp holds, but no longer access.
    await patch(temp, lastingId, { expiresAt: sooner }).expect(200)
    await patch(temp, lastingId, { settingsAccess: 'read' }).expect(200)
    await call(temp, 'put', editionPath, program('read')).expect(200)
    expect((await patch(temp, lastingId, { expiresAt: beyond })).body).toMatchObject({
      code: 'member.expiry-after-own',
    })
  })

  it('lets an org shorten the access of a member who holds more, but not extend it', async () => {
    const strong = await member()
    const strongId = await addOrg(a.id, strong)
    // The writer holds settings=write but branding=none; the member gets branding=read.
    await patch(a.head, strongId, { brandingAccess: 'read' }).expect(200)
    const sooner = new Date(Date.now() + 24 * 3600 * 1000).toISOString()

    await patch(writer, strongId, { expiresAt: later.toISOString() }).expect(200)
    await patch(writer, strongId, { expiresAt: sooner }).expect(200)
    for (const expiresAt of [later.toISOString(), null]) {
      expect((await patch(writer, strongId, { expiresAt })).body).toMatchObject({
        code: 'member.above-own',
      })
    }
  })

  it('lets an org lower a permission it does not hold, but not raise it again', async () => {
    const strong = await member()
    const strongId = await addOrg(a.id, strong)
    // The writer holds branding=none.
    await patch(a.head, strongId, { brandingAccess: 'write' }).expect(200)

    await patch(writer, strongId, { brandingAccess: 'read' }).expect(200)
    expect((await patch(writer, strongId, { brandingAccess: 'write' })).body).toMatchObject({
      code: 'member.above-own',
    })
  })

  it('refuses an org reviving a member who holds more than the org', async () => {
    const strong = await member()
    const strongId = await addOrg(a.id, strong, { settings: 'write', expired: true })
    // The writer holds settings=write but branding=none; give the lapsed member branding=read.
    await patch(a.head, strongId, { brandingAccess: 'read' }).expect(200)

    for (const expiresAt of [null, later.toISOString()]) {
      expect((await patch(writer, strongId, { expiresAt })).body).toMatchObject({
        code: 'member.above-own',
      })
    }
    await call(strong, 'get', '/tenants/current').expect(403)

    await patch(a.head, strongId, { expiresAt: null }).expect(200)
    await call(strong, 'get', '/tenants/current').expect(200)
  })

  it('refuses an org reviving a member who holds more in an edition', async () => {
    const holder = await member()
    const holderId = await addOrg(a.id, holder, { expired: true })
    await addEditionAccess(a.id, holderId, editionA, { program: 'write' })

    const res = await patch(writer, holderId, { expiresAt: null })
    expect(res.body).toMatchObject({ code: 'member.above-own' })
    await call(holder, 'get', '/tenants/current').expect(403)
  })

  it('restores access when a head extends an expired membership', async () => {
    const lapsed = await member()
    const id = await addOrg(a.id, lapsed, { expired: true })
    await call(lapsed, 'get', '/tenants/current').expect(403)

    await patch(a.head, id, { expiresAt: later.toISOString() }).expect(200)
    await call(lapsed, 'get', '/tenants/current').expect(200)
  })

  it('hands the head role over: promote first, then the new head demotes the old one', async () => {
    const t = await tenantWithHead()
    const next = await member()
    const nextId = await addOrg(t.id, next)
    const members = (await call(t.head, 'get', '/tenants/current/members', undefined, t.slug))
      .body as { id: string; role: string }[]
    const oldHeadId = members.find((m) => m.role === 'head')!.id

    await call(
      t.head,
      'patch',
      `/tenants/current/members/${nextId}`,
      { role: 'head' },
      t.slug,
    ).expect(200)
    await call(
      next,
      'patch',
      `/tenants/current/members/${oldHeadId}`,
      { role: 'org' },
      t.slug,
    ).expect(200)
    await call(t.head, 'get', '/tenants/current/members', undefined, t.slug).expect(403)
  })
})

describe('promotion to head', () => {
  it('answers 400 when a head sets an expiry on another head, and 200 to an empty PATCH', async () => {
    const t = await tenantWithHead()
    const other = await member()
    const otherId = await addOrg(t.id, other)
    const path = `/tenants/current/members/${otherId}`
    await call(t.head, 'patch', path, { role: 'head' }, t.slug).expect(200)

    const res = await call(t.head, 'patch', path, { expiresAt: later.toISOString() }, t.slug)
    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'expiresAt' } })
    await call(t.head, 'patch', path, {}, t.slug).expect(200)
  })

  it('drops edition access on promotion, so a later demotion does not restore it', async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id)
    const promoted = await member()
    const id = await addOrg(t.id, promoted)
    await addEditionAccess(t.id, id, edition, { program: 'write' })
    const path = `/tenants/current/members/${id}`

    await call(t.head, 'patch', path, { role: 'head' }, t.slug).expect(200)
    await call(t.head, 'patch', path, { role: 'org' }, t.slug).expect(200)

    const list = (await call(t.head, 'get', `/editions/${edition}/members`, undefined, t.slug))
      .body as { tenantMembershipId: string }[]
    expect(list.map((m) => m.tenantMembershipId)).not.toContain(id)
  })

  it('resets tenant-level permissions on promotion, so a later demotion does not restore them', async () => {
    const t = await tenantWithHead()
    const promoted = await member()
    const id = await addOrg(t.id, promoted, { settings: 'write' })
    const path = `/tenants/current/members/${id}`

    await call(t.head, 'patch', path, { role: 'head', shopConfigAccess: 'write' }, t.slug).expect(
      200,
    )
    const res = await call(t.head, 'patch', path, { role: 'org' }, t.slug).expect(200)

    expect(res.body).toMatchObject({
      role: 'org',
      settingsAccess: 'none',
      brandingAccess: 'none',
      shopConfigAccess: 'none',
    })
  })

  it('keeps tenant-level permissions of a head at none, so a later demotion does not grant them', async () => {
    const t = await tenantWithHead()
    const promoted = await member()
    const id = await addOrg(t.id, promoted)
    const path = `/tenants/current/members/${id}`
    await call(t.head, 'patch', path, { role: 'head' }, t.slug).expect(200)

    const head = await call(
      t.head,
      'patch',
      path,
      { settingsAccess: 'write', brandingAccess: 'read', shopConfigAccess: 'write' },
      t.slug,
    ).expect(200)
    const res = await call(t.head, 'patch', path, { role: 'org' }, t.slug).expect(200)

    const none = { settingsAccess: 'none', brandingAccess: 'none', shopConfigAccess: 'none' }
    expect(head.body).toMatchObject({ role: 'head', ...none })
    expect(res.body).toMatchObject({ role: 'org', ...none })
  })

  it('applies tenant-level permissions sent with a demotion', async () => {
    const t = await tenantWithHead()
    const promoted = await member()
    const id = await addOrg(t.id, promoted)
    const path = `/tenants/current/members/${id}`
    await call(t.head, 'patch', path, { role: 'head' }, t.slug).expect(200)

    const res = await call(
      t.head,
      'patch',
      path,
      { role: 'org', brandingAccess: 'read' },
      t.slug,
    ).expect(200)

    expect(res.body).toMatchObject({
      role: 'org',
      settingsAccess: 'none',
      brandingAccess: 'read',
      shopConfigAccess: 'none',
    })
  })
})

// Each test holds a row lock from outside, so the requests really overlap.
describe('concurrency', () => {
  it('re-checks the target after waiting: an org cannot delete a member promoted meanwhile', async () => {
    const t = await tenantWithHead()
    const [org, promoted] = await Promise.all([member(), member()])
    await addOrg(t.id, org, { settings: 'write' })
    const promotedId = await addOrg(t.id, promoted)
    const commit = await holdOpen(
      (sql) => sql`update tenant_memberships set role = 'head' where id = ${promotedId}`,
    )

    const pending = call(
      org,
      'delete',
      `/tenants/current/members/${promotedId}`,
      undefined,
      t.slug,
    ).then((res) => res)
    await sleep(300)
    await commit()

    expect((await pending).body).toMatchObject({ code: 'member.head-only' })
    const members = (await call(t.head, 'get', '/tenants/current/members', undefined, t.slug))
      .body as { id: string }[]
    expect(members.map((m) => m.id)).toContain(promotedId)
  })

  it('serves concurrent requests of two tenants each from its own tenant', async () => {
    const [x, y] = await Promise.all([tenantWithHead(), tenantWithHead()])
    const [editionX, editionY] = await Promise.all([addEdition(x.id), addEdition(y.id)])

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        i % 2 === 0
          ? call(x.head, 'get', '/editions', undefined, x.slug).then((res) => ['x', res] as const)
          : call(y.head, 'get', '/editions', undefined, y.slug).then((res) => ['y', res] as const),
      ),
    )

    for (const [tenant, res] of responses) {
      expect(res.status).toBe(200)
      expect((res.body as { id: string }[]).map((e) => e.id)).toEqual([
        tenant === 'x' ? editionX : editionY,
      ])
    }
  })

  it('serialises two activations, leaving exactly one active edition', async () => {
    const t = await tenantWithHead()
    const [x, y] = await Promise.all([addEdition(t.id), addEdition(t.id)])
    const commit = await holdOpen((sql) => sql`select 1 from editions where id = ${y} for update`)

    const first = call(t.head, 'post', `/editions/${y}/activate`, undefined, t.slug).then((r) => r)
    await sleep(300)
    const second = call(t.head, 'post', `/editions/${x}/activate`, undefined, t.slug).then((r) => r)
    await sleep(300)
    await commit()

    expect([(await first).status, (await second).status]).toEqual([200, 200])
    const all = (await call(t.head, 'get', '/editions', undefined, t.slug)).body as {
      isActive: boolean
    }[]
    expect(all.filter((e) => e.isActive)).toHaveLength(1)
  })

  it('answers 404 to an edition delete that waited for a concurrent delete', async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id)
    const commit = await holdOpen((sql) => sql`delete from editions where id = ${edition}`)

    const pending = call(t.head, 'delete', `/editions/${edition}`, undefined, t.slug).then(
      (res) => res,
    )
    await sleep(300)
    await commit()

    expect((await pending).status).toBe(404)
  })

  it('answers 404 to an edition access change that waited for the edition to be deleted', async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id)
    const orgId = await addOrg(t.id, await member())
    const commit = await holdOpen((sql) => sql`delete from editions where id = ${edition}`)

    const body = {
      programAccess: 'write',
      websiteContentAccess: 'none',
      editionPageAccess: 'none',
      ticketsAccess: 'none',
    }
    const pending = call(t.head, 'put', `/editions/${edition}/members/${orgId}`, body, t.slug).then(
      (res) => res,
    )
    await sleep(300)
    await commit()

    expect((await pending).status).toBe(404)
  })

  it('keeps a head when two heads demote each other at once', async () => {
    const t = await tenantWithHead()
    const second = await member()
    const secondId = await addOrg(t.id, second)
    await call(
      t.head,
      'patch',
      `/tenants/current/members/${secondId}`,
      { role: 'head' },
      t.slug,
    ).expect(200)
    const members = (await call(t.head, 'get', '/tenants/current/members', undefined, t.slug))
      .body as { id: string; role: string }[]
    const firstId = members.find((m) => m.role === 'head' && m.id !== secondId)!.id

    const results = await Promise.all([
      call(t.head, 'patch', `/tenants/current/members/${secondId}`, { role: 'org' }, t.slug),
      call(second, 'patch', `/tenants/current/members/${firstId}`, { role: 'org' }, t.slug),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 403])
    expect(await countHeads(t.id)).toBe(1)
  })
})

describe('tenant settings', () => {
  it('changes the name and refuses a slug and an unknown time zone', async () => {
    const res = await call(a.head, 'patch', '/tenants/current', { name: 'Renamed' }).expect(200)
    expect(res.body).toMatchObject({ name: 'Renamed', slug: a.slug })

    // The slug changes only through the admin's script.
    expect(
      (await call(a.head, 'patch', '/tenants/current', { slug: 'renamed-tenant' })).body,
    ).toMatchObject({ code: 'request.invalid', params: { field: 'slug' } })
    expect(
      (await call(a.head, 'patch', '/tenants/current', { timezone: 'Mars/Olympus' })).body,
    ).toMatchObject({ code: 'request.invalid', params: { field: 'timezone' } })
  })
})

describe('editions', () => {
  it('creates an inactive, unpublished edition and refuses a taken slug or a bad window', async () => {
    const s = slug()
    const res = await call(a.head, 'post', '/editions', { slug: s, name: 'New', ...window }).expect(
      201,
    )
    expect(res.body).toMatchObject({ slug: s, isActive: false, isPublished: false })

    expect(
      (await call(a.head, 'post', '/editions', { slug: s, name: 'Again', ...window })).body,
    ).toMatchObject({ code: 'edition.slug-taken' })
    expect(
      (
        await call(a.head, 'post', '/editions', {
          slug: slug(),
          name: 'Backwards',
          startsAt: window.endsAt,
          endsAt: window.startsAt,
        })
      ).body,
    ).toMatchObject({ code: 'request.invalid', params: { field: 'endsAt' } })
    expect(
      (
        await call(a.head, 'post', '/editions', {
          slug: slug(),
          name: 'Offset',
          ...window,
          startsAt: '2027-06-01T09:00:00+99:00',
        })
      ).body,
    ).toMatchObject({ code: 'request.invalid', params: { field: 'startsAt' } })
  })

  it('switches the active edition and refuses to delete it', async () => {
    const first = (
      await call(a.head, 'post', '/editions', { slug: slug(), name: 'One', ...window })
    ).body as { id: string }
    const second = (
      await call(a.head, 'post', '/editions', { slug: slug(), name: 'Two', ...window })
    ).body as { id: string }

    await call(a.head, 'post', `/editions/${first.id}/activate`).expect(200)
    await call(a.head, 'post', `/editions/${second.id}/activate`).expect(200)
    const all = (await call(a.head, 'get', '/editions')).body as { id: string; isActive: boolean }[]
    expect(all.filter((e) => e.isActive).map((e) => e.id)).toEqual([second.id])

    expect((await call(a.head, 'delete', `/editions/${second.id}`)).body).toMatchObject({
      code: 'edition.active',
    })
    await call(a.head, 'delete', `/editions/${first.id}`).expect(204)
  })

  it('creates an edition with its venue, and with none when it gives none', async () => {
    const venue = { venueName: 'Congress Hall', venueAddress: '1 Main St', venueCity: 'Poznań' }
    const withVenue = await call(a.head, 'post', '/editions', {
      slug: slug(),
      name: 'Placed',
      ...window,
      ...venue,
    }).expect(201)
    expect(withVenue.body).toMatchObject(venue)

    const without = await call(a.head, 'post', '/editions', {
      slug: slug(),
      name: 'Nowhere yet',
      ...window,
    }).expect(201)
    expect(without.body).toMatchObject({ venueName: null, venueAddress: null, venueCity: null })
  })

  it('sets the venue of an edition, trims it and clears a part of it with null', async () => {
    const { id } = (
      await call(a.head, 'post', '/editions', { slug: slug(), name: 'Moving', ...window })
    ).body as { id: string }

    const set = await call(a.head, 'patch', `/editions/${id}`, {
      venueName: '  Congress Hall ',
      venueAddress: '1 Main St',
      venueCity: 'Poznań',
    }).expect(200)
    expect(set.body).toMatchObject({
      venueName: 'Congress Hall',
      venueAddress: '1 Main St',
      venueCity: 'Poznań',
    })

    const cleared = await call(a.head, 'patch', `/editions/${id}`, { venueAddress: null }).expect(
      200,
    )
    expect(cleared.body).toMatchObject({
      venueName: 'Congress Hall',
      venueAddress: null,
      venueCity: 'Poznań',
    })
    expect((await call(a.head, 'get', `/editions/${id}`)).body).toMatchObject({
      venueName: 'Congress Hall',
      venueAddress: null,
      venueCity: 'Poznań',
    })
  })

  it.each([
    ['an empty name', { venueName: '' }, 'venueName'],
    ['a name of spaces', { venueName: '   ' }, 'venueName'],
    ['a name over 200 characters', { venueName: 'n'.repeat(201) }, 'venueName'],
    ['an address over 300 characters', { venueAddress: 'a'.repeat(301) }, 'venueAddress'],
    ['a city over 100 characters', { venueCity: 'c'.repeat(101) }, 'venueCity'],
  ])('refuses a venue with %s', async (_, body, field) => {
    const res = await call(a.head, 'patch', `/editions/${editionA}`, body)

    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field } })
  })

  it('creates an edition with the point of its venue, and with none when it gives none', async () => {
    const point = { venueLatitude: 52.4064, venueLongitude: 16.9252 }
    const placed = await call(a.head, 'post', '/editions', {
      slug: slug(),
      name: 'On the map',
      ...window,
      ...point,
    }).expect(201)
    expect(placed.body).toMatchObject(point)

    const without = await call(a.head, 'post', '/editions', {
      slug: slug(),
      name: 'Off the map',
      ...window,
    }).expect(201)
    expect(without.body).toMatchObject({ venueLatitude: null, venueLongitude: null })
  })

  it("sets the point of an edition's venue, keeps it through another change and clears it with two nulls", async () => {
    const { id } = (
      await call(a.head, 'post', '/editions', { slug: slug(), name: 'Pinned', ...window })
    ).body as { id: string }
    const point = { venueLatitude: -33.8688, venueLongitude: 151.2093 }

    const set = await call(a.head, 'patch', `/editions/${id}`, point).expect(200)
    expect(set.body).toMatchObject(point)

    const renamed = await call(a.head, 'patch', `/editions/${id}`, { venueCity: 'Sydney' }).expect(
      200,
    )
    expect(renamed.body).toMatchObject({ ...point, venueCity: 'Sydney' })

    const none = { venueLatitude: null, venueLongitude: null }
    const cleared = await call(a.head, 'patch', `/editions/${id}`, none).expect(200)
    expect(cleared.body).toMatchObject({ ...none, venueCity: 'Sydney' })
    expect((await call(a.head, 'get', `/editions/${id}`)).body).toMatchObject(none)
  })

  it.each([
    ['a latitude north of the pole', { venueLatitude: 90.1, venueLongitude: 0 }, 'venueLatitude'],
    ['a latitude south of the pole', { venueLatitude: -90.1, venueLongitude: 0 }, 'venueLatitude'],
    ['a longitude east of 180', { venueLatitude: 0, venueLongitude: 180.1 }, 'venueLongitude'],
    ['a longitude west of -180', { venueLatitude: 0, venueLongitude: -180.1 }, 'venueLongitude'],
    ['a latitude as text', { venueLatitude: '52.4064', venueLongitude: 16.9252 }, 'venueLatitude'],
    ['a latitude and no longitude', { venueLatitude: 52.4064 }, 'venueLongitude'],
    ['a longitude and no latitude', { venueLongitude: 16.9252 }, 'venueLatitude'],
    [
      'a latitude beside a cleared longitude',
      { venueLatitude: 52.4064, venueLongitude: null },
      'venueLongitude',
    ],
    [
      'a cleared latitude beside a longitude',
      { venueLatitude: null, venueLongitude: 16.9252 },
      'venueLatitude',
    ],
    ['a cleared latitude alone', { venueLatitude: null }, 'venueLongitude'],
  ])('refuses the point of a venue with %s', async (_, body, field) => {
    const res = await call(a.head, 'patch', `/editions/${editionA}`, body)

    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field } })
  })

  it('refuses a new edition with half a point', async () => {
    const res = await call(a.head, 'post', '/editions', {
      slug: slug(),
      name: 'Half placed',
      ...window,
      venueLatitude: 52.4064,
    })

    expect(res.status).toBe(400)
    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field: 'venueLongitude' } })
  })

  it('publishes an edition', async () => {
    const res = await call(a.head, 'patch', `/editions/${editionA}`, { isPublished: true }).expect(
      200,
    )
    expect(res.body).toMatchObject({ isPublished: true })
  })

  it("answers 404 for another tenant's edition", async () => {
    await call(a.head, 'get', `/editions/${editionB}`).expect(404)
    await call(a.head, 'patch', `/editions/${editionB}`, { name: 'Taken over' }).expect(404)
  })
})

describe('edition members', () => {
  const none = {
    programAccess: 'none',
    websiteContentAccess: 'none',
    editionPageAccess: 'none',
    ticketsAccess: 'none',
  }

  it('grants an org access to an edition and shows it in their memberships', async () => {
    await call(a.head, 'put', `/editions/${editionA}/members/${targetId}`, {
      ...none,
      programAccess: 'write',
    }).expect(200)

    const list = (await call(a.head, 'get', `/editions/${editionA}/members`)).body as {
      tenantMembershipId: string
    }[]
    expect(list.map((m) => m.tenantMembershipId)).toContain(targetId)
    const own = (await call(target, 'get', '/me/memberships')).body as {
      editions: { editionId: string; programAccess: string }[]
    }[]
    expect(own[0]!.editions).toContainEqual(
      expect.objectContaining({ editionId: editionA, programAccess: 'write' }),
    )

    await call(a.head, 'delete', `/editions/${editionA}/members/${targetId}`).expect(204)
  })

  // docs/specs/0018-edition-partners.md, R1: partners is a permission of the edition level.
  it('grants an org the partners of an edition and shows them in the lists', async () => {
    await call(a.head, 'put', `/editions/${editionA}/members/${targetId}`, {
      ...none,
      editionPageAccess: 'write',
    }).expect(200)

    const list = (await call(a.head, 'get', `/editions/${editionA}/members`)).body as {
      tenantMembershipId: string
      editionPageAccess: string
    }[]
    expect(list.find((m) => m.tenantMembershipId === targetId)).toMatchObject({
      editionPageAccess: 'write',
      programAccess: 'none',
    })
    const own = (await call(target, 'get', '/me/memberships')).body as {
      editions: { editionId: string; editionPageAccess: string }[]
    }[]
    expect(own[0]!.editions).toContainEqual(
      expect.objectContaining({ editionId: editionA, editionPageAccess: 'write' }),
    )

    await call(a.head, 'delete', `/editions/${editionA}/members/${targetId}`).expect(204)
  })

  it('refuses an edition access that leaves the partners out', async () => {
    const res = await call(a.head, 'put', `/editions/${editionA}/members/${targetId}`, {
      programAccess: 'read',
      websiteContentAccess: 'none',
      ticketsAccess: 'none',
    })
    expect(res.status).toBe(400)
  })

  it('refuses a head as a target and caps an org at their own edition access', async () => {
    const members = (await call(a.head, 'get', '/tenants/current/members')).body as {
      id: string
      role: string
    }[]
    const head = members.find((m) => m.role === 'head')!
    expect(
      (await call(writer, 'put', `/editions/${editionA}/members/${head.id}`, none)).body,
    ).toMatchObject({ code: 'member.head-only' })

    expect(
      (
        await call(writer, 'put', `/editions/${editionA}/members/${targetId}`, {
          ...none,
          programAccess: 'read',
        })
      ).body,
    ).toMatchObject({ code: 'member.above-own' })
    await addEditionAccess(a.id, writerId, editionA, { program: 'read' })
    await call(writer, 'put', `/editions/${editionA}/members/${targetId}`, {
      ...none,
      programAccess: 'read',
    }).expect(200)
  })

  it('answers 409 member.is-head when a head targets the edition row of another head', async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id)
    const other = await member()
    await addHead(t.id, other)
    const members = (await call(t.head, 'get', '/tenants/current/members', undefined, t.slug))
      .body as { id: string; account: { id: string } }[]
    const otherId = members.find((m) => m.account.id === other.id)!.id

    for (const res of [
      await call(t.head, 'put', `/editions/${edition}/members/${otherId}`, none, t.slug),
      await call(t.head, 'delete', `/editions/${edition}/members/${otherId}`, undefined, t.slug),
    ]) {
      expect(res.status).toBe(409)
      expect(res.body).toMatchObject({ code: 'member.is-head' })
    }
  })

  it("refuses an org removing a head's edition row", async () => {
    const members = (await call(a.head, 'get', '/tenants/current/members')).body as {
      id: string
      role: string
    }[]
    const head = members.find((m) => m.role === 'head')!
    const res = await call(writer, 'delete', `/editions/${editionA}/members/${head.id}`)
    expect(res.status).toBe(403)
    expect(res.body).toMatchObject({ code: 'member.head-only' })
  })

  it('refuses an org changing or removing its own edition row', async () => {
    for (const res of [
      await call(writer, 'put', `/editions/${editionA}/members/${writerId}`, none),
      await call(writer, 'delete', `/editions/${editionA}/members/${writerId}`),
    ]) {
      expect(res.status).toBe(403)
      expect(res.body).toMatchObject({ code: 'member.self' })
    }
  })

  it('lets an org change one edition permission of a member who holds more elsewhere', async () => {
    const t = await tenantWithHead()
    const edition = await addEdition(t.id)
    const [actor, held] = await Promise.all([member(), member()])
    const actorId = await addOrg(t.id, actor, { settings: 'write' })
    await addEditionAccess(t.id, actorId, edition, { program: 'write' })
    const heldId = await addOrg(t.id, held)
    await addEditionAccess(t.id, heldId, edition, { tickets: 'write' })

    const body = { ...none, programAccess: 'write', ticketsAccess: 'write' }
    await call(actor, 'put', `/editions/${edition}/members/${heldId}`, body, t.slug).expect(200)
  })
})

// docs/specs/0017-public-name.md, F4: the panel shows how a member stands to everyone, beside the
// first and the last name.
describe('the public name in the panel', () => {
  it('lists a member of the tenant and of an edition with the public name', async () => {
    const named = await member()
    await request(app.getHttpServer())
      .patch('/me')
      .use(session(named.token))
      .send({ firstName: 'Kasia', lastName: 'Mazur', publicName: 'Mazurek' })
      .expect(200)
    const namedId = await addOrg(a.id, named)
    await call(a.head, 'put', `/editions/${editionA}/members/${namedId}`, {
      programAccess: 'read',
      websiteContentAccess: 'none',
      editionPageAccess: 'none',
      ticketsAccess: 'none',
    }).expect(200)
    const expected = {
      id: named.id,
      email: named.email,
      firstName: 'Kasia',
      lastName: 'Mazur',
      publicName: 'Mazurek',
    }

    const members = (await call(a.head, 'get', '/tenants/current/members').expect(200)).body as {
      account: { id: string }
    }[]
    expect(members.find((listed) => listed.account.id === named.id)?.account).toEqual(expected)
    const editionMembers = (await call(a.head, 'get', `/editions/${editionA}/members`).expect(200))
      .body as { account: { id: string } }[]
    expect(editionMembers.find((listed) => listed.account.id === named.id)?.account).toEqual(
      expected,
    )
  })
})
