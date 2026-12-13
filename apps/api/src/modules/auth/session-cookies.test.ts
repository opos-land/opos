import { describe, expect, it } from 'vitest'
import {
  clearSessionCookies,
  readSessionCookies,
  readSignedIn,
  setSessionCookies,
  setSignedInCookie,
} from './session-cookies'

const session = {
  access_token: 'access.jwt.token',
  refresh_token: 'refresh-token',
  expires_in: 900,
  expires_at: 1_900_000_900,
  token_type: 'bearer',
}

const local = { API_URL: 'http://api.opos.localhost:3001' }
const https = { API_URL: 'https://api.opos.land' }

interface Call {
  name: string
  value?: string
  options: Record<string, unknown>
}

function recorder() {
  const set: Call[] = []
  const cleared: Call[] = []
  return {
    set,
    cleared,
    res: {
      cookie: (name: string, value: string, options: Record<string, unknown>) => {
        set.push({ name, value, options })
      },
      clearCookie: (name: string, options: Record<string, unknown>) => {
        cleared.push({ name, options })
      },
    },
  }
}

describe('setSessionCookies', () => {
  // An admin signs in again every 30 minutes (docs/adr/0030), so the refresh cookie of the admin
  // application lives no longer than that.
  it('keeps the refresh cookie of the admin application for 30 minutes', () => {
    const { res, set } = recorder()

    setSessionCookies(res, 'admin', session, local, 1_900_000_000)

    expect(set.map((cookie) => [cookie.name, cookie.options.maxAge])).toEqual([
      ['opos_admin_access', 900_000],
      ['opos_admin_refresh', 30 * 60 * 1000],
    ])
  })

  it('sets the access and the refresh cookie of the application, and no Domain', () => {
    const { res, set } = recorder()

    setSessionCookies(res, 'panel', session, local, 1_900_000_000)

    expect(set).toEqual([
      {
        name: 'opos_access',
        value: 'access.jwt.token',
        options: { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 900_000, secure: false },
      },
      {
        name: 'opos_refresh',
        value: 'refresh-token',
        options: {
          httpOnly: true,
          sameSite: 'strict',
          path: '/',
          maxAge: 30 * 24 * 3600 * 1000,
          secure: false,
        },
      },
    ])
    expect(set.every(({ options }) => !('domain' in options))).toBe(true)
  })

  // Signed in to one, an account is signed in to the other (docs/ARCHITECTURE.md, Sessions and
  // sign-in).
  it('names one pair for the portal and the panel', () => {
    const portal = recorder()
    const panel = recorder()

    setSessionCookies(portal.res, 'portal', session, local, 1_900_000_000)
    setSessionCookies(panel.res, 'panel', session, local, 1_900_000_000)

    expect(portal.set.map(({ name }) => name)).toEqual(['opos_access', 'opos_refresh'])
    expect(panel.set).toEqual(portal.set)
  })

  it('ends the access cookie with the token, by its exp', () => {
    const { res, set } = recorder()

    setSessionCookies(res, 'portal', session, local, 1_900_000_400)

    expect(set[0]?.options.maxAge).toBe(500_000)
  })

  // Dev's hosts sit under opos.land too and could set a cookie for the whole domain, which a
  // browser refuses for a __Host- name (docs/ARCHITECTURE.md, Sessions and sign-in).
  it('names the pair __Host- over https, on the path / with no Domain', () => {
    const { res, set } = recorder()

    setSessionCookies(res, 'portal', session, https, 1_900_000_000)

    expect(set.map(({ name, options }) => [name, options.path, options.secure])).toEqual([
      ['__Host-opos_access', '/', true],
      ['__Host-opos_refresh', '/', true],
    ])
    expect(set.every(({ options }) => !('domain' in options))).toBe(true)
  })

  it('is Secure when API_URL is https, and only then', () => {
    const secure = recorder()
    const plain = recorder()

    setSessionCookies(secure.res, 'portal', session, https, 1_900_000_000)
    setSessionCookies(plain.res, 'portal', session, local, 1_900_000_000)

    expect(secure.set.map(({ options }) => options.secure)).toEqual([true, true])
    expect(plain.set.map(({ options }) => options.secure)).toEqual([false, false])
  })
})

describe('clearSessionCookies', () => {
  it('clears the pair of the application with the paths and attributes it was set with', () => {
    const { res, cleared } = recorder()

    clearSessionCookies(res, 'portal', https)

    expect(cleared).toEqual([
      {
        name: '__Host-opos_access',
        options: { httpOnly: true, sameSite: 'strict', path: '/', secure: true },
      },
      {
        name: '__Host-opos_refresh',
        options: { httpOnly: true, sameSite: 'strict', path: '/', secure: true },
      },
    ])
  })
})

describe('readSessionCookies', () => {
  const req = (cookie?: string) => ({ headers: cookie ? { cookie } : {} })

  it('reads one pair for the portal and the panel, and nothing of the admin application', () => {
    const cookie =
      'opos_access=s-a; opos_refresh=s-r; opos_admin_access=a-a; opos_admin_refresh=a-r'

    expect(readSessionCookies(req(cookie), 'portal', local)).toEqual({
      access: 's-a',
      refresh: 's-r',
    })
    expect(readSessionCookies(req(cookie), 'panel', local)).toEqual({
      access: 's-a',
      refresh: 's-r',
    })
    expect(readSessionCookies(req(cookie), 'admin', local)).toEqual({
      access: 'a-a',
      refresh: 'a-r',
    })
  })

  // What each application's pair was named before: a browser may still send them, and none is a
  // session.
  it('reads nothing from the names a pair of the portal or the panel once had', () => {
    const cookie = 'opos_portal_access=a; opos_portal_refresh=r; opos_panel_access=a'

    expect(readSessionCookies(req(cookie), 'portal', local)).toEqual({})
    expect(readSessionCookies(req(cookie), 'panel', local)).toEqual({})
  })

  it('leaves out what is missing', () => {
    expect(readSessionCookies(req(), 'portal', local)).toEqual({})
    expect(readSessionCookies(req('opos_refresh=r'), 'portal', local)).toEqual({
      refresh: 'r',
    })
  })

  it('decodes a value and ignores unrelated and malformed cookies', () => {
    expect(readSessionCookies(req('x=%E0%A4%A; opos_access=a%2Bb; y'), 'portal', local)).toEqual({
      access: 'a+b',
    })
  })

  it('reads only the __Host- pair over https, never a cookie another host could set', () => {
    const cookie = 'opos_access=tossed; opos_refresh=tossed'

    expect(readSessionCookies(req(cookie), 'portal', https)).toEqual({})
    expect(
      readSessionCookies(
        req(`${cookie}; __Host-opos_access=a; __Host-opos_refresh=r`),
        'portal',
        https,
      ),
    ).toEqual({ access: 'a', refresh: 'r' })
  })

  // The API sets each of its cookies once, on its own host: a second of the same name is one some
  // other host set, and which of the two a browser sends first is that host's to choose.
  it('takes no cookie of a name sent twice', () => {
    expect(
      readSessionCookies(req('opos_access=one; opos_refresh=r; opos_access=two'), 'portal', local),
    ).toEqual({ refresh: 'r' })
  })

  // A browser strips a space and a tab around a name, nothing else: a name that starts with
  // another blank is no __Host- name to it, whoever set it, and must be none to the API either.
  it.each(['00A0', 'FEFF', '2028', '3000'])(
    'reads no cookie whose name carries the blank U+%s',
    (code) => {
      const blank = String.fromCharCode(Number.parseInt(code, 16))
      expect(
        readSessionCookies(
          req(`${blank}__Host-opos_access=planted; __Host-opos_refresh=r`),
          'portal',
          https,
        ),
      ).toEqual({ refresh: 'r' })
      expect(
        readSessionCookies(req(`__Host-opos_access${blank}=planted`), 'portal', https),
      ).toEqual({})
    },
  )

  it('strips a space and a tab around a name and a value', () => {
    expect(
      readSessionCookies(req(' \topos_access\t = a \t;opos_refresh=r'), 'portal', local),
    ).toEqual({ access: 'a', refresh: 'r' })
  })
})

// The portal and the panel share a session, and a sign-in is recent to the portal only when it
// was made there (docs/ARCHITECTURE.md, Sessions and sign-in): the API keeps, in a cookie no page
// can read or write, where the browser last signed in, in which session and when. Without the
// session and the time, the record of one account's sign-in would stand for another's session.
const issued = (claims: object) =>
  `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(
    JSON.stringify(claims),
  ).toString('base64url')}.`

const signedInToken = issued({
  session_id: 'c0ffee00-0000-4000-8000-000000000001',
  amr: [
    { method: 'password', timestamp: 1_900_000_000 },
    { method: 'totp', timestamp: 1_900_000_060 },
  ],
})
const signedInValue = (app: string) => `${app}.c0ffee00-0000-4000-8000-000000000001.1900000060`

describe('setSignedInCookie', () => {
  it.each(['portal', 'panel'] as const)(
    'names %s, the session and its newest sign-in, for as long as the session lasts',
    (app) => {
      const { res, set } = recorder()

      setSignedInCookie(res, app, signedInToken, local)

      expect(set).toEqual([
        {
          name: 'opos_signed_in',
          value: signedInValue(app),
          options: {
            httpOnly: true,
            sameSite: 'strict',
            path: '/',
            maxAge: 30 * 24 * 3600 * 1000,
            secure: false,
          },
        },
      ])
    },
  )

  it('carries __Host- over https, on the path / with no Domain', () => {
    const { res, set } = recorder()

    setSignedInCookie(res, 'portal', signedInToken, https)

    expect(set.map(({ name, options }) => [name, options.path, options.secure])).toEqual([
      ['__Host-opos_signed_in', '/', true],
    ])
    expect(set.every(({ options }) => !('domain' in options))).toBe(true)
  })

  it('writes nothing for the admin application, whose session is its own', () => {
    const { res, set } = recorder()

    setSignedInCookie(res, 'admin', signedInToken, local)

    expect(set).toEqual([])
  })

  it.each([
    ['is no token', 'not-a-token'],
    ['names no session', issued({ amr: [{ method: 'password', timestamp: 1 }] })],
    ['records no sign-in', issued({ session_id: 'c0ffee00-0000-4000-8000-000000000001' })],
    [
      'names a session a cookie could not hold',
      issued({ session_id: 'a.b; c', amr: [{ method: 'password', timestamp: 1 }] }),
    ],
  ])('writes nothing from a token that %s', (_, token) => {
    const { res, set } = recorder()

    setSignedInCookie(res, 'portal', token, local)

    expect(set).toEqual([])
  })
})

describe('readSignedIn', () => {
  const req = (cookie?: string) => ({ headers: cookie ? { cookie } : {} })
  const sessionId = 'c0ffee00-0000-4000-8000-000000000001'

  it.each(['portal', 'panel'] as const)('reads a sign-in made in %s', (app) => {
    expect(readSignedIn(req(`opos_access=a; opos_signed_in=${signedInValue(app)}`), local)).toEqual(
      { app, sessionId, at: 1_900_000_060 },
    )
  })

  it.each([
    'admin',
    'cms',
    '',
    'portal',
    'Portal',
    `admin.${sessionId}.1`,
    `cms.${sessionId}.1`,
    `portal.${sessionId}`,
    `portal.${sessionId}.`,
    `portal.${sessionId}.soon`,
    `portal.${sessionId}.1.2`,
    `portal..1`,
  ])('reads nothing from %j', (value) => {
    expect(readSignedIn(req(`opos_signed_in=${value}`), local)).toBeUndefined()
  })

  it('reads nothing where there is no such cookie, or two of them', () => {
    expect(readSignedIn(req(), local)).toBeUndefined()
    expect(readSignedIn(req('opos_access=a'), local)).toBeUndefined()
    expect(
      readSignedIn(
        req(`opos_signed_in=${signedInValue('portal')}; opos_signed_in=${signedInValue('portal')}`),
        local,
      ),
    ).toBeUndefined()
  })

  it('reads only the __Host- name over https, never a cookie another host could set', () => {
    expect(readSignedIn(req(`opos_signed_in=${signedInValue('portal')}`), https)).toBeUndefined()
    expect(
      readSignedIn(
        req(
          `opos_signed_in=${signedInValue('panel')}; __Host-opos_signed_in=${signedInValue('portal')}`,
        ),
        https,
      )?.app,
    ).toBe('portal')
  })
})
