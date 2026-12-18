import { contract, type ContractMeta } from '@opos/contract'
import {
  type AnyContractProcedure,
  type AnyContractRouter,
  isContractProcedure,
} from '@orpc/contract'
import { describe, expect, it, vi } from 'vitest'
import { portalRoutes, restrictPortalOrigin } from './portal-origin'

// The portal shares its session with the panel, and its pages show what conventions write and run
// the trackers a visitor consented to. So its origin reaches only the routes its own screens call:
// a flaw in a page of the portal opens no route of the panel, whoever is signed in
// (docs/ARCHITECTURE.md, Sessions and sign-in).

/**
 * Every route the portal's origin reaches. A route joins the list here and takes `portal: true`
 * in the contract together, when a screen of the portal starts to call it; any other route answers
 * the portal `403`. Sign-in with Google is not here: a browser goes to it as a page, with no
 * `Origin`. Nor are the programme's public routes and the picture of a shared link, which no
 * screen of the portal asks for.
 */
const reached = [
  'auth.signUp',
  'auth.resend',
  'auth.verify',
  'auth.signIn',
  'auth.refresh',
  'auth.signOut',
  'auth.passwordForgot',
  'auth.password',
  'auth.mfa.enroll',
  'auth.mfa.enable',
  'auth.mfa.verify',
  'auth.mfa.recover',
  'auth.mfa.disable',
  'me.get',
  'me.update',
  'me.delete',
  'me.memberships',
  'me.orderEditions',
  'profile.get',
  'profile.update',
  'profile.putAvatar',
  'profile.removeAvatar',
  'profile.publish',
  'profile.withdraw',
  'profile.requestReview',
  // What anyone reads of a convention, with no session.
  'public.tenant',
  'public.editionList',
  'public.logoFile',
  'public.documentVersion',
  'public.merchandiseFile',
  'public.addOnFile',
  'public.partners',
  'public.partnerFile',
  'public.questions',
  'public.gettingThere',
  'public.shop',
  'public.shopQuote',
  'public.botCheckChallenge',
  'public.placeOrder',
  'public.orderResult',
  'public.startPaymentAttempt',
  'public.editions',
  'public.activeEdition',
  'public.edition',
  'public.profile',
  'public.avatarFile',
  'public.reportProfile',
  // An edition and its shop before they are public, for the edition's orgs
  // (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md), with the pictures and the
  // checkout the preview shows.
  'preview.editions',
  'preview.partners',
  'preview.questions',
  'preview.gettingThere',
  'preview.shop',
  'catalog.addOns.file',
  'catalog.merchandise.file',
  'partners.partners.file',
  'checkout.quote',
  'checkout.placeOrder',
  'checkout.startPaymentAttempt',
  'orderLinks.open',
  'orderLinks.renew',
  'shopVerification.open',
  'shopVerification.merchandiseFile',
  'shopVerification.addOnFile',
  'shopVerification.partnerFile',
  'myOrders.list',
]

const procedures = (router: AnyContractRouter, prefix = ''): [string, AnyContractProcedure][] =>
  Object.entries(router).flatMap(([key, value]: [string, AnyContractRouter]) =>
    isContractProcedure(value)
      ? [[`${prefix}${key}`, value] as [string, AnyContractProcedure]]
      : procedures(value, `${prefix}${key}.`),
  )

const all = procedures(contract)
const isMarked = (procedure: AnyContractProcedure) =>
  (procedure['~orpc'].meta as ContractMeta).portal === true

/** A request for the route, each parameter of its path filled in. */
const requestFor = (procedure: AnyContractProcedure): [string, string] => {
  const { method = 'GET', path = '/' } = procedure['~orpc'].route
  return [method, path.replace(/\{\w+\}/g, 'x')]
}

const env = {
  PORTAL_URL: 'https://opos.land',
  PANEL_URL: 'https://panel.opos.land',
  ADMIN_URL: 'https://admin.opos.land',
}
const portal = 'https://opos.land'
const id = '00000000-0000-4000-8000-000000000000'

const run = (method: string, path: string, origin: string | null = portal) => {
  const json = vi.fn()
  const res = { status: vi.fn(() => ({ json })) }
  const next = vi.fn()
  restrictPortalOrigin(env, portalRoutes(contract))(
    { method, path, headers: origin === null ? {} : { origin } },
    res,
    next,
  )
  return { json, res, next }
}

describe('portalRoutes', () => {
  it('finds the mark on the routes named here, and on no other route of the contract', () => {
    expect(
      all
        .filter(([, procedure]) => isMarked(procedure))
        .map(([name]) => name)
        .sort(),
    ).toEqual([...reached].sort())
  })

  it('gives each with its method and its path as the contract writes it', () => {
    const routes = portalRoutes(contract)

    expect(routes).toHaveLength(reached.length)
    expect(routes).toEqual(
      expect.arrayContaining([
        { method: 'GET', path: '/me' },
        { method: 'DELETE', path: '/auth/mfa' },
        { method: 'POST', path: '/editions/{editionId}/shop/orders' },
        { method: 'GET', path: '/public/tenants/{slug}/editions/{editionSlug}/shop' },
      ]),
    )
  })
})

describe('restrictPortalOrigin', () => {
  it.each([
    ['GET', '/me'],
    ['HEAD', '/me'],
    ['PATCH', '/me'],
    ['POST', '/auth/sign-in'],
    ['POST', '/auth/refresh'],
    ['GET', '/public/editions'],
    ['GET', '/public/tenants/convention-a/editions/2026/shop'],
    ['POST', '/public/tenants/convention-a/editions/2026/shop/orders'],
    ['GET', '/orders/mine'],
    ['GET', '/me/order-editions'],
    ['GET', '/preview/editions'],
    ['GET', `/editions/${id}/preview/shop`],
    ['POST', `/editions/${id}/shop/orders`],
    ['GET', `/editions/${id}/merchandise-files/${id}/large`],
  ])('lets %s %s through from the portal', (method, path) => {
    expect(run(method, path).next).toHaveBeenCalled()
  })

  it.each([
    // What the panel alone calls, with the session the portal shares
    ['GET', '/tenants/current'],
    ['PATCH', '/tenants/current'],
    ['GET', `/editions/${id}/ticket-types`],
    ['POST', `/editions/${id}/ticket-types`],
    ['GET', `/editions/${id}/orders`],
    ['GET', `/editions/${id}/merchandise-items`],
    ['POST', '/invitations/accept'],
    ['GET', '/me/schedule'],
    // Outside the contract, and the other applications' routes
    ['GET', '/health'],
    ['GET', '/docs/json'],
    ['GET', '/admin/tenants'],
    ['POST', '/scanner/pair'],
    // A route of the portal under another method or another spelling
    ['POST', '/me'],
    ['DELETE', '/orders/mine'],
    ['GET', '/me/'],
    ['GET', '/ME'],
    ['GET', '/orders/mine/extra'],
    ['GET', '/public/tenants'],
    // A parameter is one segment of the path
    ['GET', '/public/tenants/a/b'],
    ['GET', `/editions/${id}/ticket-types/preview/shop`],
    ['GET', '/editions//preview/shop'],
  ])('answers 403 request.origin-denied to %s %s from the portal', (method, path) => {
    const { res, json, next } = run(method, path)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 'request.origin-denied' }))
    expect(next).not.toHaveBeenCalled()
  })

  // A parameter of a marked path must never stand for a word of another route's path.
  it.each(all.filter(([, procedure]) => !isMarked(procedure)).map(([name, p]) => [name, p]))(
    'keeps %s from the portal',
    (_, procedure) => {
      const { res, next } = run(...requestFor(procedure))

      expect(res.status).toHaveBeenCalledWith(403)
      expect(next).not.toHaveBeenCalled()
    },
  )

  it.each(all.filter(([, procedure]) => isMarked(procedure)).map(([name, p]) => [name, p]))(
    'lets %s through from the portal',
    (_, procedure) => {
      expect(run(...requestFor(procedure)).next).toHaveBeenCalled()
    },
  )

  // The other way round: a request the portal is let through with must not be one a route kept
  // from it would take, a word of the marked path under a parameter of the other.
  it.each(all.filter(([, procedure]) => isMarked(procedure)).map(([name, p]) => [name, p]))(
    '%s is taken by no route kept from the portal',
    (_, procedure) => {
      const [method, path] = requestFor(procedure)
      const takenBy = all
        .filter(([, other]) => !isMarked(other))
        .filter(([, other]) => {
          const route = other['~orpc'].route
          const pattern = (route.path ?? '/')
            .split(/\{\w+\}/)
            .map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('[^/]+')
          return (route.method ?? 'GET') === method && new RegExp(`^${pattern}$`).test(path)
        })
        .map(([name]) => name)

      expect(takenBy).toEqual([])
    },
  )

  // No path of the contract holds a character a regular expression reads, so one is made here.
  it('reads the words of a path as written, never as a pattern', () => {
    const only = (method: string, path: string) => {
      const res = { status: vi.fn(() => ({ json: vi.fn() })) }
      const next = vi.fn()
      restrictPortalOrigin(env, [{ method: 'GET', path: '/a.b/{id}/c+d' }])(
        { method, path, headers: { origin: portal } },
        res,
        next,
      )
      return next
    }

    expect(only('GET', '/a.b/1/c+d')).toHaveBeenCalled()
    expect(only('GET', '/aXb/1/c+d')).not.toHaveBeenCalled()
    expect(only('GET', '/a.b/1/ccd')).not.toHaveBeenCalled()
    expect(only('GET', '/a.b/1/cd')).not.toHaveBeenCalled()
  })

  it('lets a preflight through, which the browser sends before any of them', () => {
    expect(run('OPTIONS', '/tenants/current').next).toHaveBeenCalled()
  })

  it.each(['https://panel.opos.land', 'https://admin.opos.land', 'https://evil.example', null])(
    'does not look at a request from %s',
    (origin) => {
      expect(run('GET', '/tenants/current', origin).next).toHaveBeenCalled()
    },
  )
})
