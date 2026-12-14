import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { delivered, StripeStandIn, stripeKey } from '../../../../test/stripe-stand-in'
import { type AttemptOf, type StartRequest } from '../provider'
import { StripeClient } from './client'
import { StripeProvider } from './stripe-provider'

// The module behind the port (docs/specs/0030-stripe.md), each operation against the stand-in
// for Stripe's API, with no API around it: what checkout makes of the answers is tested in
// test/stripe.test.ts.

let stripe: StripeStandIn
const NOW = new Date('2026-12-14T12:00:00Z')
let provider: StripeProvider

beforeAll(async () => {
  stripe = await StripeStandIn.start()
  provider = new StripeProvider({ client: new StripeClient(stripe.url), now: () => NOW })
})

afterEach(() => {
  stripe.down = false
  stripe.captureDown = false
})

afterAll(() => stripe.close())

let next = 1

/** An account Stripe knows, its credentials, and an attempt to start with it. */
function setup() {
  const credentials = { apiKey: stripe.key(), webhookSecret: `whsec_unit${next}` }
  const id = `00000000-0000-4000-8000-${String(next++).padStart(12, '0')}`
  const request: StartRequest = {
    id,
    amountMinor: 10000,
    currency: 'PLN',
    reference: 'K7Q2',
    description: 'Konwent K7Q2',
    email: 'buyer@example.test',
    locale: 'pl',
    returnUrl: 'https://portal.test/k/e/shop/result/o#token=t',
    payableUntil: NOW,
    notificationUrl: 'unused',
    additionalNotificationUrl: 'unused',
  }
  return { credentials, request }
}

/** Starts the attempt and answers it as checkout then names it to the module. */
async function started() {
  const { credentials, request } = setup()
  const answer = await provider.start(credentials, request)
  if (answer.outcome !== 'started') throw new Error(`not started: ${answer.outcome}`)
  const attempt: AttemptOf = {
    id: request.id,
    amountMinor: request.amountMinor,
    currency: request.currency,
    reference: request.reference,
    providerReference: answer.providerReference ?? null,
  }
  return { credentials, request, answer, attempt }
}

/** What the API hands the module of a notification Stripe sent, signed with `secret`. */
function delivery(event: object, secret: string, at = NOW) {
  const { raw, header } = delivered(event, secret, at)
  return {
    body: JSON.parse(raw) as unknown,
    delivery: { raw: Buffer.from(raw), headers: { 'stripe-signature': header } },
  }
}

describe('connect', () => {
  it('accepts a key Stripe reads with, and refuses one it does not', async () => {
    const { credentials } = setup()

    expect(await provider.connect(credentials)).toEqual({ outcome: 'accepted' })
    expect(await provider.connect({ ...credentials, apiKey: stripeKey('live') })).toEqual({
      outcome: 'refused',
      reason: 'Stripe answered 401 to checkout/sessions',
    })
  })

  it('refuses a full-access key without sending it, and is unavailable while Stripe is', async () => {
    const { credentials } = setup()
    const before = stripe.received.length

    const answer = await provider.connect({
      ...credentials,
      apiKey: ['sk', 'live', 'a1B2c3D4'].join('_'),
    })

    expect(answer).toMatchObject({ outcome: 'refused' })
    expect(stripe.received.length).toBe(before)
    stripe.down = true
    expect(await provider.connect(credentials)).toEqual({
      outcome: 'unavailable',
      reason: 'Stripe answered 503 to checkout/sessions',
    })
  })

  it('misses nothing of credentials that name an account', () => {
    expect(provider.missing(setup().credentials)).toEqual([])
    expect(provider.missing({ apiKey: 'x' })).toEqual(['stripe.credentials-invalid'])
  })
})

describe('start', () => {
  it('answers the page of the session and its identifier', async () => {
    const { answer, request } = await started()
    const session = stripe.sessionOf(request.id)

    expect(answer).toEqual({
      outcome: 'started',
      redirectUrl: `${stripe.url}/pay/${session.id}`,
      providerReference: session.id,
    })
    expect(session.fields.expires_at).toBe(String(NOW.getTime() / 1000 + 31 * 60))
  })

  it('opens the same session when the same attempt is started again', async () => {
    const { credentials, request } = setup()

    const [one, two] = [
      await provider.start(credentials, request),
      await provider.start(credentials, request),
    ]

    expect(two).toEqual(one)
  })

  it('speaks English to a buyer in a language Stripe’s page is not offered in here', async () => {
    const { credentials, request } = setup()

    await provider.start(credentials, { ...request, locale: 'de' })

    expect(stripe.sessionOf(request.id).fields.locale).toBe('en')
  })

  it('is refused for a key Stripe does not know, and unavailable while Stripe is', async () => {
    const { credentials, request } = setup()

    expect(await provider.start({ ...credentials, apiKey: stripeKey('live') }, request)).toEqual({
      outcome: 'refused',
      reason: 'Stripe answered 401 to checkout/sessions',
    })
    stripe.down = true
    expect(await provider.start(credentials, request)).toMatchObject({ outcome: 'unavailable' })
  })
})

describe('addressed', () => {
  it('reads the attempt a session or a payment names, and none of anything else', () => {
    expect(
      provider.addressed({
        data: { object: { object: 'checkout.session', client_reference_id: 'a1', metadata: {} } },
      }),
    ).toBe('a1')
    expect(
      provider.addressed({
        data: { object: { object: 'payment_intent', metadata: { opos_attempt: 'a2' } } },
      }),
    ).toBe('a2')
    expect(provider.addressed({ data: { object: { object: 'customer', id: 'cus_1' } } })).toBe(
      undefined,
    )
    expect(provider.addressed({ data: { object: { object: 'payment_intent' } } })).toBeUndefined()
    expect(provider.addressed('text')).toBeUndefined()
    expect(provider.addressed(null)).toBeUndefined()
  })
})

describe('read', () => {
  it('reads a completed session as the payment of its attempt, at the event’s time', async () => {
    const { credentials, attempt } = await started()
    const event = stripe.pay(attempt.id, 'card', NOW)
    const { body, delivery: sent } = delivery(event, credentials.webhookSecret)

    expect(provider.read(credentials, attempt, body, false, sent)).toEqual({
      kind: 'payment',
      payment: {
        paidAmountMinor: 10000,
        paidAt: NOW,
        providerReference: stripe.paymentOf(attempt.id)!.id,
      },
    })
  })

  it('reads the same session again once the attempt keeps the payment’s identifier', async () => {
    const { credentials, attempt } = await started()
    const { body, delivery: sent } = delivery(
      stripe.pay(attempt.id, 'blik', NOW),
      credentials.webhookSecret,
    )
    const confirmed = { ...attempt, providerReference: stripe.paymentOf(attempt.id)!.id }

    expect(provider.read(credentials, confirmed, body, false, sent)).toMatchObject({
      kind: 'payment',
    })
  })

  it('reads nothing without the request as it came, on the address of the additional ones, or of another attempt', async () => {
    const { credentials, attempt } = await started()
    const other = await started()
    const { body, delivery: sent } = delivery(
      stripe.pay(attempt.id, 'card', NOW),
      credentials.webhookSecret,
    )

    expect(provider.read(credentials, attempt, body, false)).toBeUndefined()
    expect(provider.read(credentials, attempt, body, true, sent)).toBeUndefined()
    expect(provider.read(credentials, other.attempt, body, false, sent)).toBeUndefined()
    // Of another amount or currency: not the session this attempt opened.
    const amount = { ...attempt, amountMinor: 9000 }
    expect(provider.read(credentials, amount, body, false, sent)).toBeUndefined()
    const currency = { ...attempt, currency: 'EUR' }
    expect(provider.read(credentials, currency, body, false, sent)).toBeUndefined()
  })

  it('reads a failed payment as a failure, with the decline code before the error code', async () => {
    const { credentials, attempt } = await started()
    const event = stripe.fail(attempt.id, {
      code: 'card_declined',
      declineCode: 'insufficient_funds',
      message: 'Your card has insufficient funds.',
    })
    const { body, delivery: sent } = delivery(event, credentials.webhookSecret)

    expect(provider.read(credentials, attempt, body, false, sent)).toEqual({
      kind: 'failure',
      reason: 'insufficient-funds',
      code: 'insufficient_funds',
      message: 'Your card has insufficient funds.',
    })
  })

  it('reads another event of the attempt as nothing', async () => {
    const { credentials, attempt } = await started()
    const event = stripe.event('checkout.session.expired', {
      object: 'checkout.session',
      client_reference_id: attempt.id,
    })
    const { body, delivery: sent } = delivery(event, credentials.webhookSecret)

    expect(provider.read(credentials, attempt, body, false, sent)).toEqual({ kind: 'nothing' })
  })
})

describe('settle', () => {
  it('captures a held card payment', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }

    expect(await provider.settle(credentials, attempt, reported)).toEqual({ outcome: 'settled' })
    expect(payment.status).toBe('succeeded')
    const [capture] = stripe.calls('POST', `/v1/payment_intents/${payment.id}/capture`)
    expect(capture!.headers['idempotency-key']).toBe(`opos-capture-${attempt.id}`)
    // Taken already: settled as it is, with no second capture.
    expect(await provider.settle(credentials, attempt, reported)).toEqual({ outcome: 'settled' })
    expect(stripe.calls('POST', `/v1/payment_intents/${payment.id}/capture`)).toHaveLength(1)
  })

  it('is unavailable while the capture does not answer, or for a payment of another attempt', async () => {
    const { credentials, attempt } = await started()
    const other = await started()
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }
    stripe.captureDown = true

    expect(await provider.settle(credentials, attempt, reported)).toEqual({
      outcome: 'unavailable',
      reason: 'Stripe answered 503 to payment_intents/capture',
    })
    stripe.captureDown = false
    expect(await provider.settle(other.credentials, other.attempt, reported)).toMatchObject({
      outcome: 'unavailable',
    })
    expect(
      await provider.settle(credentials, attempt, { ...reported, providerReference: 'cs_x' }),
    ).toMatchObject({ outcome: 'unavailable' })
  })
})

describe('refuse', () => {
  it('cancels a held card payment, and says a BLIK payment could not be refused', async () => {
    const card = await started()
    const blik = await started()
    stripe.pay(card.attempt.id, 'card', NOW)
    stripe.pay(blik.attempt.id, 'blik', NOW)
    const reported = (attemptId: string) => ({
      paidAmountMinor: 10000,
      paidAt: NOW,
      providerReference: stripe.paymentOf(attemptId)!.id,
    })

    expect(
      await provider.refuse(card.credentials, card.attempt, reported(card.attempt.id)),
    ).toEqual({ refused: true })
    expect(stripe.paymentOf(card.attempt.id)!.status).toBe('canceled')
    // Canceled already: refused.
    expect(
      await provider.refuse(card.credentials, card.attempt, reported(card.attempt.id)),
    ).toEqual({ refused: true })
    expect(
      await provider.refuse(blik.credentials, blik.attempt, reported(blik.attempt.id)),
    ).toEqual({ refused: false })
    expect(stripe.calls('POST', '/v1/refunds')).toEqual([])
  })
})

describe('state', () => {
  it('is not paid while the session is open, and paid once it holds or took a payment', async () => {
    const { credentials, attempt } = await started()

    expect(await provider.state(credentials, attempt)).toEqual({ state: 'not-paid' })

    const charged = new Date('2026-05-01T08:30:00Z')
    stripe.pay(attempt.id, 'card', charged)
    expect(await provider.state(credentials, attempt)).toEqual({
      state: 'paid',
      payment: {
        paidAmountMinor: 10000,
        paidAt: charged,
        providerReference: stripe.paymentOf(attempt.id)!.id,
      },
    })
    // Read by the payment's identifier once the attempt keeps it.
    const confirmed = { ...attempt, providerReference: stripe.paymentOf(attempt.id)!.id }
    expect(await provider.state(credentials, confirmed)).toMatchObject({ state: 'paid' })
  })

  it('is not paid for an attempt with no session, or a payment canceled', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    stripe.paymentOf(attempt.id)!.status = 'canceled'

    expect(await provider.state(credentials, attempt)).toEqual({ state: 'not-paid' })
    expect(await provider.state(credentials, { ...attempt, providerReference: null })).toEqual({
      state: 'not-paid',
    })
  })

  it('is unavailable while Stripe is', async () => {
    const { credentials, attempt } = await started()
    stripe.down = true

    expect(await provider.state(credentials, attempt)).toEqual({
      state: 'unavailable',
      reason: 'Stripe answered 503 to checkout/sessions',
    })
  })
})

describe('information', () => {
  it('keeps the payment’s identifier, and Stripe’s fee once its charge gives it', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'blik', NOW)
    const id = stripe.paymentOf(attempt.id)!.id

    expect(
      await provider.information(credentials, attempt, {
        paidAmountMinor: 10000,
        paidAt: NOW,
        providerReference: id,
      }),
    ).toEqual({ transaction: id, commissionMinor: '129' })
    stripe.down = true
    expect(
      await provider.information(credentials, attempt, {
        paidAmountMinor: 10000,
        paidAt: NOW,
        providerReference: id,
      }),
    ).toEqual({ transaction: id })
  })
})
