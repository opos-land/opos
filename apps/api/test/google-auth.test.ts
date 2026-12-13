import { createHash, randomBytes } from 'node:crypto'
import { Logger } from '@nestjs/common'
import { type NestExpressApplication } from '@nestjs/platform-express'
import { decodeJwt } from 'jose'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ROUTE_RATE_LIMITS, RouteRateLimiter } from '../src/common/rate-limit/route-rate-limit'
import { authUrl, loadEnv } from '../src/config/env'
import { createApp } from './app'
import { createAccount, deleteCreatedAccounts, mintToken, originOf, signIn } from './auth'
import { addVerifiedFactor, closeTenantDb } from './tenants'

// Google sign-in against the real API, with stubs standing in for Google's token endpoint and
// Supabase Auth's id_token grant: no Google client exists locally. The token endpoint issues an ID
// token only for a code whose verifier hashes to the S256 challenge of the redirect, as Google
// does, and puts the redirect's nonce into it; the grant accepts it only when the SHA-256 of the
// nonce it gets, in lowercase hex, is the token's, as Supabase Auth does. A call to anything else
// goes to the stack.

const env = loadEnv()
const auth = authUrl(env)
const portal = originOf('portal')
const panel = originOf('panel')
const realFetch = globalThis.fetch

const GOOGLE_AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const CLIENT = {
  GOOGLE_CLIENT_ID: 'opos-test.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'google-test-secret',
  // The API's own callback, whatever a personal client names in apps/api/.env
  GOOGLE_REDIRECT_URI: '',
}
const callbackUrl = `${env.API_URL.replace(/\/+$/, '')}/auth/google/callback`

let app: NestExpressApplication
let server: ReturnType<NestExpressApplication['getHttpServer']>
let accountId: string
let sessionId: string
/** The level of the token the grant issues: a sign-in with Google gives `aal1`. */
let issuedAal: 'aal1' | 'aal2' = 'aal1'

const challengeOf = (verifier: string) =>
  createHash('sha256').update(verifier).digest().toString('base64url')
const nonceHashOf = (nonce: string) => createHash('sha256').update(nonce).digest('hex')

/** An ID token as Google shapes one; the stubs read its claims and check no signature. */
const idToken = (claims: Record<string, unknown>) =>
  [{ alg: 'RS256', typ: 'JWT' }, claims, 'signature']
    .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
    .join('.')
const claimsOf = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as Record<string, unknown>

/** What Google issued each code for: the challenge and the nonce of its redirect. */
const issued = new Map<string, { challenge: string; nonce: string }>()
/** What the API sent: to Google's token endpoint, and to Supabase Auth's grant. */
let exchanges: Record<string, string>[] = []
let grants: Record<string, unknown>[] = []
/** The headers of each call to the grant. */
let grantHeaders: Headers[] = []
let signUps: Record<string, unknown>[] = []
/** What Google's token endpoint answers in place of an ID token, or the failure of its call. */
let tokenAnswer: Response | Error | undefined
/** What the grant answers in place of a session. */
let grantAnswer: Response | undefined

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function googleToken(form: URLSearchParams): Response {
  const sent = Object.fromEntries(form)
  exchanges.push(sent)
  const code = sent.code ?? ''
  const flow = issued.get(code)
  if (
    sent.grant_type !== 'authorization_code' ||
    sent.client_id !== CLIENT.GOOGLE_CLIENT_ID ||
    sent.client_secret !== CLIENT.GOOGLE_CLIENT_SECRET ||
    !flow ||
    challengeOf(sent.code_verifier ?? '') !== flow.challenge
  ) {
    return jsonResponse(400, { error: 'invalid_grant', error_description: 'Bad Request' })
  }
  issued.delete(code)
  const now = Math.floor(Date.now() / 1000)
  return jsonResponse(200, {
    access_token: `google-access-${code}`,
    expires_in: 3599,
    scope: 'openid https://www.googleapis.com/auth/userinfo.email',
    token_type: 'Bearer',
    id_token: idToken({
      iss: 'https://accounts.google.com',
      aud: CLIENT.GOOGLE_CLIENT_ID,
      sub: '110169484474386276334',
      email: 'anna@example.test',
      email_verified: true,
      name: 'Anna Nowak',
      nonce: flow.nonce,
      iat: now,
      exp: now + 3600,
    }),
  })
}

async function idTokenGrant(body: Record<string, unknown>): Promise<Response> {
  grants.push(body)
  if (grantAnswer) return grantAnswer
  const claims = claimsOf(String(body.id_token))
  if (body.provider !== 'google' || claims.aud !== CLIENT.GOOGLE_CLIENT_ID) {
    return jsonResponse(400, { error: 'invalid request', error_description: 'Bad ID token' })
  }
  if (typeof body.nonce !== 'string' || nonceHashOf(body.nonce) !== claims.nonce) {
    return jsonResponse(400, { error: 'invalid nonce', error_description: 'Nonces mismatch' })
  }
  const now = Math.floor(Date.now() / 1000)
  return jsonResponse(200, {
    access_token: await mintToken({
      sub: accountId,
      providers: ['google'],
      aal: issuedAal,
      amr: [{ method: 'oauth', timestamp: now }],
      session_id: sessionId,
      expiresIn: '1h',
    }),
    refresh_token: 'google-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    user: {
      id: accountId,
      aud: 'authenticated',
      app_metadata: { provider: 'google', providers: ['google'] },
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  })
}

async function stubbedFetch(input: string | URL | Request, init?: RequestInit) {
  const url = input instanceof Request ? input.url : input.toString()
  if (url === GOOGLE_TOKEN) {
    const answer = tokenAnswer
    if (answer instanceof Error) throw answer
    const form = new URLSearchParams(init?.body as string)
    return answer ?? googleToken(form)
  }
  if (url.startsWith(GOOGLE_AUTHORIZE) || url.startsWith('https://oauth2.googleapis.com')) {
    throw new Error(`The API called Google at ${url}`)
  }
  const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined
  if (url.startsWith(`${auth}/token?grant_type=id_token`)) {
    grantHeaders.push(new Headers(init?.headers))
    return idTokenGrant(body as Record<string, unknown>)
  }
  if (url.startsWith(`${auth}/signup`)) {
    signUps.push(body as Record<string, unknown>)
    return jsonResponse(200, { id: accountId, aud: 'authenticated', app_metadata: {} })
  }
  return realFetch(input, init)
}

beforeAll(async () => {
  app = await createApp(CLIENT)
  await app.listen(0, '127.0.0.1')
  server = app.getHttpServer()
  const account = await createAccount({ first_name: 'Anna' })
  accountId = account.id
  const { session_id: id } = decodeJwt(await signIn(account.email))
  if (typeof id !== 'string') throw new Error('Expected a session id')
  sessionId = id
  vi.stubGlobal('fetch', vi.fn(stubbedFetch))
})

afterEach(() => {
  issuedAal = 'aal1'
  issued.clear()
  exchanges = []
  grants = []
  grantHeaders = []
  signUps = []
  tokenAnswer = undefined
  grantAnswer = undefined
  vi.restoreAllMocks()
})

afterAll(async () => {
  vi.unstubAllGlobals()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
})

const cookiesOf = (res: request.Response): string[] => {
  const header = res.headers['set-cookie'] as string[] | string | undefined
  return header === undefined ? [] : [header].flat()
}
const cookieNamed = (res: request.Response, name: string) =>
  cookiesOf(res).find((cookie) => cookie.startsWith(`${name}=`))

interface GoogleCookie {
  verifier: string
  state: string
  nonce: string
  app: string
  path: string
  expiresAt: number
}

/** The `opos_google` cookie a response set, decoded. */
const readGoogleCookie = (res: request.Response) => {
  const raw = cookieNamed(res, 'opos_google')!.split(';')[0]!.split('=').slice(1).join('=')
  return JSON.parse(decodeURIComponent(raw)) as GoogleCookie
}

/** The `Cookie` header a browser would send back for a response's `opos_google`. */
const googleHeader = (res: request.Response) =>
  `opos_google=${cookieNamed(res, 'opos_google')!.split(';')[0]!.split('=').slice(1).join('=')}`

/** The `Cookie` header of a flow changed by hand, as a visitor can write one. */
const tamperedHeader = (res: request.Response, change: Partial<GoogleCookie>) =>
  `opos_google=${encodeURIComponent(JSON.stringify({ ...readGoogleCookie(res), ...change }))}`

const start = (query: Record<string, string | undefined>, api = server) =>
  request(api).get('/auth/google').query(query)

/** Where a flow that started with no `redirect`, so with the start page, fails to. */
const failedAt = (origin: string, code = 'auth.google-failed') =>
  `${origin}/login?error=${code}&redirect=%2F`

/** Starts a sign-in and plays Google: a code bound to the redirect's challenge and nonce. */
async function startedFlow(app: 'portal' | 'panel' = 'panel', redirect?: string, api = server) {
  const res = await start({ app, redirect }, api).expect(302)
  const location = new URL(res.headers.location!)
  const code = randomBytes(8).toString('hex')
  issued.set(code, {
    challenge: location.searchParams.get('code_challenge')!,
    nonce: location.searchParams.get('nonce')!,
  })
  const state = location.searchParams.get('state')!
  return { res, location, code, state, cookie: googleHeader(res) }
}

const callback = (query: Record<string, string>, cookie?: string, api = server) => {
  const req = request(api).get('/auth/google/callback').query(query)
  return cookie ? req.set('Cookie', cookie) : req
}

describe('GET /auth/google', () => {
  it("redirects to Google's authorization endpoint with the API's own callback", async () => {
    const { location } = await startedFlow()

    expect(location.origin + location.pathname).toBe(GOOGLE_AUTHORIZE)
    expect(location.searchParams.get('client_id')).toBe(CLIENT.GOOGLE_CLIENT_ID)
    expect(location.searchParams.get('redirect_uri')).toBe(callbackUrl)
    expect(location.searchParams.get('response_type')).toBe('code')
    expect(location.searchParams.get('scope')).toBe('openid email profile')
    expect(location.toString()).not.toContain(new URL(auth).host)
    expect(location.toString()).not.toContain(CLIENT.GOOGLE_CLIENT_SECRET)
  })

  it('sends the S256 challenge of the stored verifier, the stored state and the hash of the stored nonce', async () => {
    const { res, location } = await startedFlow()
    const { verifier, state, nonce } = readGoogleCookie(res)

    expect(location.searchParams.get('code_challenge_method')).toBe('S256')
    expect(location.searchParams.get('code_challenge')).toBe(challengeOf(verifier))
    expect(location.searchParams.get('state')).toBe(state)
    expect(location.searchParams.get('nonce')).toBe(nonceHashOf(nonce))
    expect(location.toString()).not.toContain(verifier)
    expect(location.toString()).not.toContain(nonce)
  })

  it('sets opos_google HttpOnly, SameSite=Lax, Path=/, past the flow it holds', async () => {
    const { res } = await startedFlow('panel', '/invitation?token=abc')
    const cookie = cookieNamed(res, 'opos_google')!

    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toMatch(/Path=\/(;|$)/)
    expect(cookie).toContain('Max-Age=3600')
    expect(cookie).not.toContain('Domain')
    expect(cookie.includes('Secure')).toBe(new URL(env.API_URL).protocol === 'https:')
    const stored = readGoogleCookie(res)
    expect(stored).toMatchObject({ app: 'panel', path: '/invitation?token=abc' })
    expect(stored.expiresAt).toBeGreaterThan(Date.now())
    expect(stored.expiresAt).toBeLessThanOrEqual(Date.now() + 600_000)
  })

  it('draws a new verifier, state and nonce for every start and sets no session cookie', async () => {
    const first = readGoogleCookie((await startedFlow()).res)
    const second = await startedFlow()
    const next = readGoogleCookie(second.res)

    expect(next.verifier).not.toBe(first.verifier)
    expect(next.state).not.toBe(first.state)
    expect(next.nonce).not.toBe(first.nonce)
    for (const value of [next.verifier, next.state, next.nonce]) {
      expect(value).toMatch(/^[A-Za-z0-9_-]{43,}$/)
    }
    expect(new Set([next.verifier, next.state, next.nonce]).size).toBe(3)
    expect(cookiesOf(second.res)).toHaveLength(1)
  })

  it.each(['https://evil.example/x', '//evil.example', '/\\evil.example', 'javascript:alert(1)'])(
    'takes the start page instead of the redirect %s',
    async (redirect) => {
      const { res } = await startedFlow('portal', redirect)

      expect(readGoogleCookie(res).path).toBe('/')
    },
  )

  it('takes the start page when there is no redirect', async () => {
    const { res } = await startedFlow('portal')

    expect(readGoogleCookie(res).path).toBe('/')
  })

  it.each([undefined, 'cms', 'PORTAL', ''])('refuses the application %j', async (application) => {
    const res = await start({ app: application }).expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid' })
    expect(cookiesOf(res)).toEqual([])
  })

  it('spends the limit the five public auth routes share', async () => {
    const consume = vi.spyOn(RouteRateLimiter.prototype, 'consume')

    await startedFlow()

    expect(consume).toHaveBeenCalledWith('authentication', expect.stringMatching(/^ip:/))
  })

  it('needs no Origin and writes nothing the flow keeps secret into the body', async () => {
    const res = await start({ app: 'portal' }).expect(302)
    const { verifier, nonce } = readGoogleCookie(res)

    expect(res.text).not.toContain(verifier)
    expect(res.text).not.toContain(nonce)
  })

  it('without a Google client returns to the login page, sets no cookie and logs why', async () => {
    const bare = await createApp({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    try {
      const res = await start({ app: 'panel', redirect: '/editions' }, bare.getHttpServer()).expect(
        302,
      )

      expect(res.headers.location).toBe(
        `${panel}/login?error=auth.google-failed&redirect=%2Feditions`,
      )
      expect(cookiesOf(res)).toEqual([])
      expect(warn.mock.calls.map((call) => String(call[0])).join('\n')).toMatch(/GOOGLE_CLIENT_ID/)
    } finally {
      await bare.close()
    }
  })
})

// A navigation over a limit lands on a page; each case has an API and an address of its own, so its
// counters reach no other case.
describe('GET /auth/google over a limit', () => {
  const from = (api: NestExpressApplication, ip: string, query: Record<string, string>) =>
    request(api.getHttpServer()).get('/auth/google').query(query).set('X-Forwarded-For', ip)

  it('redirects to the login page of the application over the limit of the auth routes', async () => {
    const roomy = await createApp(CLIENT, [], { limit: 100_000, ttl: 60_000 })
    try {
      const ip = '198.51.100.21'
      const { limit } = ROUTE_RATE_LIMITS.authentication
      for (let spent = 0; spent < limit; spent += 25) {
        await Promise.all(
          Array.from({ length: 25 }, () => from(roomy, ip, { app: 'panel' }).expect(302)),
        )
      }

      const res = await from(roomy, ip, { app: 'panel' }).expect(302)

      expect(res.headers.location).toBe(`${panel}/login?error=auth.over_request_rate_limit`)
      expect(cookieNamed(res, 'opos_google')).toBeUndefined()
    } finally {
      await roomy.close()
    }
  }, 60_000)

  it.each([
    ['portal', portal],
    ['panel', panel],
  ])(
    'redirects to the login page of the %s over the default limit',
    async (application, origin) => {
      const tight = await createApp(CLIENT, [], { limit: 1, ttl: 60_000 })
      try {
        const ip = '198.51.100.22'
        await from(tight, ip, { app: application }).expect(302)

        const res = await from(tight, ip, { app: application }).expect(302)

        expect(res.headers.location).toBe(`${origin}/login?error=auth.over_request_rate_limit`)
        expect(cookieNamed(res, 'opos_google')).toBeUndefined()
      } finally {
        await tight.close()
      }
    },
  )

  it('answers 429 in the error shape to a query that names no application', async () => {
    const tight = await createApp(CLIENT, [], { limit: 1, ttl: 60_000 })
    try {
      const ip = '198.51.100.23'
      await from(tight, ip, {}).expect(400)

      const res = await from(tight, ip, {}).expect(429)

      expect(res.body).toMatchObject({ code: 'request.rate-limited' })
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0)
    } finally {
      await tight.close()
    }
  })

  it('answers any other failure of the route as every route does', async () => {
    vi.spyOn(RouteRateLimiter.prototype, 'consume').mockRejectedValueOnce(new Error('broken'))
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)

    const res = await start({ app: 'portal' }).expect(500)

    expect(res.body).toMatchObject({ code: 'server.error' })
  })
})

describe('GET /auth/google/callback', () => {
  it("exchanges the code at Google's token endpoint with the verifier, the client and the callback", async () => {
    const { res, code, state, cookie } = await startedFlow()

    await callback({ code, state }, cookie).expect(302)

    expect(exchanges).toEqual([
      {
        grant_type: 'authorization_code',
        code,
        code_verifier: readGoogleCookie(res).verifier,
        client_id: CLIENT.GOOGLE_CLIENT_ID,
        client_secret: CLIENT.GOOGLE_CLIENT_SECRET,
        redirect_uri: callbackUrl,
      },
    ])
  })

  it("hands Supabase Auth Google's ID token, its access token and the stored nonce", async () => {
    const { res, code, state, cookie } = await startedFlow()

    await callback({ code, state }, cookie).expect(302)

    expect(grants).toHaveLength(1)
    expect(grants[0]).toMatchObject({
      provider: 'google',
      access_token: `google-access-${code}`,
      nonce: readGoogleCookie(res).nonce,
    })
    expect(claimsOf(String(grants[0]!.id_token))).toMatchObject({ aud: CLIENT.GOOGLE_CLIENT_ID })
  })

  it('calls the grant with the secret key and the full client address', async () => {
    const { code, state, cookie } = await startedFlow()

    await callback({ code, state }, cookie)
      .set('X-Forwarded-For', '2001:db8:1:2:3:4:5:6')
      .expect(302)

    expect(grantHeaders[0]?.get('apikey')).toBe(env.SUPABASE_SECRET_KEY)
    expect(grantHeaders[0]?.get('sb-forwarded-for')).toBe('2001:db8:1:2:3:4:5:6')
  })

  it('sets the session cookies and redirects to the stored path of the stored application', async () => {
    const { code, state, cookie } = await startedFlow('panel', '/invitation?token=abc')

    const res = await callback({ code, state }, cookie).expect(302)

    expect(res.headers.location).toBe(`${panel}/invitation?token=abc`)
    expect(cookieNamed(res, 'opos_access')).toContain('SameSite=Strict')
    expect(cookieNamed(res, 'opos_refresh')).toMatch(/Path=\/(;|$)/)
    expect(cookiesOf(res).filter((cookie) => /^opos_admin_/.test(cookie))).toEqual([])
    // Where the sign-in was made: the application that started it.
    expect(cookieNamed(res, 'opos_signed_in')).toMatch(/^opos_signed_in=panel\.[0-9a-f-]{36}\.\d+;/)
  })

  it('opens a session that GET /me answers with the account and its Google method', async () => {
    const { code, state, cookie } = await startedFlow('portal', '/account')
    const res = await callback({ code, state }, cookie).expect(302)
    expect(res.headers.location).toBe(`${portal}/account`)
    const access = cookieNamed(res, 'opos_access')!.split(';')[0]!

    const me = await request(server).get('/me').set('Origin', portal).set('Cookie', access)

    expect(me.status).toBe(200)
    expect(me.body).toMatchObject({ id: accountId, signInMethods: ['google'] })
  })

  it('clears opos_google after the exchange, with the path it was set with', async () => {
    const { code, state, cookie } = await startedFlow()

    const res = await callback({ code, state }, cookie).expect(302)

    const cleared = cookieNamed(res, 'opos_google')!
    expect(cleared).toMatch(/^opos_google=;/)
    expect(cleared).toMatch(/Path=\/(;|$)/)
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/)
  })

  describe('on an account with 2FA', () => {
    let plainAccountId: string

    beforeAll(async () => {
      plainAccountId = accountId
      accountId = (await createAccount()).id
      await addVerifiedFactor(accountId)
    })

    afterAll(() => {
      accountId = plainAccountId
    })

    it('leads to the code screen, keeping the path, with the aal1 cookies set', async () => {
      const { code, state, cookie } = await startedFlow('panel', '/editions?tab=1')

      const res = await callback({ code, state }, cookie).expect(302)

      expect(res.headers.location).toBe(`${panel}/auth/mfa?redirect=%2Feditions%3Ftab%3D1`)
      expect(cookieNamed(res, 'opos_access')).toBeDefined()
      expect(cookieNamed(res, 'opos_refresh')).toBeDefined()
      expect(cookiesOf(res).filter((cookie) => /^opos_admin_/.test(cookie))).toEqual([])
    })

    it('judges the path again before it goes into the redirect', async () => {
      const { code, state, cookie } = await startedFlow('portal', 'https://evil.example/x')

      const res = await callback({ code, state }, cookie).expect(302)

      expect(res.headers.location).toBe(`${portal}/auth/mfa?redirect=%2F`)
    })

    it('does not send a session that is already aal2 to the code screen', async () => {
      issuedAal = 'aal2'
      const { code, state, cookie } = await startedFlow('portal', '/account')

      const res = await callback({ code, state }, cookie).expect(302)

      expect(res.headers.location).toBe(`${portal}/account`)
    })
  })

  it('sends nothing the flow keeps secret, nor a token, in a body or a Location', async () => {
    const { res: started, code, state, cookie } = await startedFlow()

    const res = await callback({ code, state }, cookie).expect(302)

    const { verifier, nonce } = readGoogleCookie(started)
    for (const secret of [verifier, nonce, state, code, `google-access-${code}`]) {
      expect(res.text).not.toContain(secret)
      expect(res.headers.location).not.toContain(secret)
    }
  })

  it.each(['https://evil.example/x', '//evil.example', '/\\evil.example', 'javascript:alert(1)'])(
    'takes the start page instead of the tampered redirect %s',
    async (path) => {
      const { res, code, state } = await startedFlow('portal')

      const result = await callback({ code, state }, tamperedHeader(res, { path })).expect(302)

      expect(result.headers.location).toBe(`${portal}/`)
    },
  )

  it('names the path of the flow on a failure, so the way back of the login page leads there', async () => {
    const { state, cookie } = await startedFlow('panel', '/convention-a/team?page=2')

    const res = await callback({ code: 'never-issued', state }, cookie).expect(302)

    expect(res.headers.location).toBe(
      `${panel}/login?error=auth.google-failed&redirect=%2Fconvention-a%2Fteam%3Fpage%3D2`,
    )
  })

  it('judges the path of the flow again on a failure: a tampered one is the start page', async () => {
    const { res, state } = await startedFlow('panel', '/convention-a')
    const cookie = tamperedHeader(res, { path: 'https://evil.example/&error=x' })

    const result = await callback({ code: 'never-issued', state }, cookie).expect(302)

    expect(result.headers.location).toBe(failedAt(panel))
  })

  it('names no path when no flow is known', async () => {
    const res = await callback({ code: 'never-issued', state: 'x' }).expect(302)

    expect(res.headers.location).toBe(`${portal}/login?error=auth.google-failed`)
  })

  it('judges a tampered application again: one that is neither answers the portal login', async () => {
    const { res, code, state } = await startedFlow('portal')
    const cookie = tamperedHeader(res, { app: 'https://evil.example' })

    const result = await callback({ code, state }, cookie).expect(302)

    expect(result.headers.location).toBe(`${portal}/login?error=auth.google-failed`)
    expect(cookieNamed(result, 'opos_access')).toBeUndefined()
    expect(exchanges).toEqual([])
  })

  it('without the cookie redirects to the portal login with auth.google-failed', async () => {
    const { code, state } = await startedFlow('panel')

    const res = await callback({ code, state }).expect(302)

    expect(res.headers.location).toBe(`${portal}/login?error=auth.google-failed`)
    expect(cookiesOf(res).filter((cookie) => cookie.includes('_access='))).toEqual([])
    expect(exchanges).toEqual([])
  })

  it("with another browser's cookie exchanges nothing and signs nobody in", async () => {
    const mine = await startedFlow('panel')
    const theirs = await startedFlow('panel')

    // The code and state of one browser's flow arrive with the cookie of another browser's.
    const res = await callback({ code: mine.code, state: mine.state }, theirs.cookie).expect(302)

    expect(res.headers.location).toBe(failedAt(panel))
    expect(cookiesOf(res).filter((cookie) => cookie.includes('_access='))).toEqual([])
    expect(exchanges).toEqual([])
    expect(cookieNamed(res, 'opos_google')).toMatch(/^opos_google=;/)
  })

  it.each([
    ['no state', undefined],
    ['an empty state', ''],
    ['another state', 'A'.repeat(43)],
  ])('with %s exchanges nothing and signs nobody in', async (_, state) => {
    const { code, cookie } = await startedFlow('panel')
    const query: Record<string, string> = { code }
    if (state !== undefined) query.state = state

    const res = await callback(query, cookie).expect(302)

    expect(res.headers.location).toBe(failedAt(panel))
    expect(exchanges).toEqual([])
    expect(cookieNamed(res, 'opos_access')).toBeUndefined()
  })

  it('a code Google refuses the second time signs nobody in', async () => {
    const { code, state, cookie } = await startedFlow('panel')
    await callback({ code, state }, cookie).expect(302)

    const res = await callback({ code, state }, cookie).expect(302)

    expect(res.headers.location).toBe(failedAt(panel))
    expect(cookieNamed(res, 'opos_access')).toBeUndefined()
  })

  it('past 10 minutes signs nobody in and returns to the login of its own application', async () => {
    // An agent keeps the cookie as a browser does, and drops it once its lifetime has passed.
    const browser = request.agent(server)
    const started = await browser.get('/auth/google').query({ app: 'panel' }).expect(302)
    const location = new URL(started.headers.location!)
    const code = randomBytes(8).toString('hex')
    issued.set(code, {
      challenge: location.searchParams.get('code_challenge')!,
      nonce: location.searchParams.get('nonce')!,
    })
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 601_000)

    const res = await browser
      .get('/auth/google/callback')
      .query({ code, state: location.searchParams.get('state')! })
      .expect(302)

    expect(res.headers.location).toBe(failedAt(panel))
    expect(cookiesOf(res).filter((cookie) => cookie.includes('_access='))).toEqual([])
    expect(exchanges).toEqual([])
  })

  it.each(['access_denied', 'admin_policy_enforced', 'server_error', '<script>'])(
    'with the error %s from Google returns to the application login and exchanges nothing',
    async (error) => {
      const { state, cookie } = await startedFlow('panel')

      const res = await callback(
        { error, error_description: 'Access denied for a@b.test', state },
        cookie,
      ).expect(302)

      expect(res.headers.location).toBe(failedAt(panel))
      expect(res.headers.location).not.toContain('a@b.test')
      expect(exchanges).toEqual([])
      expect(grants).toEqual([])
      expect(cookieNamed(res, 'opos_google')).toMatch(/^opos_google=;/)
    },
  )

  it('logs the error Google sent, and not what else the query holds', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const { state, cookie } = await startedFlow('panel')

    await callback(
      { error: 'access_denied', error_description: 'Denied for a@b.test', state },
      cookie,
    ).expect(302)

    const logged = warn.mock.calls.map((call) => String(call[0])).join('\n')
    expect(logged).toContain('access_denied')
    expect(logged).not.toContain('a@b.test')
    expect(logged).not.toContain(state)
  })

  it('with neither a code nor an error redirects to the application login', async () => {
    const { state, cookie } = await startedFlow('portal')

    const res = await callback({ state }, cookie).expect(302)

    expect(res.headers.location).toBe(failedAt(portal))
    expect(exchanges).toEqual([])
  })

  describe("when Google's token endpoint fails", () => {
    it.each([
      [
        'a refusal',
        () => jsonResponse(400, { error: 'invalid_grant', error_description: 'Bad Request' }),
      ],
      ['an answer without an ID token', () => jsonResponse(200, { access_token: 'x' })],
      ['an answer that is not JSON', () => new Response('<html>', { status: 502 })],
      ['no answer', () => new TypeError('fetch failed')],
    ])('returns to the login page on %s, and asks Supabase Auth nothing', async (_, answer) => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
      tokenAnswer = answer()
      const { code, state, cookie } = await startedFlow('panel')

      const res = await callback({ code, state }, cookie).expect(302)

      expect(res.headers.location).toBe(failedAt(panel))
      expect(grants).toEqual([])
      expect(cookieNamed(res, 'opos_access')).toBeUndefined()
    })

    it("logs Google's status and error code, and nothing the flow keeps secret", async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
      const { res: started, state, cookie } = await startedFlow('panel')
      const { verifier, nonce } = readGoogleCookie(started)

      await callback({ code: 'never-issued-code', state }, cookie).expect(302)

      const logged = warn.mock.calls.map((call) => String(call[0])).join('\n')
      expect(logged).toContain('invalid_grant')
      expect(logged).toContain('400')
      for (const secret of [verifier, nonce, state, 'never-issued-code']) {
        expect(logged).not.toContain(secret)
      }
      expect(logged).not.toContain(CLIENT.GOOGLE_CLIENT_SECRET)
    })
  })

  describe("when Supabase Auth's grant refuses", () => {
    it("refuses an ID token whose nonce is not the flow's", async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
      const { res, code, state } = await startedFlow('panel')
      const cookie = tamperedHeader(res, { nonce: 'n'.repeat(43) })

      const result = await callback({ code, state }, cookie).expect(302)

      expect(grants).toHaveLength(1)
      expect(result.headers.location).toBe(failedAt(panel))
      expect(cookieNamed(result, 'opos_access')).toBeUndefined()
    })

    it.each([
      [429, 'over_request_rate_limit', 'auth.over_request_rate_limit'],
      [422, 'signup_disabled', 'auth.google-failed'],
      [403, 'user_banned', 'auth.google-failed'],
      [422, 'provider_email_needs_verification', 'auth.google-failed'],
      [400, 'provider_disabled', 'auth.google-failed'],
      [500, 'unexpected_failure', 'auth.google-failed'],
    ])('answered %i %s returns to the login page with %s', async (status, code, expected) => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
      grantAnswer = jsonResponse(status, { code: status, error_code: code, msg: 'Refused' })
      const flow = await startedFlow('panel')

      const res = await callback({ code: flow.code, state: flow.state }, flow.cookie).expect(302)

      expect(res.headers.location).toBe(failedAt(panel, expected))
      expect(cookieNamed(res, 'opos_access')).toBeUndefined()
    })

    it('logs its code and status, and nothing the flow keeps secret', async () => {
      const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
      grantAnswer = jsonResponse(422, { code: 422, error_code: 'signup_disabled', msg: 'No' })
      const { res: started, code, state, cookie } = await startedFlow('panel')
      const { nonce } = readGoogleCookie(started)

      await callback({ code, state }, cookie).expect(302)

      const logged = warn.mock.calls.map((call) => String(call[0])).join('\n')
      expect(logged).toContain('signup_disabled')
      expect(logged).toContain('422')
      for (const secret of [nonce, code, `google-access-${code}`]) {
        expect(logged).not.toContain(secret)
      }
    })
  })

  it('without a Google client returns to the login page and exchanges nothing', async () => {
    const bare = await createApp({ GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' })
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    try {
      // A flow started while the client was there, which the API lost since.
      const { code, state, cookie } = await startedFlow('panel')

      const res = await callback({ code, state }, cookie, bare.getHttpServer()).expect(302)

      expect(res.headers.location).toBe(failedAt(panel))
      expect(exchanges).toEqual([])
      expect(cookieNamed(res, 'opos_access')).toBeUndefined()
    } finally {
      await bare.close()
    }
  })

  it('answers a session of an account the API has no row for with the failure', async () => {
    const { code, state, cookie } = await startedFlow('panel')
    const gone = accountId
    accountId = '00000000-0000-4000-8000-000000000000'

    const res = await callback({ code, state }, cookie).expect(302)
    accountId = gone

    expect(res.headers.location).toBe(failedAt(panel))
    expect(cookieNamed(res, 'opos_access')).toBeUndefined()
  })
})

// Google takes a plain http redirect URI only on localhost, so a personal client names the
// callback there, and the API sends the browser on to its own address, where the cookie is.
describe('a callback on localhost, for a personal Google client', () => {
  const localCallback = 'http://localhost:3001/auth/google/callback'
  let local: NestExpressApplication

  beforeAll(async () => {
    local = await createApp({ ...CLIENT, GOOGLE_REDIRECT_URI: localCallback })
  })

  afterAll(async () => {
    await local.close()
  })

  it('is named to Google at the start and at the exchange', async () => {
    const { location, code, state, cookie } = await startedFlow(
      'panel',
      undefined,
      local.getHttpServer(),
    )

    await callback({ code, state }, cookie, local.getHttpServer()).expect(302)

    expect(location.searchParams.get('redirect_uri')).toBe(localCallback)
    expect(exchanges[0]).toMatchObject({ redirect_uri: localCallback })
  })

  it("sends a request on localhost on to the API's own address with its query", async () => {
    const res = await request(local.getHttpServer())
      .get('/auth/google/callback?code=c0de&state=st4te&scope=openid')
      .set('Host', 'localhost:3001')
      .expect(302)

    expect(res.headers.location).toBe(`${callbackUrl}?code=c0de&state=st4te&scope=openid`)
    expect(cookiesOf(res)).toEqual([])
    expect(exchanges).toEqual([])
  })

  it("signs in on the API's own address", async () => {
    const { code, state, cookie } = await startedFlow('portal', '/account', local.getHttpServer())

    const res = await callback({ code, state }, cookie, local.getHttpServer()).expect(302)

    expect(res.headers.location).toBe(`${portal}/account`)
    expect(cookieNamed(res, 'opos_access')).toBeDefined()
  })
})

describe("a GOOGLE_REDIRECT_URI on the API's own host", () => {
  it('signs in where it lands, with no forward to itself', async () => {
    const own = await createApp({ ...CLIENT, GOOGLE_REDIRECT_URI: callbackUrl })
    try {
      const { code, state, cookie } = await startedFlow('portal', '/account', own.getHttpServer())

      const res = await callback({ code, state }, cookie, own.getHttpServer())
        .set('Host', new URL(callbackUrl).host)
        .expect(302)

      expect(res.headers.location).toBe(`${portal}/account`)
      expect(exchanges).toHaveLength(1)
    } finally {
      await own.close()
    }
  })
})

describe('the other sign-in routes', () => {
  it('use the implicit client: a sign-up carries no PKCE challenge', async () => {
    await startedFlow()

    await request(server)
      .post('/auth/sign-up')
      .set('Origin', portal)
      .send({ email: 'someone@example.test' })
      .expect(202)

    expect(signUps).toHaveLength(1)
    expect(signUps[0]).toMatchObject({ code_challenge: null })
  })
})
