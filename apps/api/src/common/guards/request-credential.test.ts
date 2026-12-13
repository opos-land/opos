import { describe, expect, it, vi } from 'vitest'
import { type AccessTokenVerifier, type TokenCheck } from './access-token'
import { credentialOf, verifyOnce } from './request-credential'

const env = {
  PORTAL_URL: 'https://opos.land',
  PANEL_URL: 'https://panel.opos.land',
  API_URL: 'http://api.opos.localhost:3001',
}
const https = { ...env, API_URL: 'https://api.opos.land' }
const withAdmin = { ...env, ADMIN_URL: 'https://admin.opos.land' }

const req = (headers: Record<string, string>) => ({ headers })

describe('credentialOf', () => {
  // The portal and the panel share one session; the admin application keeps a pair of its own
  // (docs/ARCHITECTURE.md, Sessions and sign-in).
  it('reads one access cookie for the portal and the panel, and its own for the admin application', () => {
    const cookie = 'opos_access=token; opos_admin_access=admin-token'

    expect(credentialOf(req({ cookie, origin: 'https://opos.land' }), withAdmin)).toBe('token')
    expect(credentialOf(req({ cookie, origin: 'https://panel.opos.land' }), withAdmin)).toBe(
      'token',
    )
    expect(credentialOf(req({ cookie, origin: 'https://admin.opos.land' }), withAdmin)).toBe(
      'admin-token',
    )
  })

  it('ignores Authorization: Bearer, with the cookie or without', () => {
    const cookie = 'opos_access=from-cookie'
    const authorization = 'Bearer from-header'

    expect(credentialOf(req({ cookie, origin: 'https://opos.land', authorization }), env)).toBe(
      'from-cookie',
    )
    expect(credentialOf(req({ authorization }), env)).toBe(undefined)
    expect(credentialOf(req({ origin: 'https://opos.land', authorization }), env)).toBe(undefined)
  })

  it.each([
    ['no Origin', {}],
    ['a foreign Origin', { origin: 'https://evil.example' }],
    ['a sibling subdomain', { origin: 'https://api.opos.land' }],
  ])('takes no session cookie with %s', (_, headers) => {
    expect(credentialOf(req({ cookie: 'opos_access=token', ...headers }), env)).toBe(undefined)
  })

  it('reads the __Host- access cookie over https, never a plain one of the same name', () => {
    const origin = 'https://opos.land'

    expect(credentialOf(req({ cookie: 'opos_access=tossed', origin }), https)).toBe(undefined)
    expect(
      credentialOf(req({ cookie: 'opos_access=tossed; __Host-opos_access=token', origin }), https),
    ).toBe('token')
  })

  it("never reads the refresh cookie or the admin application's pair", () => {
    expect(
      credentialOf(
        req({
          cookie: 'opos_refresh=r; opos_admin_access=other',
          origin: 'https://opos.land',
        }),
        withAdmin,
      ),
    ).toBe(undefined)
  })

  it('reads nothing of the shared pair for the admin application', () => {
    expect(
      credentialOf(
        req({ cookie: 'opos_access=token', origin: 'https://admin.opos.land' }),
        withAdmin,
      ),
    ).toBe(undefined)
  })
})

describe('verifyOnce', () => {
  const verifying = (check: TokenCheck) => ({
    verify: vi.fn<AccessTokenVerifier['verify']>(() => Promise.resolve(check)),
    loadKeys: vi.fn(() => Promise.resolve()),
    close: vi.fn(),
  })

  it.each<TokenCheck>([
    { status: 'valid', payload: { sub: 'a' } },
    { status: 'invalid' },
    { status: 'unavailable' },
  ])('asks the verifier once per request and token for %j', async (check) => {
    const verifier = verifying(check)
    const request = req({})

    const first = await verifyOnce(request, verifier, 'token')
    const second = await verifyOnce(request, verifier, 'token')

    expect(first).toEqual(check)
    expect(second).toBe(first)
    expect(verifier.verify).toHaveBeenCalledTimes(1)
  })

  it('shares nothing between two requests or two tokens', async () => {
    const verifier = verifying({ status: 'invalid' })
    const request = req({})

    await verifyOnce(request, verifier, 'one')
    await verifyOnce(request, verifier, 'two')
    await verifyOnce(req({}), verifier, 'one')

    expect(verifier.verify).toHaveBeenCalledTimes(3)
  })

  it('shares the outcome of a verification still running', async () => {
    const verifier = verifying({ status: 'unavailable' })
    const request = req({})

    await Promise.all([
      verifyOnce(request, verifier, 'token'),
      verifyOnce(request, verifier, 'token'),
    ])

    expect(verifier.verify).toHaveBeenCalledTimes(1)
  })
})
