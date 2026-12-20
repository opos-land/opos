/**
 * An envelope of the Sentry SDKs: a header of JSON on its own line, then items, each a header of
 * JSON on its own line and a payload, of the header's `length` in bytes when it names one, else
 * the rest of its line.
 */
export interface Envelope {
  header: Record<string, unknown>
  items: { header: Record<string, unknown>; payload: Buffer }[]
}

const NEWLINE = 0x0a

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

/** The envelope the bytes hold, or null when they hold none. */
export function parseEnvelope(body: Buffer): Envelope | null {
  let offset = 0
  const line = () => {
    const end = body.indexOf(NEWLINE, offset)
    const stop = end === -1 ? body.length : end
    const bytes = body.subarray(offset, stop)
    offset = end === -1 ? body.length : end + 1
    return bytes
  }
  const json = (bytes: Buffer): Record<string, unknown> | null => {
    try {
      const value: unknown = JSON.parse(bytes.toString('utf8'))
      return isObject(value) ? value : null
    } catch {
      return null
    }
  }

  const header = json(line())
  if (!header) return null
  const items: Envelope['items'] = []
  while (offset < body.length) {
    const headerLine = line()
    if (headerLine.length === 0) continue
    const itemHeader = json(headerLine)
    if (!itemHeader || typeof itemHeader.type !== 'string') return null
    const { length } = itemHeader
    let payload: Buffer
    if (typeof length === 'number') {
      if (!Number.isInteger(length) || length < 0 || offset + length > body.length) return null
      payload = body.subarray(offset, offset + length)
      offset += length
      if (body[offset] === NEWLINE) offset += 1
    } else {
      payload = line()
    }
    items.push({ header: itemHeader, payload })
  }
  return { header, items }
}

/** The envelope as the bytes the tracker takes. */
export function serializeEnvelope({ header, items }: Envelope): Buffer {
  return Buffer.from(
    [header, ...items.flatMap((item) => [item.header, item.payload.toString('utf8')])]
      .map((part) => (typeof part === 'string' ? part : JSON.stringify(part)))
      .join('\n'),
    'utf8',
  )
}
