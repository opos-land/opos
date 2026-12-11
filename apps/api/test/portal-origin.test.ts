import { randomUUID } from 'node:crypto'
import { type NestExpressApplication } from '@nestjs/platform-express'
import { contract, type ContractMeta } from '@opos/contract'
import {
  type AnyContractProcedure,
  type AnyContractRouter,
  isContractProcedure,
} from '@orpc/contract'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import {
  bindApi,
  createAccount,
  deleteCreatedAccounts,
  enableMfa,
  originOf,
  signedInAgent,
  TEST_PASSWORD,
  totpCode,
} from './auth'
import { closeTenantDb, deleteCreatedTenants, tenantWithHead } from './tenants'

// The portal and the panel share one session, and the portal's origin reaches only the routes the
// contract marks `portal` (docs/ARCHITECTURE.md, Sessions and sign-in): every other route answers
// it 403 `request.origin-denied`, whoever is signed in. Which routes carry the mark is pinned in
// src/common/http/portal-origin.test.ts.

const procedures = (router: AnyContractRouter, prefix = ''): [string, AnyContractProcedure][] =>
  Object.entries(router).flatMap(([key, value]: [string, AnyContractRouter]) =>
    isContractProcedure(value)
      ? [[`${prefix}${key}`, value] as [string, AnyContractProcedure]]
      : procedures(value, `${prefix}${key}.`),
  )

const isMarked = (procedure: AnyContractProcedure) =>
  (procedure['~orpc'].meta as ContractMeta).portal === true

let app: NestExpressApplication

beforeAll(async () => {
  app = await createApp()
  await app.listen(0, '127.0.0.1')
  bindApi(app.getHttpServer())
})

afterAll(async () => {
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const call = (procedure: AnyContractProcedure, origin: string) => {
  const { method = 'GET', path = '/' } = procedure['~orpc'].route
  const verb = method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete'
  const agent = request(app.getHttpServer())
  return agent[verb](path.replace(/\{[^}]+\}/g, randomUUID()))
    .set('Origin', origin)
    .send({})
}

describe("the portal's origin", () => {
  const all = procedures(contract)

  it.each(all.filter(([, procedure]) => !isMarked(procedure)))(
    '%s answers 403 request.origin-denied',
    async (_, procedure) => {
      const res = await call(procedure, originOf('portal'))

      expect(res.status).toBe(403)
      expect(res.body).toMatchObject({ code: 'request.origin-denied' })
    },
  )

  it.each(all.filter(([, procedure]) => isMarked(procedure)))(
    '%s is not refused for its origin',
    async (_, procedure) => {
      const res = await call(procedure, originOf('portal'))

      expect((res.body as { code?: string }).code).not.toBe('request.origin-denied')
    },
  )

  it.each(all.filter(([, procedure]) => !(procedure['~orpc'].meta as ContractMeta).admin))(
    '%s is not refused to the panel',
    async (_, procedure) => {
      const res = await call(procedure, originOf('panel'))

      expect((res.body as { code?: string }).code).not.toBe('request.origin-denied')
    },
  )
})

describe('the session the portal and the panel share', () => {
  it('opens a route of the panel from the panel and never from the portal', async () => {
    const tenant = await tenantWithHead()
    const browser = await signedInAgent('portal', tenant.head.email)
    const current = (origin: string) =>
      browser.get('/tenants/current').set({ Origin: origin, 'X-Tenant-Slug': tenant.slug })

    const fromPortal = await current(originOf('portal'))
    const fromPanel = await current(originOf('panel'))

    expect(fromPortal.status).toBe(403)
    expect(fromPortal.body).toMatchObject({ code: 'request.origin-denied' })
    expect(fromPanel.status).toBe(200)
    expect(fromPanel.body).toMatchObject({ slug: tenant.slug })
  })

  it('changes nothing of a tenant from the portal, its head signed in', async () => {
    const tenant = await tenantWithHead()
    const browser = await signedInAgent('panel', tenant.head.email)
    const headers = { 'X-Tenant-Slug': tenant.slug }

    const res = await browser
      .patch('/tenants/current')
      .set({ ...headers, Origin: originOf('portal') })
      .send({ name: 'Taken over' })

    expect(res.status).toBe(403)
    expect(res.body).toMatchObject({ code: 'request.origin-denied' })
    const after = await browser.get('/tenants/current').set(headers)
    expect((after.body as { name: string }).name).toBe(`Tenant ${tenant.slug}`)
  })

  it('opens the routes of the portal from both', async () => {
    const tenant = await tenantWithHead()
    const browser = await signedInAgent('panel', tenant.head.email)

    for (const origin of [originOf('portal'), originOf('panel')]) {
      const me = await browser.get('/me').set('Origin', origin)
      const preview = await browser
        .get('/preview/editions')
        .set({ Origin: origin, 'X-Tenant-Slug': tenant.slug })

      expect(me.status, origin).toBe(200)
      expect(me.body, origin).toMatchObject({ email: tenant.head.email })
      expect(preview.status, origin).toBe(200)
    }
  })

  // The routes that change an account's credentials ask for a sign-in younger than 5 minutes, and
  // the token of the shared session says when it was made, not where. A sign-in at the panel must
  // not open them to a page of the portal: it is recent to the portal only when made there.
  describe('and a sign-in made in the panel', () => {
    const reauthenticate = { code: 'session.reauthentication-required' }

    it('is no recent sign-in to the portal: no password, factor or deletion from there', async () => {
      const account = await createAccount()
      const browser = await signedInAgent('panel', account.email)
      const portal = originOf('portal')

      const password = await browser
        .put('/auth/password')
        .set('Origin', portal)
        .send({ password: 'taken-over-123' })
      const factor = await browser.post('/auth/mfa/enroll').set('Origin', portal).send({})
      const deletion = await browser.delete('/me').set('Origin', portal)

      for (const res of [password, factor, deletion]) {
        expect(res.status).toBe(401)
        expect(res.body).toMatchObject(reauthenticate)
      }
      // Nothing changed: the password still signs in, and the account is there.
      await signedInAgent('portal', account.email, TEST_PASSWORD)
    })

    it('is recent to the panel itself', async () => {
      const browser = await signedInAgent('panel', (await createAccount()).email)

      const factor = await browser.post('/auth/mfa/enroll').send({})

      expect(factor.status).toBe(200)
    })

    it('gives way to a sign-in made in the portal, which is recent to both', async () => {
      const account = await createAccount()
      const browser = await signedInAgent('panel', account.email)
      const portal = originOf('portal')

      const again = await browser
        .post('/auth/sign-in')
        .set('Origin', portal)
        .send({ email: account.email, password: TEST_PASSWORD })
      const fromPortal = await browser.post('/auth/mfa/enroll').set('Origin', portal).send({})
      const fromPanel = await browser.put('/auth/password').send({ password: 'another-pass-123' })

      expect(again.status).toBe(200)
      expect(fromPortal.status).toBe(200)
      expect(fromPanel.status).toBe(204)
    })

    it('is not made recent to the portal by a refresh from there', async () => {
      const browser = await signedInAgent('panel', (await createAccount()).email)
      const portal = originOf('portal')

      const refreshed = await browser.post('/auth/refresh').set('Origin', portal)
      const factor = await browser.post('/auth/mfa/enroll').set('Origin', portal).send({})

      expect(refreshed.status).toBe(204)
      expect(factor.status).toBe(401)
      expect(factor.body).toMatchObject(reauthenticate)
    })

    /** The cookies a response sets, as the browser sends them back, by name. */
    const cookiesSet = (res: request.Response) =>
      new Map(
        ((res.headers['set-cookie'] as unknown as string[] | undefined) ?? []).map((cookie) => {
          const pair = cookie.split(';')[0] ?? ''
          return [pair.slice(0, pair.indexOf('=')), pair] as [string, string]
        }),
      )

    // A page of the portal can sign another account in, which records a sign-in made in the
    // portal, while a refresh it sent before brings the org's own session back after it. The
    // record names its session, so it does not stand for the org's.
    it('counts for the session it was made in alone, not for one whose cookies arrive after', async () => {
      const [org, other] = [await createAccount(), await createAccount()]
      const server = app.getHttpServer()
      const portal = originOf('portal')
      const atPanel = await request(server)
        .post('/auth/sign-in')
        .set('Origin', originOf('panel'))
        .send({ email: org.email, password: TEST_PASSWORD })
      const orgs = cookiesSet(atPanel)
      const atPortal = await request(server)
        .post('/auth/sign-in')
        .set('Origin', portal)
        .send({ email: other.email, password: TEST_PASSWORD })
      const refreshed = await request(server)
        .post('/auth/refresh')
        .set('Origin', portal)
        .set('Cookie', [orgs.get('opos_access'), orgs.get('opos_refresh')].join('; '))
      const back = cookiesSet(refreshed)
      expect(atPortal.status).toBe(200)
      expect(refreshed.status).toBe(204)
      // What the browser then holds: the org's pair, and the record of the other's sign-in.
      const held = [
        back.get('opos_access'),
        back.get('opos_refresh'),
        cookiesSet(atPortal).get('opos_signed_in'),
      ].join('; ')
      expect(held).toMatch(/opos_signed_in=portal\./)

      const password = await request(server)
        .put('/auth/password')
        .set('Origin', portal)
        .set('Cookie', held)
        .send({ password: 'taken-over-123' })
      const own = await request(server).get('/me').set('Origin', portal).set('Cookie', held)

      expect(password.status).toBe(401)
      expect(password.body).toMatchObject(reauthenticate)
      // The pair itself is good: the org is signed in, and nothing of it changed.
      expect(own.status).toBe(200)
      expect(own.body).toMatchObject({ email: org.email })
      await signedInAgent('portal', org.email, TEST_PASSWORD)
    })

    it('covers the code of a second factor given in the panel', async () => {
      const account = await createAccount()
      const { secret } = await enableMfa(await signedInAgent('panel', account.email))
      const portal = originOf('portal')
      // The password at the panel leaves the session waiting for its code.
      const browser = request.agent(app.getHttpServer()).set('Origin', originOf('panel'))
      const waiting = await browser
        .post('/auth/sign-in')
        .send({ email: account.email, password: TEST_PASSWORD })
      expect(waiting.body).toMatchObject({ code: 'session.mfa-required' })

      // A code of the next step: Supabase Auth takes a code once.
      const code = await browser.post('/auth/mfa/verify').send({ code: totpCode(secret, 1) })
      const fromPortal = await browser.delete('/auth/mfa').set('Origin', portal)
      const fromPanel = await browser.delete('/auth/mfa')

      expect(code.status).toBe(204)
      expect(fromPortal.status).toBe(401)
      expect(fromPortal.body).toMatchObject(reauthenticate)
      expect(fromPanel.status).toBe(204)
    })

    // The first code of a new factor is a sign-in too, and the newest one of its session.
    it('covers the first code of a factor turned on in the panel after a sign-in in the portal', async () => {
      const account = await createAccount()
      const browser = await signedInAgent('portal', account.email)
      const [portal, panel] = [originOf('portal'), originOf('panel')]

      const enrolled = await browser.post('/auth/mfa/enroll').set('Origin', panel).send({})
      const { factorId, secret } = enrolled.body as { factorId: string; secret: string }
      const enabled = await browser
        .post('/auth/mfa/enable')
        .set('Origin', panel)
        .send({ factorId, code: totpCode(secret) })
      const fromPortal = await browser.delete('/auth/mfa').set('Origin', portal)
      const fromPanel = await browser.delete('/auth/mfa').set('Origin', panel)

      expect(enabled.status).toBe(200)
      expect(fromPortal.status).toBe(401)
      expect(fromPortal.body).toMatchObject(reauthenticate)
      expect(fromPanel.status).toBe(204)
    })
  })

  it('lets the preflight of a refused route through, which carries no session', async () => {
    const res = await request(app.getHttpServer())
      .options('/tenants/current')
      .set({ Origin: originOf('portal'), 'Access-Control-Request-Method': 'GET' })

    expect(res.status).toBe(204)
  })
})
