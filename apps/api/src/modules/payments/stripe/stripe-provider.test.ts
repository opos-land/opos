import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { delivered, StripeStandIn, stripeKey } from '../../../../test/stripe-stand-in'
import { type AttemptOf, type StartRequest } from '../provider'
import { STRIPE_VERSION, StripeClient } from './client'
import { StripeProvider } from './stripe-provider'

// The module behind the port (docs/specs/0032-stripe.md), each operation against the stand-in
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
  stripe.cancelDown = false
  stripe.captureAnswersStatus = undefined
  stripe.paymentReadAnswers = undefined
})

afterAll(() => stripe.close())

let next = 1

/** An account Stripe knows, its credentials, and an attempt to start with it. */
function setup(own?: { apiKey: string; webhookSecret: string }) {
  const credentials = own ?? { apiKey: stripe.key(), webhookSecret: `whsec_unit${next}` }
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
async function started(own?: { apiKey: string; webhookSecret: string }) {
  const { credentials, request } = setup(own)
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

// docs/specs/0032-stripe.md, A7: Stripe takes real money only from an account it activated, which
// the key alone does not tell, so the org says it did.
describe('the confirmation that Stripe activated the account', () => {
  it('is asked of a live key', () => {
    expect(provider.needsActivationConfirmation(setup().credentials)).toBe(true)
  })

  it('is not asked of a sandbox key, which takes no money', () => {
    const credentials = { apiKey: stripe.key('test'), webhookSecret: 'whsec_unit_sandbox' }
    expect(provider.needsActivationConfirmation(credentials)).toBe(false)
  })
})

describe('requirements', () => {
  // docs/specs/0032-stripe.md, G3 and G5.
  it('asks no consent, and no total below the lowest charge Stripe takes in PLN', () => {
    expect(provider.requirements()).toEqual({
      consent: null,
      maxEmailLength: 254,
      minTotalMinor: 200,
    })
  })
})

describe('start', () => {
  // Stripe removed payment_method_types from a session's creation in 2026-09-30.endive and answers
  // it 400 on the version the module pins; the stand-in answers it so too, which every other test
  // of start relies on.
  it('names the methods in the field of the pinned version, never the removed one', async () => {
    const { request } = await started()
    const [call] = stripe.calls('POST', '/v1/checkout/sessions').slice(-1)

    expect(stripe.sessionOf(request.id)).toBeDefined()
    expect(call!.fields).toMatchObject({
      'allowed_payment_method_types[0]': 'card',
      'allowed_payment_method_types[1]': 'blik',
    })
    expect(
      Object.keys(call!.fields).filter((name) => name.startsWith('payment_method_types')),
    ).toEqual([])
    const removed = await new StripeClient(stripe.url).call(
      stripe.key(),
      'POST',
      '/v1/checkout/sessions',
      { mode: 'payment', payment_method_types: ['card', 'blik'] },
    )
    expect(removed.status).toBe(400)
  })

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

  it('names no email of the buyer to Stripe when the order holds none', async () => {
    const { credentials, request } = setup()

    expect(await provider.start(credentials, { ...request, email: '' })).toMatchObject({
      outcome: 'started',
    })
    const [create] = stripe.calls('POST', '/v1/checkout/sessions').slice(-1)
    expect(create!.fields).not.toHaveProperty('customer_email')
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

  // In an account two conventions share, either can open a session naming the other's attempt:
  // only the session the attempt opened, or once confirmed its payment, is the attempt's.
  it('reads nothing of another session of the account that names the attempt', async () => {
    const { credentials, attempt } = await started()
    const other = await started(credentials)
    const event = stripe.pay(other.attempt.id, 'blik', NOW) as {
      data: { object: Record<string, unknown> }
    }
    event.data.object.client_reference_id = attempt.id
    event.data.object.metadata = { opos_attempt: attempt.id }
    const { body, delivery: sent } = delivery(event, credentials.webhookSecret)
    const confirmed = { ...attempt, providerReference: 'pi_of_its_own' }

    expect(provider.read(credentials, attempt, body, false, sent)).toBeUndefined()
    expect(provider.read(credentials, confirmed, body, false, sent)).toBeUndefined()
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

  // The failure is asked of the payment the event names (failure, below): read here, with no
  // call, is what the event tells, which stands where the payment adds nothing.
  it('reads a failed payment as a failure of the payment it names, with the decline code before the error code', async () => {
    const { credentials, attempt } = await started()
    const event = stripe.fail(attempt.id, {
      code: 'card_declined',
      declineCode: 'insufficient_funds',
      message: 'Your card has insufficient funds.',
    })
    const { body, delivery: sent } = delivery(event, credentials.webhookSecret)
    const calls = stripe.received.length

    expect(provider.read(credentials, attempt, body, false, sent)).toEqual({
      kind: 'failure',
      reason: 'insufficient-funds',
      code: 'insufficient_funds',
      message: 'Your card has insufficient funds.',
      providerReference: stripe.paymentOf(attempt.id)!.id,
    })
    expect(stripe.received).toHaveLength(calls)
  })

  it('names no payment of a failure whose object has no identifier of a payment', async () => {
    const { credentials, attempt } = await started()
    const event = stripe.fail(attempt.id, { code: 'card_declined', declineCode: 'do_not_honor' })
    const { body, delivery: sent } = delivery(
      { ...event, data: { object: { ...event.data.object, id: 'ch_not_a_payment' } } },
      credentials.webhookSecret,
    )

    expect(provider.read(credentials, attempt, body, false, sent)).toEqual({
      kind: 'failure',
      reason: 'declined',
      code: 'do_not_honor',
      message: 'Your card was declined.',
    })
  })

  // A BLIK code the buyer did not confirm in time comes with the generic decline code: its error
  // code is the one that tells what happened.
  it('reads a payment that timed out by its error code, whatever its decline code', async () => {
    const { credentials, attempt } = await started()
    const event = stripe.fail(attempt.id, {
      code: 'payment_method_provider_timeout',
      declineCode: 'generic_decline',
      message: 'The customer did not approve the payment in time.',
    })
    const { body, delivery: sent } = delivery(event, credentials.webhookSecret)

    expect(provider.read(credentials, attempt, body, false, sent)).toEqual({
      kind: 'failure',
      reason: 'timed-out',
      code: 'payment_method_provider_timeout',
      message: 'The customer did not approve the payment in time.',
      providerReference: stripe.paymentOf(attempt.id)!.id,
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

// docs/adr/0187-read-a-stripe-failures-reason-from-the-payment.md: an endpoint words its events at
// its own version, and one before 2026-09-30.endive words every refused BLIK code
// `generic_decline`. The payment, read at the pinned version, tells the failure as it is.
describe('failure', () => {
  /** An attempt whose payment failed, and the payment's identifier its event names. */
  async function failed(failure: Parameters<StripeStandIn['fail']>[1]) {
    const { credentials, attempt } = await started()
    stripe.fail(attempt.id, failure)
    return { credentials, attempt, payment: stripe.paymentOf(attempt.id)!.id }
  }

  it('reads the failure the payment holds at the pinned version, not the event’s older wording', async () => {
    const { credentials, attempt, payment } = await failed({
      code: 'payment_method_invalid_parameter',
      declineCode: 'code_invalid',
      olderDeclineCode: 'generic_decline',
      message: 'The BLIK code is invalid.',
    })

    expect(await provider.failure(credentials, attempt, payment)).toEqual({
      outcome: 'failed',
      failure: { reason: 'wrong-code', code: 'code_invalid', message: 'The BLIK code is invalid.' },
    })
    const [read] = stripe.calls('GET', `/v1/payment_intents/${payment}`)
    expect(read!.headers['stripe-version']).toBe(STRIPE_VERSION)
  })

  it('reads a payment that timed out by its error code, whatever its decline code', async () => {
    const { credentials, attempt, payment } = await failed({
      code: 'payment_method_provider_timeout',
      declineCode: 'generic_decline',
      message: 'The customer did not approve the payment in time.',
    })

    expect(await provider.failure(credentials, attempt, payment)).toMatchObject({
      outcome: 'failed',
      failure: { reason: 'timed-out', code: 'payment_method_provider_timeout' },
    })
  })

  it('answers nothing of the card the payment’s error tells of', async () => {
    const { credentials, attempt, payment } = await failed({ code: 'card_declined' })

    const answer = JSON.stringify(await provider.failure(credentials, attempt, payment))
    for (const detail of ['pm_standin', 'last4', 'exp_month', 'visa']) {
      expect(answer).not.toContain(detail)
    }
  })

  // Stripe clears the error once the payment changes, as when the buyer tries again on the
  // session's page: what comes of the new try is notified on its own.
  it('answers moved on for a payment that went through since, is being taken, or is tried again', async () => {
    const { credentials, attempt, payment } = await failed({ code: 'card_declined' })
    stripe.pay(attempt.id, 'card', NOW)
    const movedOn = { outcome: 'moved-on' }

    expect(await provider.failure(credentials, attempt, payment)).toEqual(movedOn)
    for (const status of ['processing', 'succeeded', 'requires_action', 'requires_confirmation']) {
      stripe.payment(payment)!.status = status as never
      expect(await provider.failure(credentials, attempt, payment), status).toEqual(movedOn)
    }
  })

  // A session that ran out cancels its payment: an error it still holds is the failure.
  it('reads the failure a canceled payment still holds', async () => {
    const { credentials, attempt, payment } = await failed({
      code: 'payment_method_invalid_parameter',
      declineCode: 'code_invalid',
      olderDeclineCode: 'generic_decline',
    })
    stripe.payment(payment)!.status = 'canceled'

    expect(await provider.failure(credentials, attempt, payment)).toMatchObject({
      outcome: 'failed',
      failure: { reason: 'wrong-code', code: 'code_invalid' },
    })
  })

  it('adds nothing for a payment with no error, of another attempt, or not Stripe’s', async () => {
    const { credentials, attempt, payment } = await failed({ code: 'card_declined' })
    const other = await started(credentials)

    expect(await provider.failure(credentials, other.attempt, payment)).toEqual({
      outcome: 'as-told',
    })
    expect(await provider.failure(credentials, attempt, 'pi_unknown')).toEqual({
      outcome: 'as-told',
    })
    const calls = stripe.received.length
    expect(await provider.failure(credentials, attempt, 'ch_not_a_payment')).toEqual({
      outcome: 'as-told',
    })
    expect(stripe.received).toHaveLength(calls)
    delete stripe.payment(payment)!.lastError
    expect(await provider.failure(credentials, attempt, payment)).toEqual({ outcome: 'as-told' })
  })

  it.each([401, 403, 429, 500])(
    'is unavailable while a payment read answers %i',
    async (status) => {
      const { credentials, attempt, payment } = await failed({ code: 'card_declined' })
      stripe.paymentReadAnswers = status

      expect(await provider.failure(credentials, attempt, payment)).toEqual({
        outcome: 'unavailable',
        reason: `Stripe answered ${status} to payment_intents`,
      })
    },
  )

  it('is unavailable while Stripe is, and for a key Stripe forgot', async () => {
    const { credentials, attempt, payment } = await failed({ code: 'card_declined' })
    stripe.down = true

    expect(await provider.failure(credentials, attempt, payment)).toEqual({
      outcome: 'unavailable',
      reason: 'Stripe answered 503 to payment_intents',
    })
    stripe.down = false
    stripe.forget(credentials.apiKey)
    expect(await provider.failure(credentials, attempt, payment)).toEqual({
      outcome: 'unavailable',
      reason: 'Stripe answered 401 to payment_intents',
    })
  })
})

describe('read, completed', () => {
  it('reads a session that is not complete, or not of a payment, as not the attempt’s', async () => {
    const { credentials, attempt } = await started()
    const event = stripe.pay(attempt.id, 'card', NOW)
    const session = event.data.object
    const read = (object: Record<string, unknown>) => {
      const { body, delivery: sent } = delivery(
        { ...event, data: { object } },
        credentials.webhookSecret,
      )
      return provider.read(credentials, attempt, body, false, sent)
    }

    expect(read(session)).toMatchObject({ kind: 'payment' })
    expect(read({ ...session, status: 'open' })).toBeUndefined()
    expect(read({ ...session, mode: 'setup' })).toBeUndefined()
  })
})

describe('settle', () => {
  /** Settled, with what Stripe took: the whole amount of the attempt. */
  const SETTLED = { outcome: 'settled', paidAmountMinor: 10000 }

  it('captures a held card payment', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }

    expect(await provider.settle(credentials, attempt, reported)).toEqual(SETTLED)
    expect(payment.status).toBe('succeeded')
    // With no idempotency key: Stripe would answer a repeat with the error of the first call for
    // 24 hours, and the payment is read before each capture anyway.
    const [capture] = stripe.calls('POST', `/v1/payment_intents/${payment.id}/capture`)
    expect(capture!.headers['idempotency-key']).toBeUndefined()
    // Taken already: settled as it is, with no second capture.
    expect(await provider.settle(credentials, attempt, reported)).toEqual(SETTLED)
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
      reason: 'Stripe answered 500 to payment_intents/capture',
    })
    stripe.captureDown = false
    // Stripe's notification repeated: the capture is tried again, and takes the payment.
    expect(await provider.settle(credentials, attempt, reported)).toEqual(SETTLED)
    expect(payment.status).toBe('succeeded')
    expect(await provider.settle(other.credentials, other.attempt, reported)).toMatchObject({
      outcome: 'unavailable',
    })
    expect(
      await provider.settle(credentials, attempt, { ...reported, providerReference: 'cs_x' }),
    ).toMatchObject({ outcome: 'unavailable' })
  })

  // A capture for less made in Stripe's dashboard before the notification was taken: the order
  // is decided on what Stripe took, not on the session's total.
  it('answers what Stripe took of a payment captured for less already', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    payment.status = 'succeeded'
    payment.received = 9000
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }

    expect(await provider.settle(credentials, attempt, reported)).toEqual({
      outcome: 'settled',
      paidAmountMinor: 9000,
    })
    expect(stripe.calls('POST', `/v1/payment_intents/${payment.id}/capture`)).toEqual([])
  })
})

describe('settle, what is not settled', () => {
  /** A held card payment of an attempt, and a second attempt of the same account. */
  async function held() {
    const { credentials, attempt } = await started()
    const other = await started(credentials)
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }
    return { credentials, attempt, other, payment, reported }
  }

  it('is unavailable for a payment of the same account that names another attempt', async () => {
    const { credentials, other, payment, reported } = await held()

    expect(await provider.settle(credentials, other.attempt, reported)).toEqual({
      outcome: 'unavailable',
      reason: 'the payment at Stripe is of another attempt',
    })
    expect(payment.status).toBe('requires_capture')
    expect(stripe.calls('POST', `/v1/payment_intents/${payment.id}/capture`)).toEqual([])
  })

  it('is unavailable for a payment that is neither held nor taken', async () => {
    const { credentials, attempt, payment, reported } = await held()
    payment.status = 'canceled'

    expect(await provider.settle(credentials, attempt, reported)).toEqual({
      outcome: 'unavailable',
      reason: 'the payment is canceled at Stripe',
    })
    expect(stripe.calls('POST', `/v1/payment_intents/${payment.id}/capture`)).toEqual([])
  })

  it('is unavailable when a capture answers well but the payment is not taken', async () => {
    const { credentials, attempt, reported } = await held()
    stripe.captureAnswersStatus = 'processing'

    expect(await provider.settle(credentials, attempt, reported)).toEqual({
      outcome: 'unavailable',
      reason: 'Stripe answered 200 to payment_intents/capture',
    })
  })
})

// What Stripe did not say of a payment is asked again when its notification repeats: the money of
// a card payment no cancel reached is still held, and Stripe lets it go to the buyer in the end.
describe('refuse, what is not refused', () => {
  it('is unavailable for a payment of the same account that names another attempt', async () => {
    const { credentials, attempt } = await started()
    const other = await started(credentials)
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }

    expect(await provider.refuse(credentials, other.attempt, reported)).toEqual({
      refused: false,
      unavailable: 'the payment at Stripe is of another attempt',
    })
    expect(payment.status).toBe('requires_capture')
    expect(stripe.calls('POST', `/v1/payment_intents/${payment.id}/cancel`)).toEqual([])
  })

  it('is unavailable while its cancel does not answer well, and cancels it when asked again', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }
    stripe.cancelDown = true

    expect(await provider.refuse(credentials, attempt, reported)).toEqual({
      refused: false,
      unavailable: 'Stripe answered 500 to payment_intents/cancel',
    })
    expect(payment.status).toBe('requires_capture')
    expect(stripe.calls('POST', `/v1/payment_intents/${payment.id}/cancel`)).toHaveLength(1)
    // Asked again, the cancel is tried again rather than answered with the first error.
    stripe.cancelDown = false
    expect(await provider.refuse(credentials, attempt, reported)).toEqual({ refused: true })
    expect(payment.status).toBe('canceled')
  })

  it('is unavailable while Stripe does not answer, and for a payment neither held nor settled', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }
    stripe.down = true

    expect(await provider.refuse(credentials, attempt, reported)).toEqual({
      refused: false,
      unavailable: 'Stripe answered 503 to payment_intents',
    })
    stripe.down = false
    payment.status = 'requires_payment_method'
    expect(await provider.refuse(credentials, attempt, reported)).toEqual({
      refused: false,
      unavailable: 'the payment is requires_payment_method at Stripe',
    })
    expect(stripe.calls('POST', `/v1/payment_intents/${payment.id}/cancel`)).toEqual([])
  })
})

describe('refuse', () => {
  // Captured for less in Stripe's dashboard after another attempt paid the order: the payment
  // kept is recorded at what Stripe took.
  it('answers what Stripe took of a payment it cannot refuse', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    payment.status = 'succeeded'
    payment.received = 9000
    const reported = { paidAmountMinor: 10000, paidAt: NOW, providerReference: payment.id }

    expect(await provider.refuse(credentials, attempt, reported)).toEqual({
      refused: false,
      paidAmountMinor: 9000,
    })
  })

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
    // Not refused, with what Stripe took of it.
    expect(
      await provider.refuse(blik.credentials, blik.attempt, reported(blik.attempt.id)),
    ).toEqual({ refused: false, paidAmountMinor: 10000 })
    expect(stripe.calls('POST', '/v1/refunds')).toEqual([])
  })
})

describe('state', () => {
  // A payment Stripe is still taking may yet succeed: answered unpaid, checkout would start
  // another attempt and the expiry would stop asking.
  it('is unavailable while the payment is still processing, by session and by payment', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'blik', NOW)
    const payment = stripe.paymentOf(attempt.id)!
    payment.status = 'processing'

    expect(await provider.state(credentials, attempt)).toEqual({
      state: 'unavailable',
      reason: 'the payment is processing at Stripe',
    })
    expect(
      await provider.state(credentials, { ...attempt, providerReference: payment.id }),
    ).toEqual({ state: 'unavailable', reason: 'the payment is processing at Stripe' })
  })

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

describe('state, of a session that ran out and of a payment Stripe does not know', () => {
  it('is not paid for a session that expired', async () => {
    const { credentials, attempt } = await started()
    stripe.expire(attempt.id)

    expect(await provider.state(credentials, attempt)).toEqual({ state: 'not-paid' })
  })

  it('is not paid for a session that is not complete, whatever payment it carries', async () => {
    const { credentials, attempt } = await started()
    stripe.pay(attempt.id, 'card', NOW)
    stripe.expire(attempt.id)

    expect(await provider.state(credentials, attempt)).toEqual({ state: 'not-paid' })
  })

  it('is not paid for a payment Stripe does not know, and unavailable while Stripe is down', async () => {
    const { credentials, attempt } = await started()
    const named = { ...attempt, providerReference: 'pi_unknown' }

    expect(await provider.state(credentials, named)).toEqual({ state: 'not-paid' })
    stripe.down = true
    expect(await provider.state(credentials, named)).toEqual({
      state: 'unavailable',
      reason: 'Stripe answered 503 to payment_intents',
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

  describe('of a fee Stripe does not give in the shop’s currency', () => {
    /** A BLIK payment taken, its charge changed by `change`, and what the module keeps of it. */
    async function kept(
      change: (payment: NonNullable<ReturnType<typeof stripe.paymentOf>>) => void,
    ) {
      const { credentials, attempt } = await started()
      stripe.pay(attempt.id, 'blik', NOW)
      const payment = stripe.paymentOf(attempt.id)!
      change(payment)
      const information = await provider.information(credentials, attempt, {
        paidAmountMinor: 10000,
        paidAt: NOW,
        providerReference: payment.id,
      })
      return { information, id: payment.id }
    }

    it('keeps no commission while the charge has no balance transaction yet', async () => {
      const { information, id } = await kept((payment) => (payment.noBalance = true))

      expect(information).toEqual({ transaction: id })
    })

    it('keeps no commission of a balance transaction in another currency', async () => {
      const { information, id } = await kept((payment) => (payment.balanceCurrency = 'eur'))

      expect(information).toEqual({ transaction: id })
    })

    it('keeps no commission of a fee of nothing', async () => {
      const { information, id } = await kept((payment) => (payment.fee = 0))

      expect(information).toEqual({ transaction: id })
    })
  })
})
