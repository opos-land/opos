import { describe, expect, it } from 'vitest'
import { clearSessionCookies, readSessionCookies, setSessionCookies } from './session-cookies'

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
        name: 'opos_panel_access',
        value: 'access.jwt.token',
        options: { httpOnly: true, sameSite: 'strict', path: '/', maxAge: 900_000, secure: false },
      },
      {
        name: 'opos_panel_refresh',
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

  it('names the portal pair for the portal', () => {
    const { res, set } = recorder()

    setSessionCookies(res, 'portal', session, local, 1_900_000_000)

    expect(set.map(({ name }) => name)).toEqual(['opos_portal_access', 'opos_portal_refresh'])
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
      ['__Host-opos_portal_access', '/', true],
      ['__Host-opos_portal_refresh', '/', true],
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
        name: '__Host-opos_portal_access',
        options: { httpOnly: true, sameSite: 'strict', path: '/', secure: true },
      },
      {
        name: '__Host-opos_portal_refresh',
        options: { httpOnly: true, sameSite: 'strict', path: '/', secure: true },
      },
    ])
  })
})

describe('readSessionCookies', () => {
  const req = (cookie?: string) => ({ headers: cookie ? { cookie } : {} })

  it("reads the application's own pair and nothing of the other", () => {
    const cookie =
      'opos_portal_access=p-a; opos_portal_refresh=p-r; opos_panel_access=n-a; opos_panel_refresh=n-r'

    expect(readSessionCookies(req(cookie), 'portal', local)).toEqual({
      access: 'p-a',
      refresh: 'p-r',
    })
    expect(readSessionCookies(req(cookie), 'panel', local)).toEqual({
      access: 'n-a',
      refresh: 'n-r',
    })
  })

  it('leaves out what is missing', () => {
    expect(readSessionCookies(req(), 'portal', local)).toEqual({})
    expect(readSessionCookies(req('opos_portal_refresh=r'), 'portal', local)).toEqual({
      refresh: 'r',
    })
  })

  it('decodes a value and ignores unrelated and malformed cookies', () => {
    expect(
      readSessionCookies(req('x=%E0%A4%A; opos_portal_access=a%2Bb; y'), 'portal', local),
    ).toEqual({
      access: 'a+b',
    })
  })

  it('reads only the __Host- pair over https, never a cookie another host could set', () => {
    const cookie = 'opos_portal_access=tossed; opos_portal_refresh=tossed'

    expect(readSessionCookies(req(cookie), 'portal', https)).toEqual({})
    expect(
      readSessionCookies(
        req(`${cookie}; __Host-opos_portal_access=a; __Host-opos_portal_refresh=r`),
        'portal',
        https,
      ),
    ).toEqual({ access: 'a', refresh: 'r' })
  })

  // The API sets each of its cookies once, on its own host: a second of the same name is one some
  // other host set, and which of the two a browser sends first is that host's to choose.
  it('takes no cookie of a name sent twice', () => {
    expect(
      readSessionCookies(
        req('opos_portal_access=one; opos_portal_refresh=r; opos_portal_access=two'),
        'portal',
        local,
      ),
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
          req(`${blank}__Host-opos_portal_access=planted; __Host-opos_portal_refresh=r`),
          'portal',
          https,
        ),
      ).toEqual({ refresh: 'r' })
      expect(
        readSessionCookies(req(`__Host-opos_portal_access${blank}=planted`), 'portal', https),
      ).toEqual({})
    },
  )

  it('strips a space and a tab around a name and a value', () => {
    expect(
      readSessionCookies(
        req(' \topos_portal_access\t = a \t;opos_portal_refresh=r'),
        'portal',
        local,
      ),
    ).toEqual({ access: 'a', refresh: 'r' })
  })
})
