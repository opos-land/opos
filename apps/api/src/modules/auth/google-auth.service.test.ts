import { describe, expect, it } from 'vitest'
import {
  failureCode,
  GOOGLE_COOKIE_MAX_AGE_MS,
  GOOGLE_FLOW_MS,
  googleCookieName,
  googleFlowExpired,
  googleCookieValue,
  parseGoogleCookie,
  returnPath,
  statesMatch,
} from './google-auth.service'

const env = { PORTAL_URL: 'https://opos.land', PANEL_URL: 'https://panel.opos.land' }
const VERIFIER = 'v'.repeat(64)
const STATE = 's'.repeat(43)
const NONCE = 'n'.repeat(43)

describe('returnPath', () => {
  it.each([
    ['/account', '/account'],
    ['/account?confirm=deletion', '/account?confirm=deletion'],
    ['/invitation?token=abc', '/invitation?token=abc'],
    ['/a/../b', '/b'],
    ['/%5Cevil.example', '/%5Cevil.example'],
  ])('keeps the path %s of the application', (redirect, expected) => {
    expect(returnPath('portal', redirect, env)).toBe(expected)
  })

  it.each([
    'https://evil.example/x',
    'https://opos.land/x',
    '//evil.example',
    '//evil.example/account',
    '///evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/a/..//evil.example',
    '/.//evil.example',
    '/%2e%2e//evil.example',
    'javascript:alert(1)',
    'account',
    '',
    undefined,
    ['/account'],
    42,
  ])('takes the start page instead of %j', (redirect) => {
    expect(returnPath('portal', redirect, env)).toBe('/')
  })
})

describe('parseGoogleCookie', () => {
  const now = 1_000_000
  const valid = {
    verifier: VERIFIER,
    state: STATE,
    nonce: NONCE,
    app: 'panel',
    path: '/invitation',
    expiresAt: now + 1,
  }
  const cookie = (value: unknown) => JSON.stringify(value)

  it('reads what googleCookieValue wrote', () => {
    const value = googleCookieValue(
      { verifier: VERIFIER, state: STATE, nonce: NONCE, app: 'portal', path: '/a' },
      now,
    )

    expect(parseGoogleCookie(value)).toEqual({
      verifier: VERIFIER,
      state: STATE,
      nonce: NONCE,
      app: 'portal',
      path: '/a',
      expiresAt: now + GOOGLE_FLOW_MS,
    })
  })

  it('holds a flow of 10 minutes in a cookie that outlives it', () => {
    expect(GOOGLE_FLOW_MS).toBe(600_000)
    expect(GOOGLE_COOKIE_MAX_AGE_MS).toBe(3_600_000)
  })

  it('is expired once expiresAt has come, but still names its application', () => {
    expect(googleFlowExpired(valid, now)).toBe(false)
    expect(googleFlowExpired({ ...valid, expiresAt: now }, now)).toBe(true)
    expect(parseGoogleCookie(cookie({ ...valid, expiresAt: now - 1 }))).toMatchObject({
      app: 'panel',
    })
  })

  it.each([
    ['no cookie', undefined],
    ['text', 'abc'],
    ['an array', '[]'],
    ['null', 'null'],
    ['no verifier', cookie({ ...valid, verifier: undefined })],
    ['an empty verifier', cookie({ ...valid, verifier: '' })],
    ['a verifier with a slash', cookie({ ...valid, verifier: `${VERIFIER}/recovery` })],
    ['a verifier that is no string', cookie({ ...valid, verifier: 5 })],
    ['no state', cookie({ ...valid, state: undefined })],
    ['a short state', cookie({ ...valid, state: 's'.repeat(42) })],
    ['a state with a space', cookie({ ...valid, state: `${STATE} x` })],
    ['no nonce', cookie({ ...valid, nonce: undefined })],
    ['a nonce that is no string', cookie({ ...valid, nonce: 7 })],
    ['a nonce with a quote', cookie({ ...valid, nonce: `${NONCE}"` })],
    ['another application', cookie({ ...valid, app: 'cms' })],
    ['a path that is no string', cookie({ ...valid, path: 5 })],
    ['an expiry that is no number', cookie({ ...valid, expiresAt: '9999999' })],
    [
      'an expiry that is not finite',
      cookie({ ...valid, expiresAt: 0 }).replace('"expiresAt":0', '"expiresAt":1e999'),
    ],
  ])('refuses %s', (_, value) => {
    expect(parseGoogleCookie(value)).toBeNull()
  })
})

describe('statesMatch', () => {
  it('takes the state of the flow', () => {
    expect(statesMatch(STATE, STATE)).toBe(true)
  })

  it.each([
    ['another state', 'S'.repeat(43)],
    ['a longer state', `${STATE}s`],
    ['a shorter state', STATE.slice(1)],
    ['an empty state', ''],
    ['no state', undefined],
    ['a list of states', [STATE]],
  ])('refuses %s', (_, given) => {
    expect(statesMatch(STATE, given)).toBe(false)
  })
})

describe('failureCode', () => {
  it('passes on over_request_rate_limit, the one refusal of the grant the contract shares', () => {
    expect(failureCode('over_request_rate_limit')).toBe('auth.over_request_rate_limit')
  })

  it.each([
    'access_denied',
    'invalid_grant',
    'signup_disabled',
    'user_banned',
    'provider_disabled',
    'provider_email_needs_verification',
    'email_exists',
    'unexpected_failure',
    'google-failed',
    '../../x',
    '<script>',
    '',
    undefined,
    ['over_request_rate_limit'],
  ])('answers auth.google-failed to %j', (code) => {
    expect(failureCode(code)).toBe('auth.google-failed')
  })
})

describe('googleCookieName', () => {
  // A host under opos.land could otherwise set its own flow for the whole domain and sign the
  // visitor in to its account (docs/ARCHITECTURE.md, Sessions and sign-in).
  it('is __Host- over https and plain on local http', () => {
    expect(googleCookieName({ API_URL: 'https://api.opos.land' })).toBe('__Host-opos_google')
    expect(googleCookieName({ API_URL: 'http://api.opos.localhost:3001' })).toBe('opos_google')
  })
})
