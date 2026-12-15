import { createHmac, timingSafeEqual } from 'node:crypto'

/** How far a notification's timestamp may be from the API's clock, either way, in seconds. */
export const TOLERANCE_SECONDS = 300

/** The HMAC Stripe signs a notification with: of the timestamp, a dot and the bytes as sent. */
const hmacOf = (raw: Buffer, secret: string, timestamp: string) =>
  createHmac('sha256', secret).update(`${timestamp}.`).update(raw).digest()

/** The `Stripe-Signature` header of a notification: for the tests and the stand-in alone. */
export function signatureHeader(raw: Buffer, secret: string, timestamp: number): string {
  return `t=${timestamp},v1=${hmacOf(raw, secret, String(timestamp)).toString('hex')}`
}

/**
 * The event a notification carries, once its signature holds
 * (docs/specs/0032-stripe.md, N1): one of its `v1` signatures is the HMAC with SHA-256 of its
 * timestamp and the bytes as they came, with the endpoint's signing secret, and the timestamp is
 * within five minutes of `now`. Undefined otherwise, or when the bytes are not JSON. Nothing of
 * the header or the bytes is logged.
 */
export function signedEvent(
  raw: Buffer | undefined,
  header: string | string[] | undefined,
  secret: string,
  now: Date,
): unknown {
  const value = Array.isArray(header) ? header[0] : header
  if (!raw || !value) return undefined
  const parts = value.split(',').map((part) => {
    const at = part.indexOf('=')
    return at < 0 ? ['', ''] : [part.slice(0, at).trim(), part.slice(at + 1).trim()]
  })
  const timestamp = parts.find(([name]) => name === 't')?.[1]
  if (!timestamp || !/^\d{1,12}$/.test(timestamp)) return undefined
  if (Math.abs(now.getTime() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) return undefined
  const expected = hmacOf(raw, secret, timestamp)
  const holds = parts.some(([name, signature]) => {
    if (name !== 'v1' || !/^[0-9a-f]{64}$/.test(signature!)) return false
    return timingSafeEqual(Buffer.from(signature!, 'hex'), expected)
  })
  if (!holds) return undefined
  try {
    return JSON.parse(raw.toString('utf8')) as unknown
  } catch {
    return undefined
  }
}
