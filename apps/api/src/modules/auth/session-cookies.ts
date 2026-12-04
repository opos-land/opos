import { type Session } from '@supabase/auth-js'
import { type Application } from '../../common/http/application'
import { type Env } from '../../config/env'

const REFRESH_MAX_AGE_SECONDS = 30 * 24 * 3600

/**
 * How long an admin's sign-in opens the admin routes: 30 minutes, after which the admin signs in
 * again (docs/adr/0030-guard-admin-access-with-its-own-role-application-and-second-factor.md).
 * The refresh cookie of the admin application lives no longer.
 */
export const ADMIN_SESSION_SECONDS = 30 * 60

const refreshMaxAge = (app: Application) =>
  app === 'admin' ? ADMIN_SESSION_SECONDS : REFRESH_MAX_AGE_SECONDS

const isSecure = (env: Pick<Env, 'API_URL'>) => new URL(env.API_URL).protocol === 'https:'

/**
 * A cookie's name: `__Host-` over https, which a browser takes only from this host, `Secure`, on
 * the path `/` and with no `Domain`, so no other host under `opos.land`, Dev's among them, can
 * set one the API reads (docs/ARCHITECTURE.md, Sessions and sign-in). A browser refuses the prefix
 * without `Secure`, so local `http` keeps the plain name.
 */
export const cookieName = (name: string, env: Pick<Env, 'API_URL'>) =>
  isSecure(env) ? `__Host-${name}` : name

const names = (app: Application, env: Pick<Env, 'API_URL'>) => ({
  access: cookieName(`opos_${app}_access`, env),
  refresh: cookieName(`opos_${app}_refresh`, env),
})

type CookieOptions = {
  httpOnly: true
  sameSite: 'strict' | 'lax'
  path: string
  secure: boolean
  maxAge?: number
}

export interface CookieResponse {
  cookie(name: string, value: string, options: CookieOptions): unknown
  clearCookie(name: string, options: Omit<CookieOptions, 'maxAge'>): unknown
}

export interface CookieRequest {
  headers: Record<string, string | string[] | undefined>
}

/** Every cookie is `Secure` when the API is served over https, and on the path `/`. */
const attributes = (env: Pick<Env, 'API_URL'>) => ({
  httpOnly: true as const,
  sameSite: 'strict' as const,
  path: '/',
  secure: isSecure(env),
})

/**
 * Sets the session of `app`: the access token to its `exp`, the refresh token for 30
 * days, or 30 minutes in the admin application, on the API's own host with no `Domain`. Nothing
 * of another application's pair changes.
 */
export function setSessionCookies(
  res: CookieResponse,
  app: Application,
  session: Pick<Session, 'access_token' | 'refresh_token' | 'expires_in' | 'expires_at'>,
  env: Pick<Env, 'API_URL'>,
  now = Math.floor(Date.now() / 1000),
): void {
  const expiresAt = session.expires_at ?? now + session.expires_in
  const { access, refresh } = names(app, env)
  res.cookie(access, session.access_token, {
    ...attributes(env),
    maxAge: Math.max(0, expiresAt - now) * 1000,
  })
  res.cookie(refresh, session.refresh_token, {
    ...attributes(env),
    maxAge: refreshMaxAge(app) * 1000,
  })
}

/** Clears the pair of `app` with the attributes it was set with. */
export function clearSessionCookies(
  res: CookieResponse,
  app: Application,
  env: Pick<Env, 'API_URL'>,
): void {
  const { access, refresh } = names(app, env)
  res.clearCookie(access, attributes(env))
  res.clearCookie(refresh, attributes(env))
}

/** A cookie name as RFC 6265 has it: a token, with no blank, separator or byte above ASCII. */
const COOKIE_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/

/** What a browser strips around a cookie's name and value: a space and a tab, nothing else. */
const trimBlanks = (text: string) => text.replace(/^[ \t]+|[ \t]+$/g, '')

/**
 * The cookies of one `Cookie` header. A name that is no token is skipped, as is a bad value: the
 * header is read in latin1, and a byte a browser keeps in a name must not vanish here, or a cookie
 * another host set would pass for one of the API's. A name sent twice gives no cookie: the API sets
 * each of its own once, and which of two a browser sends first is the other host's to choose.
 */
export function parseCookies(header: string): Map<string, string> {
  const cookies = new Map<string, string>()
  const repeated = new Set<string>()
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    const name = trimBlanks(part.slice(0, separator))
    if (!COOKIE_NAME.test(name)) continue
    if (cookies.has(name) || repeated.has(name)) {
      cookies.delete(name)
      repeated.add(name)
      continue
    }
    try {
      cookies.set(name, decodeURIComponent(trimBlanks(part.slice(separator + 1))))
    } catch {
      // A value that is not valid percent-encoding is no session of ours; the name still counts.
      repeated.add(name)
    }
  }
  return cookies
}

/** The session cookies of `app` the request carries; the other application's are never read. */
export function readSessionCookies(
  req: CookieRequest,
  app: Application,
  env: Pick<Env, 'API_URL'>,
): { access?: string; refresh?: string } {
  const header = req.headers.cookie
  if (typeof header !== 'string') return {}
  const cookies = parseCookies(header)
  const { access, refresh } = names(app, env)
  return {
    ...(cookies.has(access) ? { access: cookies.get(access) } : {}),
    ...(cookies.has(refresh) ? { refresh: cookies.get(refresh) } : {}),
  }
}
