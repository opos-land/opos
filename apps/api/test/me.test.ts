import { createServer } from 'node:http'
import { type AddressInfo, connect } from 'node:net'
import { gzipSync } from 'node:zlib'
import { Logger } from '@nestjs/common'
import { type NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ACCESS_TOKEN_VERIFIER, type AccessTokenVerifier } from '../src/common/guards/access-token'
import { createApp } from './app'
import {
  createAccount,
  deleteCreatedAccounts,
  foreignKey,
  mintToken,
  originOf,
  session,
  sessionHeaders,
  signIn,
  unsignedToken,
} from './auth'
import { addVerifiedFactor, closeTenantDb } from './tenants'

let app: NestExpressApplication
let token: string
let accountId: string

beforeAll(async () => {
  app = await createApp()
  // One listening server for the whole file: concurrent supertest calls then share it.
  await app.listen(0, '127.0.0.1')
  const account = await createAccount({ first_name: 'Anna', last_name: 'Nowak' })
  accountId = account.id
  token = await signIn(account.email)
})

afterAll(async () => {
  await deleteCreatedAccounts()
  await app.close()
  await closeTenantDb()
})

const me = () => request(app.getHttpServer()).get('/me')

/** The status of a request written byte by byte to the listening API. */
async function rawStatus(bytes: Buffer) {
  const { port } = app.getHttpServer().address() as AddressInfo
  const socket = connect(port, '127.0.0.1')
  socket.write(bytes)
  let answer = ''
  for await (const chunk of socket) answer += String(chunk)
  return Number(/^HTTP\/1\.1 (\d{3})/.exec(answer)?.[1])
}

describe('JwtAuthGuard', () => {
  it('accepts a Supabase Auth session and returns the account', async () => {
    const res = await me().use(session(token)).expect(200)

    expect(res.body).toMatchObject({
      id: accountId,
      firstName: 'Anna',
      lastName: 'Nowak',
      locale: null,
      theme: null,
    })
  })

  it('reports mfaEnabled for an account with a verified factor only', async () => {
    expect((await me().use(session(token)).expect(200)).body).toMatchObject({ mfaEnabled: false })

    const pending = await createAccount()
    await addVerifiedFactor(pending.id, 'unverified')
    const unverified = await me()
      .use(session(await mintToken({ sub: pending.id })))
      .expect(200)
    expect(unverified.body).toMatchObject({ id: pending.id, mfaEnabled: false })

    const other = await createAccount()
    await addVerifiedFactor(other.id)
    const res = await me()
      .use(session(await mintToken({ sub: other.id, aal: 'aal2' })))
      .expect(200)

    expect(res.body).toMatchObject({ id: other.id, mfaEnabled: true })
  })

  it.each([
    [['email'], ['password']],
    [['google'], ['google']],
    [
      ['email', 'google'],
      ['password', 'google'],
    ],
    [undefined, []],
  ])(
    'lists the sign-in methods of the token with providers %j as %j',
    async (providers, expected) => {
      const res = await me()
        .use(session(await mintToken({ sub: accountId, providers })))
        .expect(200)

      expect(res.body).toMatchObject({ id: accountId, signInMethods: expected })
    },
  )

  it.each([
    ['a valid token', () => token],
    ['a token that is not valid', () => 'not-a-token'],
  ])('refuses Authorization: Bearer on an account route, with %s', async (_what, bearer) => {
    const withHeader = () => me().set('Authorization', `Bearer ${bearer()}`)

    expect((await withHeader().expect(401)).body).toMatchObject({ code: 'session.invalid' })
    expect((await withHeader().set('Origin', originOf('portal')).expect(401)).body).toMatchObject({
      code: 'session.invalid',
    })
  })

  it('rejects a request without a token', async () => {
    const res = await me().expect(401)

    const body = res.body as { code: string; message: unknown }
    expect(body.code).toBe('session.invalid')
    expect(typeof body.message).toBe('string')
  })

  it('accepts a token signed with the local key the stack publishes', async () => {
    const res = await me()
      .use(session(await mintToken({ sub: accountId })))
      .expect(200)

    expect(res.body).toMatchObject({ id: accountId })
  })

  it.each([
    ['an expired token', () => mintToken({ sub: accountId, expiresIn: '-1m' })],
    [
      'a token signed with a foreign ES256 key',
      async () => mintToken({ sub: accountId }, await foreignKey()),
    ],
    [
      'an HS256 token with any secret',
      () => mintToken({ sub: accountId, alg: 'HS256' }, new TextEncoder().encode('x'.repeat(32))),
    ],
    ['a token for another audience', () => mintToken({ sub: accountId, aud: 'anon' })],
    ['a token from another issuer', () => mintToken({ sub: accountId, iss: 'https://evil.test' })],
    ['a valid token without an accounts row', () => mintToken()],
    ['a token without exp', () => mintToken({ sub: accountId, expiresIn: null })],
    ['an anonymous token', () => mintToken({ sub: accountId, is_anonymous: true })],
    ['an unsigned token', () => Promise.resolve(unsignedToken(accountId))],
    ['a sub that is not a uuid', () => mintToken({ sub: 'not-a-uuid' })],
  ])('rejects %s', async (_, makeToken) => {
    const res = await me()
      .use(session(await makeToken()))
      .expect(401)

    expect(res.body).toMatchObject({ code: 'session.invalid' })
  })

  it('answers 503 with Retry-After when the signing keys cannot be fetched', async () => {
    const cut = await createApp({ SUPABASE_URL: 'http://127.0.0.1:1' })
    try {
      const res = await request(cut.getHttpServer()).get('/me').use(session(token)).expect(503)

      expect(res.body).toMatchObject({ code: 'server.unavailable' })
      expect(res.headers['retry-after']).toBe('30')
    } finally {
      await cut.close()
    }
  })

  it('fetches the signing keys once at startup, and starts without them', async () => {
    const paths: (string | undefined)[] = []
    const keysDown = createServer((req, res) => {
      paths.push(req.url)
      res.writeHead(500)
      res.end()
    })
    await new Promise<void>((resolve) => keysDown.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(keysDown.address() as AddressInfo).port}`
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const started = await createApp({ SUPABASE_URL: url })
    try {
      expect(paths).toEqual(['/auth/v1/.well-known/jwks.json'])

      await request(started.getHttpServer()).get('/me').use(session(token)).expect(503)

      expect(paths).toHaveLength(1)
    } finally {
      await started.close()
      keysDown.close()
      vi.restoreAllMocks()
    }
  })

  it('closes the signing key refresh with the application', async () => {
    const closing = await createApp()
    const verifier = closing.get<AccessTokenVerifier>(ACCESS_TOKEN_VERIFIER)
    const close = vi.spyOn(verifier, 'close')

    await closing.close()

    expect(close).toHaveBeenCalledOnce()
  })
})

describe('PATCH /me', () => {
  const patch = (body: object) =>
    request(app.getHttpServer()).patch('/me').use(session(token)).send(body)

  it('changes the names and the locale', async () => {
    const res = await patch({ firstName: '  Ewa ', locale: 'en' }).expect(200)

    expect(res.body).toMatchObject({ firstName: 'Ewa', lastName: 'Nowak', locale: 'en' })
    expect((await me().use(session(token))).body).toMatchObject({
      locale: 'en',
    })
  })

  it('resets the locale to detection with null', async () => {
    const res = await patch({ locale: null }).expect(200)

    expect(res.body).toMatchObject({ locale: null })
  })

  it('changes the theme and resets it to the system one with null', async () => {
    const res = await patch({ theme: 'dark' }).expect(200)

    expect(res.body).toMatchObject({ theme: 'dark' })
    expect((await me().use(session(token))).body).toMatchObject({ theme: 'dark' })

    expect((await patch({ theme: null }).expect(200)).body).toMatchObject({ theme: null })
    expect((await me().use(session(token))).body).toMatchObject({ theme: null })
  })

  // docs/specs/0017-public-name.md, U1.
  it('starts an account with no public name', async () => {
    const other = await createAccount({ first_name: 'Jan' })

    const res = await me()
      .use(session(await signIn(other.email)))
      .expect(200)

    expect(res.body).toMatchObject({ firstName: 'Jan', publicName: null })
    expect(res.body).not.toHaveProperty('nickname')
    expect(res.body).not.toHaveProperty('nameOrder')
  })

  it('changes the public name, and clears it with null', async () => {
    const res = await patch({ publicName: '  Kasia „Mazurek” Mazur ' }).expect(200)

    expect(res.body).toMatchObject({ publicName: 'Kasia „Mazurek” Mazur' })
    expect((await me().use(session(token))).body).toMatchObject({
      publicName: 'Kasia „Mazurek” Mazur',
    })

    const cleared = await patch({ publicName: null }).expect(200)
    expect(cleared.body).toMatchObject({ publicName: null })
  })

  it.each([
    [{ theme: 'blue' }, 'theme'],
    [{ locale: 'cs' }, 'locale'],
    [{ firstName: '' }, 'firstName'],
    [{ email: 'other@example.test' }, 'email'],
    [{ publicName: '' }, 'publicName'],
    [{ publicName: 'x'.repeat(51) }, 'publicName'],
    [{ nickname: 'Lisek' }, 'nickname'],
    [{ nameOrder: 'nickname-last' }, 'nameOrder'],
    // U1: no control character and none that turns the direction of the text.
    [{ publicName: 'Li\u202Esek' }, 'publicName'],
    [{ firstName: 'Ew\u0007a' }, 'firstName'],
    [{ lastName: 'No\u200Fwak' }, 'lastName'],
    [{ publicName: 'Li\u2067sek' }, 'publicName'],
    [{ publicName: 'Li\u061Csek' }, 'publicName'],
    [{ publicName: 'Li\u200Esek' }, 'publicName'],
    [{ publicName: 'Li\u202Asek' }, 'publicName'],
    [{ publicName: 'Li\u2066sek' }, 'publicName'],
    [{ publicName: 'Li\u2069sek' }, 'publicName'],
  ])('refuses %o', async (body, field) => {
    const res = await patch(body).expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid', params: { field } })
  })
})

describe('two accounts', () => {
  it('keeps every request on its own account', async () => {
    const other = await createAccount({ first_name: 'Jan' })
    const otherToken = await signIn(other.email)

    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, i) => me().use(session(i % 2 ? otherToken : token))),
    )

    responses.forEach((res, i) => {
      expect((res.body as { id: string }).id).toBe(i % 2 ? other.id : accountId)
    })
  })

  it('leaves another account alone on PATCH /me', async () => {
    const other = await createAccount({ first_name: 'Jan' })
    const otherToken = await signIn(other.email)

    await request(app.getHttpServer())
      .patch('/me')
      .use(session(token))
      .send({ firstName: 'Changed' })
      .expect(200)

    const res = await me().use(session(otherToken)).expect(200)
    expect(res.body).toMatchObject({ firstName: 'Jan' })
  })
})

describe('errors', () => {
  it('answers an unknown route in the error format', async () => {
    const res = await request(app.getHttpServer()).get('/no-such-route').expect(404)

    expect(res.body).toMatchObject({ code: 'request.not-found' })
  })

  it('refuses a body of another type before any handler reads it', async () => {
    for (const type of ['text/plain', 'application/octet-stream', 'application/json-x']) {
      const res = await request(app.getHttpServer())
        .patch('/me')
        .use(session(token))
        .set('Content-Type', type)
        .send('locale=en')
        .expect(415)

      expect(res.body).toMatchObject({ code: 'request.invalid' })
    }
  })

  it('refuses a body of a type the parsers would leave unread', async () => {
    // Node reads a header as latin1: the byte 0xa0 arrives as the character U+00A0, which a
    // client of Node's would send as two bytes of UTF-8. So the request is written by hand.
    const body = '{"locale":"en"}'
    const head = [
      'PATCH /me HTTP/1.1',
      'Host: localhost',
      'Connection: close',
      ...Object.entries(sessionHeaders(token)).map(([name, value]) => `${name}: ${value}`),
      `Content-Type: application/json${String.fromCharCode(0xa0)}`,
      `Content-Length: ${body.length}`,
    ]

    expect(await rawStatus(Buffer.from(`${head.join('\r\n')}\r\n\r\n${body}`, 'latin1'))).toBe(415)
  })

  it('refuses a compressed body before it is inflated', async () => {
    const res = await request(app.getHttpServer())
      .patch('/me')
      .use(session(token))
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send(gzipSync('{"locale":"en"}'))
      .expect(415)

    expect(res.body).toMatchObject({ code: 'request.invalid' })
  })

  it('answers a body that is not JSON in the error format', async () => {
    const res = await request(app.getHttpServer())
      .patch('/me')
      .use(session(token))
      .set('Content-Type', 'application/json')
      .send('{not json')
      .expect(400)

    expect(res.body).toMatchObject({ code: 'request.invalid' })
  })
})
