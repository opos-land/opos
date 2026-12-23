import { describe, expect, it } from 'vitest'
import { scrubEvent } from './scrub'

const COMMIT = 'afcc435f75d2b50ee45b1e9cc353302cfead1dbc'
const EVENT_ID = '0123456789abcdef0123456789abcdef'
const JWT = 'eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLXZhbHVlLWhlcmU'

describe('scrubEvent', () => {
  it('drops what a request carries: body, cookies, headers, query and environment', () => {
    const event = scrubEvent({
      request: {
        url: 'https://panel.opos.land/edycje/12?q=jan@example.com#token=abc',
        method: 'POST',
        data: { email: 'jan@example.com', password: 'hunter2' },
        cookies: { opos_access: JWT },
        headers: { authorization: `Bearer ${JWT}`, cookie: `opos_access=${JWT}` },
        query_string: 'q=jan@example.com',
        env: { REMOTE_ADDR: '203.0.113.7' },
      },
    })
    expect(event.request).toEqual({ url: 'https://panel.opos.land/edycje/12', method: 'POST' })
  })

  it('drops the user and the breadcrumbs', () => {
    const event = scrubEvent({
      user: { id: 'u1', email: 'jan@example.com', ip_address: '203.0.113.7' },
      breadcrumbs: [{ message: 'clicked', data: { url: '/x?token=1' } }],
    })
    expect(event).toEqual({})
  })

  it('cuts the query and the fragment off every address in the text', () => {
    const event = scrubEvent({
      message: 'GET https://api.opos.land/me?code=123456 failed, from https://opos.land/a#token=x',
    })
    expect(event.message).toBe('GET https://api.opos.land/me failed, from https://opos.land/a')
  })

  it('redacts email addresses, tokens and secrets wherever they stand', () => {
    const event = scrubEvent({
      exception: {
        values: [
          {
            type: 'Error',
            value: `No account for Jan.Kowalski+x@example.co.uk with Bearer ${JWT}`,
            stacktrace: {
              frames: [
                {
                  filename: 'app:///assets/index-BX3fa2Kd.js',
                  function: 'placeOrder',
                  lineno: 1,
                  pre_context: ['const password = "hunter2"', `token: ${'ab'.repeat(18)}`],
                },
              ],
            },
          },
        ],
      },
      extra: { note: `token=${JWT}`, nested: [{ email: 'anna@example.pl' }] },
      tags: { route: 'POST /orders' },
      contexts: { app: { secret: 'k3y-value', api_key: 'sk_live_abc' } },
    })
    const [exception] = event.exception?.values ?? []
    expect(exception?.value).toBe('No account for [redacted] with Bearer [redacted]')
    expect(exception?.stacktrace?.frames?.[0]).toMatchObject({
      filename: 'app:///assets/index-BX3fa2Kd.js',
      function: 'placeOrder',
      pre_context: ['const password = [redacted]', 'token: [redacted]'],
    })
    expect(event.extra).toEqual({ note: 'token=[redacted]', nested: [{ email: '[redacted]' }] })
    expect(event.tags).toEqual({ route: 'POST /orders' })
    expect(event.contexts).toEqual({ app: { secret: '[redacted]', api_key: '[redacted]' } })
  })

  it('keeps identifiers: the event, the release, a UUID and the debug IDs', () => {
    const event = scrubEvent({
      event_id: EVENT_ID,
      release: COMMIT,
      message: 'Order 3f1c9a52-7d4e-4b8a-9c21-5e6f7a8b9c0d is gone',
      debug_meta: {
        images: [
          {
            type: 'sourcemap',
            debug_id: 'c0ffee00-0000-4000-8000-000000000001',
            code_file: 'app:///assets/index.js',
          },
        ],
      },
    })
    expect(event).toEqual({
      event_id: EVENT_ID,
      release: COMMIT,
      message: 'Order 3f1c9a52-7d4e-4b8a-9c21-5e6f7a8b9c0d is gone',
      debug_meta: {
        images: [
          {
            type: 'sourcemap',
            debug_id: 'c0ffee00-0000-4000-8000-000000000001',
            code_file: 'app:///assets/index.js',
          },
        ],
      },
    })
  })

  it('keeps a sensitive key whose value is null or undefined as it is', () => {
    const event = scrubEvent({ extra: { password: null, token: undefined, secret: 'x' } })
    expect(event.extra).toEqual({ password: null, token: undefined, secret: '[redacted]' })
  })

  it('keeps a request with no url as a method alone', () => {
    expect(scrubEvent({ request: { method: 'GET', data: 'x' } }).request).toEqual({ method: 'GET' })
    expect(scrubEvent({ request: {} }).request).toEqual({})
  })

  it('redacts Basic credentials like Bearer ones', () => {
    const event = scrubEvent({ message: 'sent Basic dXNlcjpwYXNz and basic QWxhZGRpbjpvcGVu' })
    expect(event.message).toBe('sent Basic [redacted] and basic [redacted]')
  })

  it('redacts an assignment whose value is quoted', () => {
    const event = scrubEvent({
      message: 'password: "hunter two" and password=\'hunter three\' and "token":"abc"',
    })
    expect(event.message).toBe(
      'password: [redacted] and password=[redacted] and "token":[redacted]',
    )
  })

  it('keeps the fields that name the event as they are and a release only if it is a commit', () => {
    const event = scrubEvent({
      event_id: EVENT_ID,
      timestamp: 1_700_000_000.5,
      start_timestamp: 1_700_000_000,
      level: 'error',
      platform: 'node',
      type: 'transaction',
      environment: 'production',
      release: 'ABCDEF1',
    })
    expect(event).toEqual({
      event_id: EVENT_ID,
      timestamp: 1_700_000_000.5,
      start_timestamp: 1_700_000_000,
      level: 'error',
      platform: 'node',
      type: 'transaction',
      environment: 'production',
      release: 'ABCDEF1',
    })
    expect(scrubEvent({ release: 'jan@example.com' })).toEqual({})
    expect(scrubEvent({ release: 'v1.2.3' })).toEqual({})
    expect(scrubEvent({ release: `${COMMIT}0` })).toEqual({})
    expect(scrubEvent({ release: 12 as unknown as string })).toEqual({})
  })

  it('scrubs dist, fingerprint and sdk like any other value', () => {
    const event = scrubEvent({
      dist: 'jan@example.com',
      sdk: { name: 'sentry.javascript.node', version: 'jan@example.com' },
      fingerprint: ['jan@example.com', 'x'.repeat(40), '{{ default }}'],
    })
    expect(event).toEqual({
      dist: '[redacted]',
      sdk: { name: 'sentry.javascript.node', version: '[redacted]' },
      fingerprint: ['[redacted]', '[redacted]', '{{ default }}'],
    })
  })

  it('scrubs debug_meta but keeps a debug ID, which the source maps need', () => {
    const event = scrubEvent({
      debug_meta: {
        images: [
          {
            type: 'sourcemap',
            debug_id: 'c0ffee00-0000-4000-8000-000000000001',
            code_file: 'https://panel.opos.land/assets/index.js?token=abc#x',
          },
        ],
      },
    })
    expect(event.debug_meta).toEqual({
      images: [
        {
          type: 'sourcemap',
          debug_id: 'c0ffee00-0000-4000-8000-000000000001',
          code_file: 'https://panel.opos.land/assets/index.js',
        },
      ],
    })
  })

  it('cuts the bound values off a failed query and keeps the statement', () => {
    const failed =
      'Failed query: insert into "orders" ("name", "phone") values ($1, $2)\nparams: Jan Kowalski,+48 600 700 800'
    const event = scrubEvent({
      message: failed,
      exception: { values: [{ type: 'DrizzleQueryError', value: failed }] },
    })
    const expected =
      'Failed query: insert into "orders" ("name", "phone") values ($1, $2)\nparams: [redacted]'
    expect(event.message).toBe(expected)
    expect(event.exception?.values?.[0]?.value).toBe(expected)
  })

  it('cuts the params of a failed query that does not open the text', () => {
    const event = scrubEvent({
      message: 'DrizzleQueryError: Failed query: select 1\nparams: secret words',
    })
    expect(event.message).toBe('DrizzleQueryError: Failed query: select 1\nparams: [redacted]')
  })

  it('cuts the query and the fragment of an address that is a path alone', () => {
    const event = scrubEvent({
      message:
        'GET /auth/verify?code=123456 failed, then "/x#token" and (/a/b?c=d) and /plain/path ok',
    })
    expect(event.message).toBe('GET /auth/verify failed, then "/x" and (/a/b) and /plain/path ok')
  })

  it('leaves ordinary text with a question mark or a hash as it is', () => {
    const text = 'what? C# and/or? a / b? issue #12 at 10:30?'
    expect(scrubEvent({ message: text }).message).toBe(text)
  })

  it('truncates a long text and says so', () => {
    const message = scrubEvent({ message: 'word '.repeat(5000) }).message ?? ''
    expect(message.length).toBeLessThan(8300)
    expect(message.endsWith('…[truncated]')).toBe(true)
    expect(scrubEvent({ message: 'short' }).message).toBe('short')
  })

  it('scrubs about 200 KB of hostile text in linear time', () => {
    const hostile = [
      'a'.repeat(40_000),
      'a.'.repeat(20_000),
      'a@'.repeat(20_000),
      `${'a'.repeat(64)}@${'a.'.repeat(4000)}`,
      `http://${'a'.repeat(40_000)}`,
      'a://'.repeat(10_000),
      `password=${'a'.repeat(40_000)}`,
      'password="'.repeat(4000),
      `${`${'a'.repeat(31)}-`.repeat(1250)}`,
      'eyJ-'.repeat(10_000),
      'Bearer '.repeat(5000),
      ' /a'.repeat(10_000),
      `Bearer${' '.repeat(20_000)}"`,
    ]
    const event = {
      message: hostile[0],
      extra: { rest: hostile.slice(1) },
      exception: { values: hostile.map((value) => ({ type: 'Error', value })) },
    }
    const started = performance.now()
    scrubEvent(event)
    // Quadratic patterns took 17 s on it; linear ones take a fraction of this beside busy tests
    expect(performance.now() - started).toBeLessThan(1000)
  })

  // The cut drops the word it splits, at most 640 characters of it; on a text of no space a search
  // tried from every place of the cut took about 10 ms a text
  it('cuts many long texts without a space in linear time, dropping the word the cut splits', () => {
    const texts = Array.from({ length: 200 }, (_, at) => `${at} ${'-'.repeat(8192)}`)
    const started = performance.now()
    const event = scrubEvent({ extra: { texts } })
    expect(performance.now() - started).toBeLessThan(500)
    const cut = (event.extra?.texts as string[] | undefined)?.[0]
    expect(cut).toBe(`0 ${'-'.repeat(8190 - 640)}…[truncated]`)
    expect(scrubEvent({ message: `${'word '.repeat(1638)}split-word-here` }).message).toBe(
      `${'word '.repeat(1638)}…[truncated]`,
    )
  })

  it('redacts an opaque run at 32 characters and keeps one of 31', () => {
    const event = scrubEvent({ message: `${'a'.repeat(32)} ${'a'.repeat(31)}` })
    expect(event.message).toBe(`[redacted] ${'a'.repeat(31)}`)
  })

  it('scrubs and caps the keys of an object as it does its values', () => {
    const event = scrubEvent({
      tags: { 'jan@example.com': 'x', ['k'.repeat(10_000)]: 'y' },
      extra: { [`Bearer ${JWT}`]: 1 },
    })
    // The run of k is cut at 8 KiB, then redacted as an opaque run
    expect(Object.keys(event.tags ?? {})).toEqual(['[redacted]', '[redacted]…[truncated]'])
    expect(event.extra).toEqual({ 'Bearer [redacted]': 1 })
  })

  it('keeps a field that names the event only as a short string or a number', () => {
    const event = scrubEvent({
      level: 'jan@example.com' as 'error',
      platform: { x: `Bearer ${JWT}` } as unknown as string,
      event_id: ['jan@example.com'] as unknown as string,
      environment: 'e'.repeat(65),
      timestamp: 1_700_000_000,
    })
    expect(event).toEqual({ timestamp: 1_700_000_000 })
  })

  it('leaves no part of an email address the cut of a long text splits', () => {
    const local = scrubEvent({ message: `${'x '.repeat(4093)}janek@example.com tail` }).message
    expect(local).not.toContain('janek')
    expect(local?.endsWith('…[truncated]')).toBe(true)
    const domain = scrubEvent({ message: `${'x '.repeat(4090)}jan@example.com tail` }).message
    expect(domain).not.toMatch(/jan@/)
  })

  it('redacts what lies deeper than an event ever nests instead of overflowing the stack', () => {
    let deep: unknown = 'jan@example.com'
    for (let level = 0; level < 5000; level++) deep = level % 2 ? [deep] : { inner: deep }
    const event = scrubEvent({ extra: { deep } })
    expect(JSON.stringify(event)).toContain('[redacted]')
    expect(JSON.stringify(event)).not.toContain('jan@')
    expect(scrubEvent({ extra: { a: { b: { c: 'kept' } } } }).extra).toEqual({
      a: { b: { c: 'kept' } },
    })
  })

  it("redacts an address's credentials, a cookie and the value of a unique key", () => {
    const event = scrubEvent({
      message: [
        'fetch https://user:pass@api.opos.land/x failed',
        'Cookie: sid=abc123; theme=dark',
        'Key (phone)=(+48 600 700 800) already exists.',
      ].join('\n'),
    })
    expect(event.message).toBe(
      [
        'fetch https://[redacted]@api.opos.land/x failed',
        'Cookie: [redacted]; theme=dark',
        'Key (phone)=([redacted]) already exists.',
      ].join('\n'),
    )
  })

  // Postgres quotes the value it could not take, which may be what a person typed
  it('redacts the value Postgres quotes when it refuses one', () => {
    const event = scrubEvent({
      message: [
        'invalid input syntax for type uuid: "Jan Kowalski"',
        'invalid input value for enum ticket_state: "Anna "Nowak""',
        'value "600700800600" is out of range for type integer',
      ].join('\n'),
    })
    expect(event.message).toBe(
      [
        'invalid input syntax for type uuid: "[redacted]"',
        'invalid input value for enum ticket_state: "[redacted]"',
        'value "[redacted]" is out of range for type integer',
      ].join('\n'),
    )
  })
})
