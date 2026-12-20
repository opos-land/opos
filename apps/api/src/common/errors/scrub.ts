import { type Event } from '@sentry/node'

/**
 * What an event keeps before it reaches the error tracker, the API's own and each frontend's alike
 * (docs/ARCHITECTURE.md, Environments): no request body, cookie, header, query or user, no trail
 * of what led to it, no address past its path, and no email address, token or secret in any text.
 * An event that loses too much is still an error with its stack; one that keeps too much is
 * personal data outside the database.
 */

const REDACTED = '[redacted]'

/** Fields that identify the event, never a person: kept as they are. */
const KEPT = new Set([
  'event_id',
  'timestamp',
  'start_timestamp',
  'platform',
  'level',
  'type',
  'environment',
])

/** The release is the commit the image was built from; a frontend's own value is not trusted. */
const COMMIT = /^[0-9a-f]{7,40}$/i

/**
 * The longest text the scrubber reads. A message, a stack line or an SQL statement seldom passes
 * 2 KB; 8 KB keeps all of that whole while bounding the work a text can cost, since the tunnel
 * admits events of up to 200 KB from anyone and the scrubber runs on the API's thread.
 */
const MAX_TEXT = 8192
const TRUNCATED = '…[truncated]'
/** The longest word a cut may split, an email address among them; it goes with the cut. */
const SPLIT_WORD_MAX = 640
/** Deeper than any event nests: what lies below is redacted rather than walked. */
const MAX_DEPTH = 32
/** A field that names the event is a number or a short word, an id, a level or a time. */
const KEPT_WORD = /^[\w.:+-]{1,64}$/

/** A key whose value is a secret or a person's, whatever it holds. */
const SENSITIVE_KEY =
  /^(password|passwd|secret|.*_secret|token|.*_token|api[_-]?key|authorization|cookies?|e-?mail)$/i

/*
 * Every pattern below is linear in the text: a quantifier is bounded or cannot fail after it
 * starts, so no text makes the engine backtrack over the same characters again and again.
 */

/** An address's query and fragment, which may carry a token or an email address. */
const URL_TAIL = /(\b[a-z][a-z0-9+.-]{0,31}:\/\/[^\s?#"'<>]*)(?:[?#][^\s"'<>)]*)?/gi
/** An address's user and password, between its scheme and its host. */
const USERINFO = /(\b[a-z][a-z0-9+.-]{0,31}:\/\/)[^\s/?#"'<>@]{1,256}@/gi
/** The value Postgres quotes when it cannot take it, which may be what a person typed. */
const REFUSED_INPUT =
  /\b(invalid input (?:syntax|value) for [^:\n]{1,128}: )"[^\n]{0,512}"(?=$|\s)/gm
const OUT_OF_RANGE = /\bvalue "[^\n]{0,512}?" (is out of range for )/g
/** What Postgres says of a unique key that already exists: its value may be a person's. */
const KEY_VALUE = /\bKey \(([^()\n]{1,128})\)=\([^\n]{0,512}?\)(?= already exists|$|\s)/g
/** The same for an address that is a path alone, standing where a word starts. */
const PATH_TAIL = /(?<=^|[\s"'(<=])(\/[^\s?#"'<>]*)(?:[?#][^\s"'<>)]*)?/g
const JWT = /\beyJ[\w-]*(?:\.[\w-]+){0,2}/g
const BEARER = /\b(Bearer|Basic)\s{1,16}[^\s"',;]+/gi
const ASSIGNMENT =
  /\b(password|passwd|secret|token|api[_-]?key|authorization|cookie)(["']?\s{0,16}[:=]\s{0,16})("[^"]*"|'[^']*'|[^\s"',;]+)/gi
/** A run of letters and digits long enough to be a key or a hash; a UUID's dashes break it. */
const OPAQUE = /\b[A-Za-z0-9_]{32,}\b/g

/** What an email address's local part and domain are made of. */
const LOCAL_CHAR = /[^\s@<>"'(),;:[\]]/
const LOCAL_MAX = 64
const DOMAIN = /(?:[\w-]{1,63}\.){1,8}[a-z]{2,63}/iy

/** Email addresses, found from each `@` outwards so that no start is tried twice. */
function redactEmails(text: string): string {
  let at = text.indexOf('@')
  if (at === -1) return text
  let out = ''
  let done = 0
  while (at !== -1) {
    let start = at
    while (start > done && at - start < LOCAL_MAX && LOCAL_CHAR.test(text.charAt(start - 1)))
      start--
    DOMAIN.lastIndex = at + 1
    const domain = start < at ? DOMAIN.exec(text) : null
    if (domain) {
      out += text.slice(done, start) + REDACTED
      done = at + 1 + domain[0].length
      at = text.indexOf('@', done)
    } else {
      at = text.indexOf('@', at + 1)
    }
  }
  return out + text.slice(done)
}

/** drizzle-orm puts every bound value after the statement: names, phones, free text. */
function cutQueryParams(text: string): string {
  const query = text.indexOf('Failed query:')
  if (query === -1) return text
  const params = text.indexOf('\nparams:', query)
  return params === -1 ? text : `${text.slice(0, params)}\nparams: ${REDACTED}`
}

/**
 * The text cut short without the word the cut split, at most SPLIT_WORD_MAX characters of it,
 * found by walking back from the end: a search tried from every place of the cut is quadratic.
 */
function withoutSplitWord(cut: string): string {
  const stop = Math.max(0, cut.length - SPLIT_WORD_MAX)
  let end = cut.length
  while (end > stop && !/\s/.test(cut[end - 1]!)) end--
  return cut.slice(0, end)
}

function scrubText(raw: string): string {
  const cut = cutQueryParams(raw)
  const text = cut.length > MAX_TEXT ? withoutSplitWord(cut.slice(0, MAX_TEXT)) : cut
  const scrubbed = redactEmails(
    text
      .replace(USERINFO, `$1${REDACTED}@`)
      .replace(URL_TAIL, '$1')
      .replace(PATH_TAIL, '$1')
      .replace(JWT, REDACTED)
      .replace(BEARER, `$1 ${REDACTED}`)
      .replace(ASSIGNMENT, `$1$2${REDACTED}`)
      .replace(KEY_VALUE, `Key ($1)=(${REDACTED})`)
      .replace(REFUSED_INPUT, `$1"${REDACTED}"`)
      .replace(OUT_OF_RANGE, `value "${REDACTED}" $1`),
  ).replace(OPAQUE, REDACTED)
  return text === cut ? scrubbed : scrubbed + TRUNCATED
}

/** Any value of an event, its keys scrubbed as its texts are. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubText(value)
  if (value === null || typeof value !== 'object') return value
  if (depth >= MAX_DEPTH) return REDACTED
  if (Array.isArray(value)) return value.map((inner: unknown) => scrubValue(inner, depth + 1))
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      scrubText(key),
      SENSITIVE_KEY.test(key) && inner != null ? REDACTED : scrubValue(inner, depth + 1),
    ]),
  )
}

/** A field that names the event as it may be kept, or undefined. */
export function keptField(value: unknown): string | number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && KEPT_WORD.test(value)) return value
  return undefined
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
    if (key === 'release') {
      if (typeof value === 'string' && COMMIT.test(value)) scrubbed.release = value
      continue
    }
    if (KEPT.has(key)) {
      const kept = keptField(value)
      if (kept !== undefined) scrubbed[key] = kept
      continue
    }
    scrubbed[key] = scrubValue(value)
  }
  return scrubbed as T
}
