import { unauthenticated, unavailable } from '../../common/errors/api-error'
import { type AccessTokenVerifier } from '../../common/guards/access-token'
import {
  type CredentialEnv,
  credentialOf,
  verifyOnce,
} from '../../common/guards/request-credential'
import { Slots } from '../../common/http/slots'
import { type RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'

/** How many uploads a process reads and handles at once, in all and of one account. */
export const UPLOAD_SLOTS = 4
export const UPLOAD_SLOTS_PER_ACCOUNT = 2
/** How long an upload waits for a slot before it is answered 503. */
export const UPLOAD_SLOT_WAIT_MS = 10_000

interface Request {
  headers: Record<string, string | string[] | undefined>
}

/**
 * Lets an upload's body be read, or throws the answer it gets instead: a slot, released once.
 * `left` gives the wait for a slot up when the client went away.
 */
export type AdmitUpload = (req: Request, left?: AbortSignal) => Promise<() => void>

/**
 * Admits the body of an upload before a byte of it is read: every route that takes a file asks a
 * session, so a request with none, or with an account out of uploads, is answered from its headers
 * alone. The token is checked once for the request, and the guard reuses the outcome. An admitted
 * upload holds a slot until its response ends, so that a process holds a few bodies of this size
 * at once.
 */
export function uploadAdmission(
  env: CredentialEnv,
  verifier: AccessTokenVerifier,
  limiter: Pick<RouteRateLimiter, 'check'>,
  slots = new Slots(UPLOAD_SLOTS, UPLOAD_SLOTS_PER_ACCOUNT, UPLOAD_SLOT_WAIT_MS, 'uploads'),
): AdmitUpload {
  return async (req, left) => {
    const token = credentialOf(req, env)
    if (!token) throw unauthenticated('Missing session')
    const check = await verifyOnce(req, verifier, token)
    if (check.status === 'unavailable') throw unavailable()
    if (check.status === 'invalid') {
      throw unauthenticated('Invalid or expired token, or no account id in it')
    }
    // The account's id is its token's subject: the tracker FilesService.receive spends.
    limiter.check('uploads', `account:${check.payload.sub}`)
    return slots.take(check.payload.sub, left)
  }
}
