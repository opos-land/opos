import { type Event } from '@sentry/node'

/**
 * What an event keeps before it reaches the error tracker, the API's own and each frontend's alike
 * (docs/ARCHITECTURE.md, Environments): no request body, cookie, header, query or user, no trail
 * of what led to it, no address past its path, and no email address, token or secret in any text.
 * An event that loses too much is still an error with its stack; one that keeps too much is
 * personal data outside the database.
 */

const REDACTED = '[redacted]'

/** Fields that identify the event or the code, never a person: kept as they are. */
const KEPT = new Set([
  'event_id',
  'release',
  'dist',
  'environment',
  'timestamp',
  'start_timestamp',
  'platform',
  'level',
  'type',
  'sdk',
  'debug_meta',
  'fingerprint',
])

/** A key whose value is a secret or a person's, whatever it holds. */
const SENSITIVE_KEY =
  /^(password|passwd|secret|.*_secret|token|.*_token|api[_-]?key|authorization|cookies?|e-?mail)$/i

/** An address's query and fragment, which may carry a token or an email address. */
const URL_TAIL = /(\b[a-z][\w+.-]*:\/\/[^\s?#"'<>]*)[?#][^\s"'<>]*/gi
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g
const BEARER = /\b(Bearer|Basic)\s+[^\s"',;]+/gi
const ASSIGNMENT =
  /\b(password|passwd|secret|token|api[_-]?key|authorization)(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s"',;]+)/gi
const EMAIL = /[^\s@<>"'(),;:[\]]+@[^\s@<>"'(),;:[\]]+\.[a-z]{2,}/gi
/** A run of letters and digits long enough to be a key or a hash; a UUID's dashes break it. */
const OPAQUE = /\b[A-Za-z0-9_]{32,}\b/g

function scrubText(text: string): string {
  return text
    .replace(URL_TAIL, '$1')
    .replace(JWT, REDACTED)
    .replace(BEARER, `$1 ${REDACTED}`)
    .replace(ASSIGNMENT, `$1$2${REDACTED}`)
    .replace(EMAIL, REDACTED)
    .replace(OPAQUE, REDACTED)
}

function scrubValue(value: unknown): unknown {
  if (typeof value === 'string') return scrubText(value)
  if (Array.isArray(value)) return value.map(scrubValue)
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        SENSITIVE_KEY.test(key) && inner != null ? REDACTED : scrubValue(inner),
      ]),
    )
  }
  return value
}

/** The event as the tracker may keep it. */
export function scrubEvent<T extends Event>(event: T): T {
  const scrubbed: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(event)) {
    if (key === 'user' || key === 'breadcrumbs' || value === undefined) continue
    if (key === 'request') {
      const { url, method } = (value ?? {}) as { url?: unknown; method?: unknown }
      scrubbed.request = {
        ...(typeof url === 'string' ? { url: scrubText(url) } : {}),
        ...(typeof method === 'string' ? { method } : {}),
      }
      continue
    }
    scrubbed[key] = KEPT.has(key) ? value : scrubValue(value)
  }
  return scrubbed as T
}
