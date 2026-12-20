import { randomBytes, randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { describe, expect, it } from 'vitest'
import { type AttemptOf, type StartRequest } from '../../src/modules/payments/provider'
import { type Answer, StripeClient } from '../../src/modules/payments/stripe/client'
import { StripeProvider } from '../../src/modules/payments/stripe/stripe-provider'
import { delivered } from '../stripe-stand-in'

// Stripe's own answers, from the sandbox kept for CI, read by the module's own code. The
// stand-in of test/stripe-stand-in.ts answers as Stripe's documentation says, and the module's
// tests run against it; this checks that Stripe still answers so, at the version the module pins.
// What happens on Stripe's page cannot be automated and stays a check by hand. It runs weekly in
// .github/workflows/stripe-sandbox.yml, never with the other tests: vitest.sandbox.config.ts.

const key = process.env.STRIPE_SANDBOX_KEY?.trim() ?? ''
// A missing key fails the run rather than skipping it, which would pass.
if (!/^rk_test_[A-Za-z0-9]+$/.test(key)) {
  throw new Error('STRIPE_SANDBOX_KEY must be a restricted key of a Stripe sandbox')
}

/**
 * Stripe's client as the module calls it, but for a `429`, which is retried with a growing wait:
 * the sandbox takes 25 requests a second.
 */
class PatientClient extends StripeClient {
  override async call(...args: Parameters<StripeClient['call']>): Promise<Answer> {
    for (let tries = 1; ; tries++) {
      const answer = await super.call(...args)
      if (answer.status !== 429 || tries === 5) return answer
      await sleep(500 * 2 ** tries)
    }
  }
}

const client = new PatientClient()
const provider = new StripeProvider({ client })
/** The same module with its clock stopped at 1970: a time it took from its clock is decades off. */
const stopped = new StripeProvider({ client, now: () => new Date(0) })
// The signing secret is ours alone: a failure's event is signed here, as Stripe would sign it.
const credentials = { apiKey: key, webhookSecret: `whsec_${randomBytes(24).toString('hex')}` }

const AMOUNT = 1000
type Payment = Record<string, unknown> & { id: string; status: string }
/** The fields of a request, as the module's client sends them. */
type Fields = NonNullable<Parameters<StripeClient['call']>[3]>

/**
 * What Stripe says of a call it refused, for the run's log: its error's codes, the field it names
 * and its message alone. The rest of an error may hold the payment with its client secret, and the
 * log of a workflow of this repository is public.
 */
function refusal(answer: Answer) {
  const body = answer.body as { error?: Record<string, unknown> } | undefined
  const { type, code, decline_code, param, message } = body?.error ?? {}
  return JSON.stringify({ status: answer.status, type, code, decline_code, param, message })
}

/** A call that must answer 200, with its body. */
async function ok(method: 'GET' | 'POST', path: string, fields: Fields = {}) {
  const answer = await client.call(key, method, path, fields)
  expect(answer.status, `${method} ${path}: ${refusal(answer)}`).toBe(200)
  return answer.body as Payment
}

/**
 * An attempt of the shop, and its payment at Stripe made directly, with nothing confirmed. Stripe
 * takes no list of payment methods for a payment: the sandbox's settings turn on card and BLIK, as
 * an org's do for the module's sessions.
 */
async function created(fields: Fields) {
  const attempt: AttemptOf = {
    id: randomUUID(),
    amountMinor: AMOUNT,
    currency: 'PLN',
    reference: 'SBX1',
  }
  const payment = await ok('POST', '/v1/payment_intents', {
    amount: AMOUNT,
    currency: 'pln',
    metadata: { opos_attempt: attempt.id },
    ...fields,
  })
  return { attempt: { ...attempt, providerReference: payment.id }, id: payment.id }
}

/** Confirms a payment: a refusal answers 402, and the payment then tells why. */
async function confirm(id: string, fields: Fields) {
  // Stripe asks where a buyer would come back to whenever the methods are the account's own
  const answer = await client.call(key, 'POST', `/v1/payment_intents/${id}/confirm`, {
    return_url: 'https://example.com/result',
    ...fields,
  })
  expect([200, 402], `confirm ${id}: ${refusal(answer)}`).toContain(answer.status)
}

const read = (id: string) => ok('GET', `/v1/payment_intents/${id}`)

/** The payment once Stripe stopped taking it: a BLIK code is decided within about a minute. */
async function decided(id: string, seconds = 100) {
  const until = Date.now() + seconds * 1000
  for (;;) {
    const payment = await read(id)
    if (!['requires_action', 'processing'].includes(payment.status)) return payment
    if (Date.now() > until) throw new Error(`${id} is still ${payment.status}`)
    await sleep(2000)
  }
}

/**
 * What the module records of a failure: its event names the payment, and the module reads the
 * failure the payment holds at the pinned version, as it does for an event of an endpoint at any
 * version (docs/adr/0187-read-a-stripe-failures-reason-from-the-payment.md). The event here
 * carries the payment's identifier and metadata alone, so nothing of the answer comes from it.
 */
async function failureOf(attempt: AttemptOf, payment: Payment) {
  const event = {
    id: `evt_sandbox_${randomBytes(8).toString('hex')}`,
    object: 'event',
    type: 'payment_intent.payment_failed',
    created: Math.floor(Date.now() / 1000),
    data: { object: { id: payment.id, object: 'payment_intent', metadata: payment.metadata } },
  }
  const { raw, header } = delivered(event, credentials.webhookSecret)
  const read = provider.read(credentials, attempt, JSON.parse(raw), false, {
    raw: Buffer.from(raw),
    headers: { 'stripe-signature': header },
  })
  expect(read).toMatchObject({ kind: 'failure', providerReference: payment.id })
  return provider.failure(credentials, attempt, payment.id)
}

describe('a Stripe sandbox, read by the module', () => {
  it('accepts the key', async () => {
    expect(await provider.connect(credentials)).toEqual({ outcome: 'accepted' })
  })

  it('opens a session as start asks for it, with card held and BLIK', async () => {
    const request: StartRequest = {
      id: randomUUID(),
      amountMinor: AMOUNT,
      currency: 'PLN',
      reference: 'SBX1',
      description: 'OPOS sandbox check',
      email: 'buyer@example.com',
      locale: 'pl',
      returnUrl: 'https://example.com/result#token=sandbox',
      payableUntil: new Date(Date.now() + 3_600_000),
      notificationUrl: 'unused',
      additionalNotificationUrl: 'unused',
    }
    const started = await provider.start(credentials, request)
    if (started.outcome !== 'started') throw new Error(`not started: ${started.reason}`)
    expect(started.redirectUrl).toMatch(/^https:\/\/checkout\.stripe\.com\//)
    const session = await ok('GET', `/v1/checkout/sessions/${started.providerReference}`)
    expect(session).toMatchObject({
      status: 'open',
      mode: 'payment',
      currency: 'pln',
      amount_total: AMOUNT,
      client_reference_id: request.id,
      payment_method_options: { card: { capture_method: 'manual' } },
    })
    expect(session.payment_method_types).toEqual(expect.arrayContaining(['card', 'blik']))
    const attempt = { ...request, providerReference: started.providerReference }
    expect(await provider.state(credentials, attempt)).toEqual({ state: 'not-paid' })
    await ok('POST', `/v1/checkout/sessions/${started.providerReference}/expire`)
  })

  it('holds a card payment, and captures it with its fee', async () => {
    const { attempt, id } = await created({
      capture_method: 'manual',
    })
    await confirm(id, { payment_method: 'pm_card_visa' })
    // Read through the stopped clock, so a time taken from the module's clock fails below
    const state = await stopped.state(credentials, attempt)
    expect(state).toMatchObject({
      state: 'paid',
      payment: { paidAmountMinor: AMOUNT, providerReference: id },
    })
    if (state.state !== 'paid') return
    // Made at the time of Stripe's charge, not the fallback of the module's clock.
    expect(Math.abs(state.payment.paidAt.getTime() - Date.now())).toBeLessThan(600_000)

    expect(await provider.settle(credentials, attempt, state.payment)).toEqual({
      outcome: 'settled',
      paidAmountMinor: AMOUNT,
    })
    // The charge's balance transaction may come a moment after the capture.
    const until = Date.now() + 30_000
    let information = await provider.information(credentials, attempt, state.payment)
    while (!information.commissionMinor && Date.now() < until) {
      await sleep(2000)
      information = await provider.information(credentials, attempt, state.payment)
    }
    expect(information.transaction).toBe(id)
    expect(Number(information.commissionMinor)).toBeGreaterThan(0)
  })

  it('cancels a held card payment', async () => {
    const { attempt, id } = await created({
      capture_method: 'manual',
    })
    await confirm(id, { payment_method: 'pm_card_visa' })
    const state = await provider.state(credentials, attempt)
    if (state.state !== 'paid') throw new Error(`the payment is ${state.state}`)
    expect(await provider.refuse(credentials, attempt, state.payment)).toEqual({ refused: true })
    expect((await read(id)).status).toBe('canceled')
    expect(await provider.state(credentials, attempt)).toEqual({ state: 'not-paid' })
  })

  it.each([
    ['pm_card_visa_chargeDeclined', 'declined', 'generic_decline'],
    ['pm_card_visa_chargeDeclinedInsufficientFunds', 'insufficient-funds', 'insufficient_funds'],
  ])('reads a card declined as %s', async (card, reason, code) => {
    const { attempt, id } = await created({
      capture_method: 'manual',
    })
    await confirm(id, { payment_method: card })
    const payment = await read(id)
    expect(payment.status).toBe('requires_payment_method')
    expect(await failureOf(attempt, payment)).toMatchObject({
      outcome: 'failed',
      failure: { reason, code },
    })
  })

  // Each BLIK payment waits at Stripe, a timeout a minute: they run side by side.
  describe.concurrent('BLIK', () => {
    /** A BLIK payment confirmed with any code, its outcome set by the buyer's email. */
    async function blik(email: string) {
      const { attempt, id } = await created({})
      await confirm(id, {
        payment_method_data: { type: 'blik', billing_details: { email } },
        payment_method_options: { blik: { code: '123456' } },
      })
      return { attempt, payment: await decided(id) }
    }

    it('takes a payment at once, settled with no capture', async () => {
      const { attempt, payment } = await blik('buyer@example.com')
      expect(payment.status).toBe('succeeded')
      const state = await provider.state(credentials, attempt)
      expect(state).toMatchObject({ state: 'paid', payment: { paidAmountMinor: AMOUNT } })
      if (state.state !== 'paid') return
      expect(await provider.settle(credentials, attempt, state.payment)).toEqual({
        outcome: 'settled',
        paidAmountMinor: AMOUNT,
      })
    })

    // The patterns of Stripe's guide to BLIK, "Simulate failures in a sandbox".
    it.each([
      ['invalid_code', 'wrong-code', 'code_invalid'],
      ['expired_code', 'timed-out', 'code_expired'],
      ['limit_exceeded', 'declined', 'payment_limit_exceeded'],
      ['insufficient_funds', 'insufficient-funds', 'insufficient_funds'],
      ['customer_declined', 'canceled', 'customer_declined'],
      ['bank_declined', 'declined', 'partner_generic_decline'],
      ['blik_declined', 'declined', 'partner_generic_decline'],
      ['customer_timeout', 'timed-out', 'payment_method_provider_timeout'],
      ['bank_timeout', 'timed-out', 'payment_method_provider_timeout'],
      ['blik_timeout', 'timed-out', 'payment_method_provider_timeout'],
    ])('reads a failure of %s', async (pattern, reason, code) => {
      const { attempt, payment } = await blik(`${pattern}@example.com`)
      expect(payment.status).toBe('requires_payment_method')
      expect(await failureOf(attempt, payment)).toMatchObject({
        outcome: 'failed',
        failure: { reason, code },
      })
    })
  })
})
