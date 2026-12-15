import { createServer, type IncomingMessage, type Server } from 'node:http'
import { type AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { formOf, STRIPE_VERSION, StripeClient } from './client'

// How the module calls Stripe's API (docs/specs/0032-stripe.md, The module): form-encoded, with
// the key as a bearer token, a pinned version and an idempotency key on a write.

describe('the form of a request to Stripe', () => {
  it('encodes nested objects and lists with brackets, in order', () => {
    expect(
      formOf({
        mode: 'payment',
        metadata: { opos_attempt: 'a1' },
        allowed_payment_method_types: ['card', 'blik'],
        line_items: [{ quantity: 1, price_data: { unit_amount: 10000, currency: 'pln' } }],
        expand: ['payment_intent.latest_charge'],
        skipped: undefined,
        flag: true,
      }),
    ).toBe(
      [
        'mode=payment',
        'metadata[opos_attempt]=a1',
        'allowed_payment_method_types[0]=card',
        'allowed_payment_method_types[1]=blik',
        'line_items[0][quantity]=1',
        'line_items[0][price_data][unit_amount]=10000',
        'line_items[0][price_data][currency]=pln',
        'expand[0]=payment_intent.latest_charge',
        'flag=true',
      ]
        .map((pair) => pair.replace(/\[/g, '%5B').replace(/\]/g, '%5D'))
        .join('&'),
    )
  })

  it('escapes what a value holds', () => {
    expect(formOf({ name: 'Konwent 2027 & spółka', url: 'https://x.test/a#token=b c' })).toBe(
      'name=Konwent+2027+%26+sp%C3%B3%C5%82ka&url=https%3A%2F%2Fx.test%2Fa%23token%3Db+c',
    )
  })
})

describe('a call to Stripe', () => {
  let server: Server
  let base: string
  const seen: { method: string; url: string; headers: IncomingMessage['headers']; body: string }[] =
    []

  beforeAll(async () => {
    server = createServer((request, response) => {
      const chunks: Buffer[] = []
      request.on('data', (chunk: Buffer) => chunks.push(chunk))
      request.on('end', () => {
        seen.push({
          method: request.method ?? '',
          url: request.url ?? '',
          headers: request.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        })
        if (request.url?.startsWith('/slow')) return
        // An answer whose body stops after its headers: cut off, or never finished.
        if (request.url?.startsWith('/cut') || request.url?.startsWith('/stalled')) {
          response.writeHead(200, { 'content-type': 'application/json' })
          response.write('{"object":')
          if (request.url.startsWith('/cut')) response.socket?.destroy()
          return
        }
        response.writeHead(request.url?.startsWith('/text') ? 502 : 200, {
          'content-type': 'application/json',
        })
        response.end(request.url?.startsWith('/text') ? 'Bad gateway' : '{"object":"list"}')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  it('reads with the key as a bearer token and the pinned version, its fields in the query', async () => {
    const client = new StripeClient(base)

    const answer = await client.call('secret-key', 'GET', '/v1/checkout/sessions', { limit: 1 })

    expect(answer).toEqual({ status: 200, body: { object: 'list' } })
    const call = seen.at(-1)!
    expect(call).toMatchObject({ method: 'GET', url: '/v1/checkout/sessions?limit=1', body: '' })
    expect(call.headers.authorization).toBe('Bearer secret-key')
    expect(call.headers['stripe-version']).toBe(STRIPE_VERSION)
    expect(call.headers['idempotency-key']).toBeUndefined()
  })

  it('writes form-encoded, with the idempotency key given', async () => {
    const client = new StripeClient(base)

    await client.call('secret-key', 'POST', '/v1/payment_intents/pi_1/capture', {}, 'opos-1')

    const call = seen.at(-1)!
    expect(call).toMatchObject({ method: 'POST', url: '/v1/payment_intents/pi_1/capture' })
    expect(call.headers['content-type']).toBe('application/x-www-form-urlencoded')
    expect(call.headers['idempotency-key']).toBe('opos-1')
  })

  it('answers a body that is not JSON as none', async () => {
    const client = new StripeClient(base)

    expect(await client.call('secret-key', 'GET', '/text')).toEqual({
      status: 502,
      body: undefined,
    })
  })

  // Only a body that came whole and is not JSON is answered as none: one that did not come whole
  // is a call that did not answer, whatever its status said.
  it('throws when the body of an answer is cut off, or does not come in time', async () => {
    await expect(new StripeClient(base).call('secret-key', 'GET', '/cut')).rejects.toThrow()
    await expect(new StripeClient(base, 50).call('secret-key', 'GET', '/stalled')).rejects.toThrow()
  })

  it('throws when Stripe does not answer in time', async () => {
    const client = new StripeClient(base, 50)

    await expect(client.call('secret-key', 'GET', '/slow')).rejects.toThrow()
  })
})
