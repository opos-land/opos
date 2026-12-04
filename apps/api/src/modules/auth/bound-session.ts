import { type GoTrueClient } from '@supabase/auth-js'
import { decodeJwt, type JWTPayload } from 'jose'
import { unauthenticated } from '../../common/errors/api-error'

/**
 * How long before its access token ends a session is refreshed here: auth-js refreshes one by
 * itself within 90 seconds of its end, and the work after the check must not reach that point.
 */
const REFRESH_AHEAD_SECONDS = 150

/** The data of a Supabase Auth answer, or the error it reported. */
function unwrap<T>(result: { data: T; error: Error | null }): T {
  if (result.error) throw result.error
  return result.data
}

function claimsOf(token: string | undefined): JWTPayload {
  try {
    return token ? decodeJwt(token) : {}
  } catch {
    return {}
  }
}

/**
 * Puts the session of a request's cookies into `client`, and refuses with 401 unless the session it
 * then holds is the one of the access cookie the guard verified: the same account and the same
 * session. The browser sends the access and refresh cookies apart, and auth-js keeps any pair it
 * is given; near the end of the access token it refreshes by itself, with that refresh token, and
 * goes on as whichever session the token belongs to. So a session near its end is refreshed here,
 * before any work, and checked after.
 */
export async function bindSession(client: GoTrueClient, access: string, refresh: string) {
  unwrap(await client.setSession({ access_token: access, refresh_token: refresh }))
  const loaded = await client.getSession()
  if (loaded.error) throw loaded.error
  let held = claimsOf(loaded.data.session?.access_token)
  if (held.exp === undefined || held.exp - Date.now() / 1000 < REFRESH_AHEAD_SECONDS) {
    const refreshed = await client.refreshSession()
    if (refreshed.error) throw refreshed.error
    held = claimsOf(refreshed.data.session?.access_token)
  }
  const own = claimsOf(access)
  if (typeof own.sub !== 'string' || held.sub !== own.sub || held.session_id !== own.session_id) {
    throw unauthenticated('The session cookies are of different sessions')
  }
}
