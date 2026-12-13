import { createHash, randomBytes } from 'node:crypto'

/** Google's endpoints, as its discovery document names them. */
export const GOOGLE_AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'

/** How long the exchange of a code may take before the API gives up on it. */
export const GOOGLE_TOKEN_TIMEOUT_MS = 10_000

/** The scopes of a sign-in: who the person is, their email address and their name. */
const SCOPES = 'openid email profile'

/** A short machine code such as `invalid_grant`; anything else is not worth a log line. */
const LOGGABLE_CODE = /^[a-z0-9_]{1,64}$/

/** 32 random bytes as 43 characters of base64url: a PKCE verifier, a state or a nonce. */
export const randomToken = () => randomBytes(32).toString('base64url')

/** The S256 challenge of a PKCE verifier (RFC 7636). */
export const codeChallenge = (verifier: string) =>
  createHash('sha256').update(verifier).digest('base64url')

/**
 * What Google gets for a nonce: its SHA-256 in lowercase hex, which Supabase Auth's `id_token`
 * grant computes from the nonce it is handed and compares with the ID token's.
 */
export const nonceHash = (nonce: string) => createHash('sha256').update(nonce).digest('hex')

/** The address of Google's authorization endpoint that asks for a code for this flow. */
export function googleAuthorizationUrl(flow: {
  clientId: string
  redirectUri: string
  verifier: string
  state: string
  nonce: string
}): string {
  const query = new URLSearchParams({
    client_id: flow.clientId,
    redirect_uri: flow.redirectUri,
    response_type: 'code',
    scope: SCOPES,
    code_challenge: codeChallenge(flow.verifier),
    code_challenge_method: 'S256',
    state: flow.state,
    nonce: nonceHash(flow.nonce),
  })
  return `${GOOGLE_AUTHORIZATION_URL}?${query.toString()}`
}

/**
 * A failure of the exchange, whose message names Google's status and code or the cause of no
 * answer, never what was sent: the code, the verifier and the client secret stay out of it.
 */
export class GoogleTokenError extends Error {
  override readonly name = 'GoogleTokenError'
}

/** What the exchange gives Supabase Auth: the ID token, and the access token issued with it. */
export interface GoogleTokens {
  idToken: string
  accessToken: string | undefined
}

/** Exchanges a code at Google's token endpoint, with the client's secret and the verifier. */
export async function exchangeGoogleCode(
  exchange: {
    clientId: string
    clientSecret: string
    redirectUri: string
    code: string
    verifier: string
  },
  fetcher: typeof fetch = fetch,
): Promise<GoogleTokens> {
  let response: Response
  try {
    response = await fetcher(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: exchange.code,
        code_verifier: exchange.verifier,
        client_id: exchange.clientId,
        client_secret: exchange.clientSecret,
        redirect_uri: exchange.redirectUri,
      }).toString(),
      signal: AbortSignal.timeout(GOOGLE_TOKEN_TIMEOUT_MS),
      // A redirect would carry the client secret to another host
      redirect: 'error',
    })
  } catch (error) {
    const cause =
      error instanceof Error && error.cause instanceof Error ? `: ${error.cause.message}` : ''
    const message = error instanceof Error ? `${error.message}${cause}` : 'unknown failure'
    throw new GoogleTokenError(`Google's token endpoint did not answer: ${message}`)
  }

  const body = (await response.json().catch(() => undefined)) as Record<string, unknown> | undefined
  if (!response.ok) {
    const code =
      typeof body?.error === 'string' && LOGGABLE_CODE.test(body.error) ? body.error : '-'
    throw new GoogleTokenError(`Google's token endpoint answered ${response.status} ${code}`)
  }
  if (typeof body?.id_token !== 'string' || body.id_token === '') {
    throw new GoogleTokenError(
      `Google's token endpoint answered ${response.status} without an ID token`,
    )
  }
  return {
    idToken: body.id_token,
    accessToken: typeof body.access_token === 'string' ? body.access_token : undefined,
  }
}
