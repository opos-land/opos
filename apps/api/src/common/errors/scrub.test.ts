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

  it('passes the fields that name the event or the code through unscrubbed, by intent', () => {
    const sdk = { name: 'sentry.javascript.node', version: 'jan@example.com' }
    const fingerprint = ['jan@example.com', 'x'.repeat(40)]
    const event = scrubEvent({ sdk, fingerprint, level: 'error', platform: 'node' })
    expect(event).toEqual({ sdk, fingerprint, level: 'error', platform: 'node' })
  })

  it('redacts an opaque run at 32 characters and keeps one of 31', () => {
    const event = scrubEvent({ message: `${'a'.repeat(32)} ${'a'.repeat(31)}` })
    expect(event.message).toBe(`[redacted] ${'a'.repeat(31)}`)
  })
})
