import { describe, expect, it, vi } from 'vitest'
import {
  codeChallenge,
  exchangeGoogleCode,
  GOOGLE_AUTHORIZATION_URL,
  GOOGLE_TOKEN_TIMEOUT_MS,
  GOOGLE_TOKEN_URL,
  GoogleTokenError,
  googleAuthorizationUrl,
  nonceHash,
  randomToken,
} from './google-oauth'

const client = { clientId: 'id.apps.googleusercontent.com', clientSecret: 'shh' }
const redirectUri = 'https://api.opos.land/auth/google/callback'

describe('randomToken', () => {
  it('draws 32 bytes as 43 characters of base64url, new each time', () => {
    const first = randomToken()

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(randomToken()).not.toBe(first)
  })
})

describe('codeChallenge', () => {
  it('is the S256 challenge of RFC 7636, appendix B', () => {
    expect(codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })
})

describe('nonceHash', () => {
  // Supabase Auth compares an ID token's nonce with the lowercase hex SHA-256 of the one it gets.
  it('is the SHA-256 of the nonce in lowercase hex', () => {
    expect(nonceHash('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })
})

describe('googleAuthorizationUrl', () => {
  it("asks Google's authorization endpoint for a code, with the challenge, state and nonce hash", () => {
    const url = new URL(
      googleAuthorizationUrl({
        clientId: client.clientId,
        redirectUri,
        verifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        state: 'the-state',
        nonce: 'abc',
      }),
    )

    expect(`${url.origin}${url.pathname}`).toBe(GOOGLE_AUTHORIZATION_URL)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: client.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
      code_challenge_method: 'S256',
      state: 'the-state',
      nonce: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    })
  })
})

describe('exchangeGoogleCode', () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  const exchange = (fetcher: typeof fetch) =>
    exchangeGoogleCode(
      { ...client, redirectUri, code: 'the-code', verifier: 'the-verifier' },
      fetcher,
    )

  it('posts the code, the verifier, the client and the redirect URI as a form, with a timeout', async () => {
    const fetcher = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        json(200, { id_token: 'id.token.sig', access_token: 'ya29.x', token_type: 'Bearer' }),
      ),
    )
    const timeout = vi.spyOn(AbortSignal, 'timeout')

    await exchange(fetcher)

    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe(GOOGLE_TOKEN_URL)
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('content-type')).toBe('application/x-www-form-urlencoded')
    expect(Object.fromEntries(new URLSearchParams(init?.body as string))).toEqual({
      grant_type: 'authorization_code',
      code: 'the-code',
      code_verifier: 'the-verifier',
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uri: redirectUri,
    })
    expect(timeout).toHaveBeenCalledWith(GOOGLE_TOKEN_TIMEOUT_MS)
    // A redirect would carry the client secret to another host.
    expect(init?.redirect).toBe('error')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    expect(GOOGLE_TOKEN_TIMEOUT_MS).toBe(10_000)
  })

  it('answers the ID token and the access token', async () => {
    const tokens = await exchange(() =>
      Promise.resolve(json(200, { id_token: 'id.token.sig', access_token: 'ya29.x' })),
    )

    expect(tokens).toEqual({ idToken: 'id.token.sig', accessToken: 'ya29.x' })
  })

  it('answers no access token when Google sends none', async () => {
    const tokens = await exchange(() => Promise.resolve(json(200, { id_token: 'id.token.sig' })))

    expect(tokens).toEqual({ idToken: 'id.token.sig', accessToken: undefined })
  })

  it.each([
    [
      'a refusal names its status and code',
      () => json(400, { error: 'invalid_grant', error_description: 'Bad Request for the-code' }),
      "Google's token endpoint answered 400 invalid_grant",
    ],
    [
      'a code that is no short code is left out',
      () => json(401, { error: 'invalid client <b>' }),
      "Google's token endpoint answered 401 -",
    ],
    [
      'a body that is not JSON',
      () => new Response('<html>', { status: 502 }),
      "Google's token endpoint answered 502 -",
    ],
    [
      'an answer without an ID token',
      () => json(200, { access_token: 'ya29.x' }),
      "Google's token endpoint answered 200 without an ID token",
    ],
  ])('throws a GoogleTokenError when %s', async (_, answer, message) => {
    const failure = exchange(() => Promise.resolve(answer()))

    await expect(failure).rejects.toBeInstanceOf(GoogleTokenError)
    await expect(failure).rejects.toThrow(message)
    await expect(failure).rejects.not.toThrow(/the-code|the-verifier|shh/)
  })

  it('throws a GoogleTokenError when Google takes longer than the timeout', async () => {
    const failure = exchange(() =>
      Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError')),
    )

    await expect(failure).rejects.toBeInstanceOf(GoogleTokenError)
    await expect(failure).rejects.toThrow(
      "Google's token endpoint did not answer: The operation was aborted due to timeout",
    )
  })

  it('throws a GoogleTokenError naming the cause when Google cannot be reached', async () => {
    const failure = exchange(() =>
      Promise.reject(new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND') })),
    )

    await expect(failure).rejects.toBeInstanceOf(GoogleTokenError)
    await expect(failure).rejects.toThrow(
      "Google's token endpoint did not answer: fetch failed: getaddrinfo ENOTFOUND",
    )
  })
})
