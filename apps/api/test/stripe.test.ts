import { Logger } from '@nestjs/common'
import { type NestExpressApplication } from '@nestjs/platform-express'
import {
  type Offer,
  type PlacedOrder,
  RESULT_TOKEN_HEADER,
  type StartedAttempt,
} from '@opos/contract'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ROUTE_RATE_LIMITS, RouteRateLimiter } from '../src/common/rate-limit/route-rate-limit'
import { loadEnv } from '../src/config/env'
import { STAND_IN_TOKEN } from '../src/modules/checkout/bot-check'
import { OrderEmailsOutbox } from '../src/modules/checkout/order-emails.service'
import { OrderExpiry } from '../src/modules/checkout/order-expiry.service'
import { PaymentProviders } from '../src/modules/payments/payment-providers'
import { STRIPE_VERSION } from '../src/modules/payments/stripe/client'
import { createApp } from './app'
import { createAccount, deleteCreatedAccounts, session, signIn, testEmail } from './auth'
import { deleteMail, waitForMail } from './mailpit'
import { delivered, type StandInEvent, stripeKey, StripeStandIn } from './stripe-stand-in'
import {
  addEdition,
  addEditionAccess,
  addOrg,
  addTicketType,
  closeShop,
  closeTenantDb,
  connectAccount,
  deleteCreatedTenants,
  jobTime,
  loseCredentials,
  makeShopReady,
  member,
  openShop,
  restore,
  setColumn,
  setPublished,
  storedProviderAccount,
  storedRows,
  suspend,
  tenantWithHead,
} from './tenants'

// Stripe behind the port of a payment provider (docs/specs/0032-stripe.md), against a stand-in
// for its API that answers as its documentation says. The rules of the order are those of
// checkout and orders: here is only what is Stripe's own.

let app: NestExpressApplication
let stripe: StripeStandIn
const env = loadEnv()
const api = env.API_URL.replace(/\/+$/, '')
const addresses: string[] = []

beforeAll(async () => {
  stripe = await StripeStandIn.start()
  app = await createApp({ STRIPE_URL: stripe.url })
  await app.listen(0, '127.0.0.1')
})

afterEach(() => {
  stripe.down = false
  stripe.captureDown = false
  stripe.cancelDown = false
  stripe.paymentReadAnswers = undefined
})

afterAll(async () => {
  await Promise.all(addresses.map((address) => deleteMail(address)))
  await deleteCreatedTenants()
  await deleteCreatedAccounts()
  await closeTenantDb()
  await app.close()
  await stripe.close()
})

const MINUTE = 60_000
/** What the stand-in's failure event tells of the card, which nothing of the API keeps or logs. */
const CARD_DETAILS = ['pm_standin', 'last4', 'exp_month', 'visa']
let nextSecret = 1

/** An account Stripe knows, and its credentials as an org gives them. */
function account(mode: 'live' | 'test' = 'live') {
  const credentials = {
    apiKey: stripe.key(mode),
    webhookSecret: `whsec_standin${nextSecret++}x${Date.now()}`,
  }
  return { credentials, secret: credentials.webhookSecret }
}

type Tenant = Awaited<ReturnType<typeof tenantWithHead>>

/**
 * A published edition with an open shop paid into a Stripe account, and one ticket type at the
 * price given.
 */
async function shop(price = 10000) {
  const t = await tenantWithHead()
  const edition = await addEdition(t.id)
  await setPublished(edition, true)
  await makeShopReady(t.id, edition)
  const { credentials, secret } = account()
  await connectAccount(t.id, 'stripe', credentials)
  await openShop(t.id, edition)
  const standard = await addTicketType(t.id, edition, { name: 'Standard', amountMinor: price })
  const editions = await request(app.getHttpServer()).get(`/public/tenants/${t.slug}/editions`)
  const slug = (editions.body as { slug: string }[])[0]!.slug
  const order = (email: string) =>
    request(app.getHttpServer())
      .post(`/public/tenants/${t.slug}/editions/${slug}/shop/orders`)
      .send({
        cart: { ticket: { ticketTypeId: standard } },
        holderName: 'Ada Lovelace',
        ageBand: 'adult',
        email,
        emailConfirmation: email,
        // Stripe asks no consent in the shop.
        providerConsentAccepted: false,
        expectedTotalMinor: price,
        botCheckToken: STAND_IN_TOKEN,
      })
  const place = async (email = 'buyer@example.test') =>
    (await order(email).expect(201)).body as PlacedOrder
  const start = (placed: PlacedOrder) =>
    request(app.getHttpServer())
      .post(`/public/tenants/${t.slug}/orders/${placed.orderId}/payment-attempts`)
      .set(RESULT_TOKEN_HEADER, placed.resultToken)
  /** Starts an attempt and answers its identifier: the reference of its session. */
  const started = async (placed: PlacedOrder) => {
    await start(placed).expect(201)
    const attempts = await storedRows('payment_attempts', t.id)
    return String(attempts.findLast((attempt) => attempt.order_id === placed.orderId)!.id)
  }
  const stored = async (placed: PlacedOrder) =>
    (await storedRows('orders', t.id)).find((row) => row.id === placed.orderId)!
  const attempts = () => storedRows('payment_attempts', t.id)
  const emails = async (kind: string) =>
    (await storedRows('order_emails', t.id))
      .filter((row) => row.kind === kind)
      .map((row) => String(row.recipient))
      .sort()
  const offer = async () =>
    (await request(app.getHttpServer()).get(`/public/tenants/${t.slug}/editions/${slug}/shop`))
      .body as Offer
  /** Stripe sends an event of this convention's account, signed with its endpoint's secret. */
  const notify = (event: StandInEvent, at = new Date()) => deliver(event, secret, at)
  /** The result page's answer for the order. */
  const result = async (placed: PlacedOrder) =>
    (
      await request(app.getHttpServer())
        .get(`/public/tenants/${t.slug}/orders/${placed.orderId}/result`)
        .set(RESULT_TOKEN_HEADER, placed.resultToken)
        .expect(200)
    ).body as { failureReason: string | null }
  return {
    t,
    edition,
    standard,
    credentials,
    secret,
    order,
    place,
    start,
    started,
    stored,
    attempts,
    emails,
    offer,
    notify,
    result,
  }
}

/** The emails of the orgs an alert of the shop goes to: its head and one with tickets write access. */
async function orgs(s: Awaited<ReturnType<typeof shop>>) {
  const writer = await member()
  const writes = await addOrg(s.t.id, writer)
  await addEditionAccess(s.t.id, writes, s.edition, { tickets: 'write' })
  return [s.t.head.email, writer.email].map((email) => email.toLowerCase()).sort()
}

/** Stripe sends an event to the one address of its notifications, signed with a secret. */
const deliver = (event: object, secret: string, at = new Date()) => {
  const { raw, header } = delivered(event, secret, at)
  return request(app.getHttpServer())
    .post('/payments/stripe/notifications')
    .set('Content-Type', 'application/json; charset=utf-8')
    .set('Stripe-Signature', header)
    .send(raw)
}

const captures = (paymentId: string) =>
  stripe.calls('POST', `/v1/payment_intents/${paymentId}/capture`)
const reads = (paymentId: string) => stripe.calls('GET', `/v1/payment_intents/${paymentId}`)
const cancels = (paymentId: string) =>
  stripe.calls('POST', `/v1/payment_intents/${paymentId}/cancel`)

describe('connecting a Stripe account', () => {
  const connect = (t: Tenant, credentials: object, path = '/shop/provider-account') =>
    request(app.getHttpServer())
      .put(path)
      .use(session(t.head.token))
      .set('X-Tenant-Slug', t.slug)
      .send({ provider: 'stripe', credentials })

  // A live key waits for the org's word that Stripe activated the account (A7).
  it('checks the key by reading the account’s sessions, and waits for the activation to be confirmed', async () => {
    const t = await tenantWithHead()
    const { credentials } = account()

    const res = await connect(t, credentials).expect(200)

    expect(res.body).toMatchObject({
      account: {
        provider: 'stripe',
        ready: false,
        missing: ['provider.activation-unconfirmed'],
        activationNeeded: true,
        activationConfirmedAt: null,
      },
    })
    const [call] = stripe.received.slice(-1)
    expect(call).toMatchObject({
      method: 'GET',
      path: '/v1/checkout/sessions',
      fields: { limit: '1' },
    })
    expect(call!.headers.authorization).toBe(`Bearer ${credentials.apiKey}`)
    expect(call!.headers['stripe-version']).toBe(STRIPE_VERSION)
    // Stored sealed, and never answered.
    const [row] = await storedRows('payment_provider_accounts', t.id)
    for (const secret of Object.values(credentials)) {
      expect(JSON.stringify(res.body)).not.toContain(secret)
      expect(JSON.stringify(row)).not.toContain(secret)
    }
  })

  // The org enters this address in Stripe's dashboard, as the endpoint of its signing secret.
  it('shows the org the address Stripe sends its notifications to', async () => {
    const t = await tenantWithHead()

    const res = await request(app.getHttpServer())
      .get('/shop/provider-account')
      .use(session(t.head.token))
      .set('X-Tenant-Slug', t.slug)
      .expect(200)

    expect(res.body).toMatchObject({
      providers: ['fake', 'przelewy24', 'stripe'],
      notificationAddresses: { stripe: `${api}/payments/stripe/notifications` },
    })
  })

  it('refuses a full-access key, or credentials short of the secret, without sending them', async () => {
    const t = await tenantWithHead()
    const { credentials } = account()
    const before = stripe.received.length

    for (const refused of [
      { ...credentials, apiKey: ['sk', 'live', 'a1B2c3D4e5F6'].join('_') },
      { ...credentials, webhookSecret: 'not-a-signing-secret' },
      { apiKey: credentials.apiKey },
    ]) {
      const res = await connect(t, refused).expect(422)
      expect(res.body).toMatchObject({ code: 'provider.credentials-refused' })
    }
    expect(stripe.received.length).toBe(before)
    expect(await storedRows('payment_provider_accounts', t.id)).toEqual([])
  })

  it('stores nothing of a key Stripe refuses, and logs why, with none of the key', async () => {
    const t = await tenantWithHead()
    const unknown = { ...account().credentials, apiKey: stripeKey('live') }
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      await connect(t, unknown).expect(422)

      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        'PUT /shop/provider-account: The provider refused the credentials: Stripe answered 401 to checkout/sessions',
      ])
      for (const secret of Object.values(unknown)) {
        expect(JSON.stringify(warn.mock.calls)).not.toContain(secret)
      }
    } finally {
      warn.mockRestore()
    }
    expect(await storedRows('payment_provider_accounts', t.id)).toEqual([])
  })

  it('stores nothing while Stripe does not answer, and says so', async () => {
    const t = await tenantWithHead()
    stripe.down = true

    const res = await connect(t, account().credentials).expect(503)

    expect(res.body).toMatchObject({ code: 'provider.unavailable' })
    expect(await storedRows('payment_provider_accounts', t.id)).toEqual([])
  })

  // A sandbox key takes no money: it connects as the test account, and off production as the
  // real account too (docs/specs/0023, T3). Production, where the real account takes money
  // alone, is the port's own to refuse (payment-providers.test.ts).
  it('connects a sandbox key as the test account and, off production, as the real one', async () => {
    const t = await tenantWithHead()

    await connect(t, account('test').credentials, '/shop/test-provider-account').expect(200)
    await connect(t, account('test').credentials).expect(200)
  })

  it('is ready once the org confirmed that Stripe activated the account', async () => {
    const t = await tenantWithHead()
    await connect(t, account().credentials).expect(200)

    const res = await request(app.getHttpServer())
      .put('/shop/provider-account/activation')
      .use(session(t.head.token))
      .set('X-Tenant-Slug', t.slug)
      .send({ confirmed: true, version: (await storedProviderAccount(t.id))!.version })
      .expect(200)

    expect(res.body).toMatchObject({
      account: { ready: true, missing: [], activationNeeded: true },
    })
  })

  it('is ready at once with a sandbox key, which takes no money', async () => {
    const t = await tenantWithHead()

    const res = await connect(t, account('test').credentials).expect(200)

    expect(res.body).toMatchObject({
      account: { provider: 'stripe', ready: true, missing: [], activationNeeded: false },
    })
  })

  it('refuses a live key as the test account, without sending it to Stripe', async () => {
    const t = await tenantWithHead()
    const before = stripe.received.length

    const res = await connect(t, account('live').credentials, '/shop/test-provider-account')

    expect(res.status).toBe(422)
    expect(res.body).toMatchObject({ code: 'provider.credentials-refused' })
    expect(stripe.received.length).toBe(before)
  })
})

describe('the shop of a convention paid through Stripe', () => {
  it('names two methods and asks no consent of the provider', async () => {
    const s = await shop()

    expect((await s.offer()).provider).toEqual({
      name: 'stripe',
      methods: ['blik', 'card'],
      consent: null,
      maxEmailLength: 254,
      minTotalMinor: 200,
    })
  })

  it('refuses an order below the lowest charge Stripe takes, writing nothing', async () => {
    const s = await shop(199)

    const res = await s.order('buyer@example.test')

    expect(res.status).toBe(422)
    expect(res.body).toMatchObject({ code: 'order.total-too-low', params: { minTotalMinor: 200 } })
    expect(await storedRows('orders', s.t.id)).toEqual([])
  })

  it('places an order of the lowest charge Stripe takes', async () => {
    const s = await shop(200)

    await s.place()
  })

  // An order with nothing to pay asks Stripe for no charge, so no lowest one holds it back.
  it('places an account’s order with nothing to pay, paid at once', async () => {
    const s = await shop(0)
    const email = testEmail()
    await createAccount({}, { email })

    const res = await request(app.getHttpServer())
      .post(`/editions/${s.edition}/shop/orders`)
      .use(session(await signIn(email)))
      .set('X-Tenant-Slug', s.t.slug)
      .send({
        cart: { ticket: { ticketTypeId: s.standard } },
        holderName: 'Ada Lovelace',
        ageBand: 'adult',
        providerConsentAccepted: false,
        expectedTotalMinor: 0,
        botCheckToken: STAND_IN_TOKEN,
      })

    expect(res.status).toBe(201)
    expect(await storedRows('orders', s.t.id)).toMatchObject([{ status: 'paid', total_minor: 0 }])
  })
})

describe('a payment attempt at Stripe', () => {
  it('opens a session of its own, saved first and kept by its identifier, and sends the buyer to it', async () => {
    const s = await shop()
    const placed = await s.place()
    const before = Date.now()

    const res = await s.start(placed).set('Accept-Language', 'pl').expect(201)

    const [attempt] = await s.attempts()
    const attemptId = String(attempt!.id)
    const session = stripe.sessionOf(attemptId)
    expect((res.body as StartedAttempt).redirectUrl).toBe(`${stripe.url}/pay/${session.id}`)
    const [call] = stripe.calls('POST', '/v1/checkout/sessions').slice(-1)
    expect(call!.headers['idempotency-key']).toBe(`opos-attempt-${attemptId}`)
    const { fields } = call!
    expect(fields).toEqual({
      mode: 'payment',
      client_reference_id: attemptId,
      'metadata[opos_attempt]': attemptId,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'pln',
      'line_items[0][price_data][unit_amount]': '10000',
      'line_items[0][price_data][product_data][name]': expect.stringContaining(
        placed.number,
      ) as string,
      // A card payment is held; BLIK is taken at once.
      'allowed_payment_method_types[0]': 'card',
      'allowed_payment_method_types[1]': 'blik',
      'payment_method_options[card][capture_method]': 'manual',
      'payment_intent_data[description]': expect.stringContaining(placed.number) as string,
      'payment_intent_data[metadata][opos_attempt]': attemptId,
      customer_email: 'buyer@example.test',
      locale: 'pl',
      success_url: expect.stringContaining(`/shop/result/${placed.orderId}#token=`) as string,
      cancel_url: fields.success_url,
      expires_at: expect.any(String) as string,
    })
    // Stripe's shortest time and a minute for the clocks.
    const closes = Number(fields.expires_at) * 1000
    expect(closes).toBeGreaterThanOrEqual(Math.floor(before / 1000) * 1000 + 31 * MINUTE)
    expect(closes).toBeLessThanOrEqual(Date.now() + 31 * MINUTE)
    // The buyer's name is not sent.
    expect(JSON.stringify(fields)).not.toContain('Ada')
    expect(attempt).toMatchObject({
      provider: 'stripe',
      status: 'started',
      amount_minor: 10000,
      provider_reference: session.id,
    })
  })

  it('ends an attempt whose session Stripe did not answer, and keeps no session for it', async () => {
    const s = await shop()
    const placed = await s.place()
    stripe.down = true

    const res = await s.start(placed).expect(503)

    expect(res.body).toMatchObject({ code: 'provider.unavailable' })
    expect(await s.attempts()).toMatchObject([
      { status: 'ended', rechecked_at: null, provider_reference: null },
    ])
  })

  // Stripe answered that the request is at fault: no session was created.
  it('ends an attempt Stripe refused as one nobody is asked about again', async () => {
    const s = await shop()
    const placed = await s.place()
    stripe.forget(s.credentials.apiKey)

    await s.start(placed).expect(503)

    const [attempt] = await s.attempts()
    expect(attempt).toMatchObject({ status: 'ended', confirmed_at: null })
    expect(attempt!.rechecked_at).not.toBeNull()
  })
})

describe('a card payment Stripe reports', () => {
  it('is captured at once, and only then pays the order', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)

    await s.notify(stripe.pay(attemptId, 'card')).expect(200)

    const payment = stripe.paymentOf(attemptId)!
    expect(captures(payment.id)).toHaveLength(1)
    expect(payment.status).toBe('succeeded')
    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    // The attempt keeps Stripe's identifier of the payment, and Stripe's fee.
    expect(await s.attempts()).toMatchObject([
      {
        status: 'paid',
        paid_amount_minor: 10000,
        money_with: 'convention',
        provider_reference: payment.id,
        information: { transaction: payment.id, commissionMinor: '129' },
      },
    ])
  })

  it('changes nothing when it is repeated, and is not captured again', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const event = stripe.pay(attemptId, 'card')

    await s.notify(event).expect(200)
    await s.notify(event).expect(200)

    expect(captures(stripe.paymentOf(attemptId)!.id)).toHaveLength(1)
    expect(await storedRows('order_qr_codes', s.t.id)).toHaveLength(1)
  })

  it('is taken again when the capture did not answer', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const event = stripe.pay(attemptId, 'card')
    stripe.captureDown = true

    const res = await s.notify(event).expect(503)

    expect(res.body).toMatchObject({ code: 'provider.unavailable' })
    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })

    // Stripe repeats an event it was not answered well for.
    stripe.captureDown = false
    await s.notify(event).expect(200)
    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
  })
})

describe('a BLIK payment Stripe reports', () => {
  it('was taken at once, and pays the order with no capture', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)

    await s.notify(stripe.pay(attemptId, 'blik')).expect(200)

    const payment = stripe.paymentOf(attemptId)!
    expect(captures(payment.id)).toEqual([])
    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    expect(await s.attempts()).toMatchObject([
      { status: 'paid', money_with: 'convention', provider_reference: payment.id },
    ])
  })
})

describe('a notification of Stripe', () => {
  // Stripe repeats only a notification it was not answered well for (N5). One the API cannot
  // judge for want of its convention's credentials, as after the sealing key was replaced by
  // mistake, is refused, to be taken once they open again.
  it('is refused for Stripe to repeat while the credentials of its convention cannot be opened', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    await loseCredentials(s.t.id)
    const event = stripe.pay(attemptId, 'blik')

    await s.notify(event).expect(503)

    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
    await connectAccount(s.t.id, 'stripe', s.credentials)
    await s.notify(event).expect(200)
    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
  })

  it('counts only once its signature holds, with the secret of its own convention, and is recent', async () => {
    const [s, other] = [await shop(), await shop()]
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const event = stripe.pay(attemptId, 'card')

    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      // Each is answered well, as an event sent to another endpoint of the same account is:
      // Stripe neither repeats it nor turns this endpoint off. Another convention's secret, a
      // secret nobody has, and a signature five minutes too old.
      await deliver(event, other.secret).expect(200)
      await deliver(event, 'whsec_nobodys').expect(200)
      await s.notify(event, new Date(Date.now() - 6 * MINUTE)).expect(200)
      // Signed, and with bytes other than the ones signed.
      const { header } = delivered(event, s.secret)
      await request(app.getHttpServer())
        .post('/payments/stripe/notifications')
        .set('Content-Type', 'application/json')
        .set('Stripe-Signature', header)
        .send(JSON.stringify(event, null, 1))
        .expect(200)
      // Unsigned.
      await request(app.getHttpServer())
        .post('/payments/stripe/notifications')
        .send(event)
        .expect(200)

      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual(
        Array.from(
          { length: 5 },
          () =>
            'POST /payments/stripe/notifications: The notification was not taken: its signature does not hold under the account of its attempt, or it is not of its attempt',
        ),
      )
    } finally {
      warn.mockRestore()
    }
    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
    expect(captures(stripe.paymentOf(attemptId)!.id)).toEqual([])
  })

  it('of another convention’s attempt changes nothing, signed with this convention’s secret', async () => {
    const [s, other] = [await shop(), await shop()]
    const placed = await other.place()
    const theirs = await other.started(placed)
    const event = stripe.pay(theirs, 'blik')

    // Answered well, as an event of an account two conventions share reaches both endpoints.
    await s.notify(event).expect(200)

    expect(await other.attempts()).toMatchObject([{ status: 'started', confirmed_at: null }])
    expect(await other.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
  })

  // An event of the account that no attempt of this API made, such as another environment's that
  // shares a sandbox: Stripe is answered well, so that it neither repeats it nor turns the
  // endpoint off.
  it('that names no attempt of this API is answered, changes nothing and says why', async () => {
    const s = await shop()
    const placed = await s.place()
    await s.started(placed)
    const before = await s.attempts()
    const completed = (attemptId: string | null) =>
      stripe.event('checkout.session.completed', {
        id: 'cs_elsewhere',
        object: 'checkout.session',
        status: 'complete',
        mode: 'payment',
        amount_total: 10000,
        currency: 'pln',
        payment_intent: 'pi_elsewhere',
        client_reference_id: attemptId,
        metadata: attemptId === null ? {} : { opos_attempt: attemptId },
      })
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      await s
        .notify(stripe.event('customer.created', { id: 'cus_1', object: 'customer' }))
        .expect(200)
      await s.notify(completed(null)).expect(200)
      await request(app.getHttpServer())
        .post('/payments/stripe/notifications')
        .send({ hello: 'world' })
        .expect(200)
      // An attempt nobody here made, and a name that is no attempt's identifier at all.
      await s.notify(completed(crypto.randomUUID())).expect(200)
      await s.notify(completed('attempt-of-another-shop')).expect(200)

      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        'POST /payments/stripe/notifications: The notification was not taken: it names no attempt',
        'POST /payments/stripe/notifications: The notification was not taken: it names no attempt',
        'POST /payments/stripe/notifications: The notification was not taken: it names no attempt',
        'POST /payments/stripe/notifications: The notification was not taken: no attempt of this API has its identifier',
        'POST /payments/stripe/notifications: The notification was not taken: no attempt of this API has its identifier',
      ])
    } finally {
      warn.mockRestore()
    }
    expect(await s.attempts()).toEqual(before)
    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
    expect(stripe.received.filter((call) => call.path.includes('pi_elsewhere'))).toEqual([])
  })

  // A suspended convention takes no payment, and its attempt answers as one this API does not
  // hold: Stripe is answered well, for the endpoint of an account two conventions share serves
  // both, and Stripe would otherwise repeat the event and turn the endpoint off for the other.
  // Nothing is lost: once the convention is restored, the expiry finds the payment at Stripe.
  const SUSPENDED =
    'POST /payments/stripe/notifications: The notification was not taken: the convention of its attempt is suspended'
  const endHold = (orderId: string) =>
    setColumn('orders', orderId, 'hold_ends_at', new Date(Date.now() - MINUTE).toISOString())

  it('of a suspended convention’s attempt is answered, asks Stripe nothing, and is found once it is restored', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const event = stripe.pay(attemptId, 'card')
    await suspend(s.t.id)
    const asked = stripe.received.length
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      await s.notify(event).expect(200)

      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([SUSPENDED])
    } finally {
      warn.mockRestore()
    }
    expect(stripe.received.slice(asked)).toEqual([])
    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
    expect(await s.attempts()).toMatchObject([{ status: 'started', confirmed_at: null }])

    await restore(s.t.id)
    await endHold(placed.orderId)
    await app.get(OrderExpiry).run(new Date(), { tenantId: s.t.id })

    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    expect(captures(stripe.paymentOf(attemptId)!.id)).toHaveLength(1)
  })

  // Suspended once the card was captured and before the order is decided: the money is with the
  // convention, and the expiry finds the payment taken once the convention is restored.
  it('of an attempt whose convention is suspended while it is confirmed is answered, and found once it is restored', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const providers = app.get(PaymentProviders)
    const settle = providers.settle.bind(providers)
    const settling = vi
      .spyOn(providers, 'settle')
      .mockImplementationOnce(async (...args: Parameters<typeof settle>) => {
        const answer = await settle(...args)
        await suspend(s.t.id)
        return answer
      })
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      await s.notify(stripe.pay(attemptId, 'card')).expect(200)

      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([SUSPENDED])
    } finally {
      warn.mockRestore()
      settling.mockRestore()
    }
    const payment = stripe.paymentOf(attemptId)!
    expect(captures(payment.id)).toHaveLength(1)
    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
    expect(await s.attempts()).toMatchObject([{ status: 'started', confirmed_at: null }])

    await restore(s.t.id)
    await endHold(placed.orderId)
    await app.get(OrderExpiry).run(new Date(), { tenantId: s.t.id })

    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    expect(captures(payment.id)).toHaveLength(1)
  })

  it('is taken at the address of its provider alone', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const { raw, header } = delivered(stripe.pay(attemptId, 'blik'), s.secret)

    // At the address of an attempt, which Stripe never sends to.
    await request(app.getHttpServer())
      .post(`/payments/stripe/notifications/${attemptId}`)
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', header)
      .send(raw)
      .expect(404)
    // At the one address of a provider that has none.
    await request(app.getHttpServer())
      .post('/payments/przelewy24/notifications')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', header)
      .send(raw)
      .expect(404)

    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
  })

  it('of another event of the attempt changes nothing', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const session = stripe.sessionOf(attemptId)

    await s
      .notify(
        stripe.event('checkout.session.expired', {
          id: session.id,
          object: 'checkout.session',
          client_reference_id: attemptId,
          metadata: { opos_attempt: attemptId },
        }),
      )
      .expect(200)

    expect(await s.attempts()).toMatchObject([{ status: 'started', confirmed_at: null }])
  })
})

describe('a payment an order no longer needs', () => {
  it('by card is canceled, and its buyer is told the money stays with them', async () => {
    const s = await shop()
    const to = testEmail('buyer')
    addresses.push(to)
    const placed = await s.place(to)
    const [first, second] = [await s.started(placed), await s.started(placed)]

    await s.notify(stripe.pay(first, 'card')).expect(200)
    await s.notify(stripe.pay(second, 'card')).expect(200)

    const refused = stripe.paymentOf(second)!
    expect(captures(refused.id)).toEqual([])
    expect(cancels(refused.id)).toHaveLength(1)
    expect(refused.status).toBe('canceled')
    expect(await s.attempts()).toMatchObject([
      { id: first, status: 'paid', money_with: 'convention' },
      { id: second, status: 'refused', money_with: 'buyer' },
    ])
    await setColumn('tenants', s.t.id, 'default_locale', 'en')
    await app.get(OrderEmailsOutbox).run(jobTime(), { tenantId: s.t.id })
    const mails = await waitForMail(to, 2)
    const notNeeded = mails.find((mail) => mail.Subject.includes('does not need'))!
    expect(notNeeded.Text).toContain('your bank releases the money held on your card')
  })

  // A cancel that did not answer may or may not have reached Stripe, and a hold no cancel reached
  // is still the buyer's money: nothing is confirmed until Stripe repeats the notification.
  it('by card whose cancel does not answer is canceled when Stripe repeats it', async () => {
    const s = await shop()
    // Orgs who would be alerted of a payment kept.
    await orgs(s)
    const placed = await s.place()
    const [first, second] = [await s.started(placed), await s.started(placed)]
    await s.notify(stripe.pay(first, 'card')).expect(200)
    const event = stripe.pay(second, 'card')
    stripe.cancelDown = true

    const res = await s.notify(event).expect(503)

    expect(res.body).toMatchObject({ code: 'provider.unavailable' })
    expect(await s.attempts()).toMatchObject([
      { id: first, status: 'paid' },
      { id: second, confirmed_at: null, money_with: null },
    ])
    expect(await s.emails('payment-not-needed-orgs')).toEqual([])

    stripe.cancelDown = false
    await s.notify(event).expect(200)

    expect(stripe.paymentOf(second)!.status).toBe('canceled')
    expect(await s.attempts()).toMatchObject([
      { id: first, status: 'paid' },
      { id: second, status: 'refused', money_with: 'buyer' },
    ])
    expect(await s.emails('payment-not-needed-orgs')).toEqual([])
  })

  // Captured for less in Stripe's dashboard once another attempt paid the order: kept at what
  // Stripe took, which the orgs' alert and the sales export then read.
  it('by card captured for less already is kept at what Stripe took', async () => {
    const s = await shop()
    const placed = await s.place()
    const [first, second] = [await s.started(placed), await s.started(placed)]
    await s.notify(stripe.pay(first, 'card')).expect(200)
    const event = stripe.pay(second, 'card')
    const payment = stripe.paymentOf(second)!
    payment.status = 'succeeded'
    payment.received = 9000

    await s.notify(event).expect(200)

    expect(cancels(payment.id)).toEqual([])
    expect(await s.attempts()).toMatchObject([
      { id: first, status: 'paid', paid_amount_minor: 10000 },
      { id: second, status: 'paid', paid_amount_minor: 9000, money_with: 'convention' },
    ])
  })

  // Each email of a payment the order does not need tells of that payment, not of the one
  // confirmed last (docs/specs/0032-stripe.md, N10): the orgs return the BLIK payment, and the
  // buyer reads where each payment's money is.
  it('tells of each payment its emails are about, a BLIK one kept and a card one canceled', async () => {
    const s = await shop()
    const alerted = await orgs(s)
    addresses.push(...alerted)
    const to = testEmail('buyer')
    addresses.push(to)
    const placed = await s.place(to)
    const [first, blik, card] = [
      await s.started(placed),
      await s.started(placed),
      await s.started(placed),
    ]
    await s.notify(stripe.pay(first, 'card')).expect(200)
    await s.notify(stripe.pay(blik, 'blik')).expect(200)
    await s.notify(stripe.pay(card, 'card')).expect(200)

    await setColumn('tenants', s.t.id, 'default_locale', 'en')
    await app.get(OrderEmailsOutbox).run(jobTime(), { tenantId: s.t.id })

    const rows = await storedRows('order_emails', s.t.id)
    const kept = stripe.paymentOf(blik)!.id
    const toOrgs = rows.filter((row) => row.kind === 'payment-not-needed-orgs')
    expect(toOrgs.map((row) => String(row.recipient)).sort()).toEqual(alerted)
    for (const row of toOrgs) {
      expect(row.payment_attempt_id).toBe(blik)
      expect(String(row.body)).toContain(kept)
    }
    const toBuyer = rows.filter((row) => row.kind === 'payment-not-needed')
    const about = (attemptId: string) =>
      String(toBuyer.find((row) => row.payment_attempt_id === attemptId)?.body)
    expect(toBuyer).toHaveLength(2)
    expect(about(blik)).toContain('the money is with the convention')
    expect(about(card)).toContain('your bank releases the money held on your card')
  })

  it('by BLIK cannot be refused: it stays with the convention, and its orgs are alerted', async () => {
    const s = await shop()
    const alerted = await orgs(s)
    const placed = await s.place()
    const [first, second] = [await s.started(placed), await s.started(placed)]

    await s.notify(stripe.pay(first, 'blik')).expect(200)
    await s.notify(stripe.pay(second, 'blik')).expect(200)

    expect(cancels(stripe.paymentOf(second)!.id)).toEqual([])
    // No refund is asked for.
    expect(stripe.calls('POST', '/v1/refunds')).toEqual([])
    expect(await s.attempts()).toMatchObject([
      { id: first, status: 'paid', money_with: 'convention' },
      { id: second, status: 'paid', money_with: 'convention' },
    ])
    expect(await s.emails('payment-not-needed-orgs')).toEqual(alerted)
  })
})

describe('the state of an attempt at Stripe', () => {
  const endHold = (orderId: string, ago = MINUTE) =>
    setColumn('orders', orderId, 'hold_ends_at', new Date(Date.now() - ago).toISOString())

  // A payment made within the hold counts whenever it is found, also when its notification never
  // came: the expiry reads the session and its payment, then captures it.
  it('finds a payment whose notification never came, and captures it', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    stripe.pay(attemptId, 'card', new Date('2026-05-01T08:30:00Z'))
    await endHold(placed.orderId)

    await app.get(OrderExpiry).run(new Date(), { tenantId: s.t.id })

    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    expect(captures(stripe.paymentOf(attemptId)!.id)).toHaveLength(1)
    const [attempt] = await s.attempts()
    // Made at Stripe's own time of its charge.
    expect(new Date(String(attempt!.paid_at)).toISOString()).toBe('2026-05-01T08:30:00.000Z')
  })

  it('expires an order nobody paid, and one whose session Stripe never opened', async () => {
    const s = await shop()
    const [unpaid, unopened] = [await s.place(), await s.place('other@example.test')]
    await s.started(unpaid)
    stripe.down = true
    await s.start(unopened).expect(503)
    stripe.down = false
    await endHold(unpaid.orderId)
    await endHold(unopened.orderId)

    await app.get(OrderExpiry).run(new Date(), { tenantId: s.t.id })

    expect(await s.stored(unpaid)).toMatchObject({ status: 'expired' })
    expect(await s.stored(unopened)).toMatchObject({ status: 'expired' })
  })

  it('leaves an order whose provider does not answer', async () => {
    const s = await shop()
    const placed = await s.place()
    await s.started(placed)
    await endHold(placed.orderId)
    stripe.down = true

    await app.get(OrderExpiry).run(new Date(), { tenantId: s.t.id })

    expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment' })
  })

  it('confirms an earlier attempt that was paid instead of starting another', async () => {
    const s = await shop()
    const placed = await s.place()
    const first = await s.started(placed)
    stripe.pay(first, 'blik')
    const opened = stripe.calls('POST', '/v1/checkout/sessions').length

    const res = await s.start(placed).expect(409)

    expect(res.body).toMatchObject({ code: 'order.already-paid' })
    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    expect(stripe.calls('POST', '/v1/checkout/sessions')).toHaveLength(opened)
  })
})

describe('a payment of another amount than its order’s total at Stripe', () => {
  // A notification of another amount than its attempt's is not the attempt's (the module reads
  // it as none). The expiry reads the payment where Stripe holds it, whatever its amount: the
  // money is then with the convention, finished as any payment is, and an org settles the order.
  it('is captured, and sends the order to review', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    stripe.sessionOf(attemptId).fields['line_items[0][price_data][unit_amount]'] = '9000'
    stripe.pay(attemptId, 'card')
    await setColumn(
      'orders',
      placed.orderId,
      'hold_ends_at',
      new Date(Date.now() - MINUTE).toISOString(),
    )

    await app.get(OrderExpiry).run(new Date(), { tenantId: s.t.id })

    const payment = stripe.paymentOf(attemptId)!
    expect(payment.amount).toBe(9000)
    expect(captures(payment.id)).toHaveLength(1)
    expect(payment.status).toBe('succeeded')
    expect(await s.stored(placed)).toMatchObject({ status: 'needs-review' })
    expect(await s.attempts()).toMatchObject([
      { status: 'paid', paid_amount_minor: 9000, money_with: 'convention' },
    ])
  })

  // An org may capture a held payment for less in Stripe's dashboard before its notification is
  // taken: the order is decided on what Stripe took, not on the session's total.
  it('captured for less in Stripe’s dashboard, sends the order to review with what was taken', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const event = stripe.pay(attemptId, 'card')
    const payment = stripe.paymentOf(attemptId)!
    payment.status = 'succeeded'
    payment.received = 9000

    await s.notify(event).expect(200)

    expect(captures(payment.id)).toEqual([])
    expect(await s.stored(placed)).toMatchObject({
      status: 'needs-review',
      review_cause: 'amount',
    })
    expect(await s.attempts()).toMatchObject([
      { status: 'paid', paid_amount_minor: 9000, money_with: 'convention' },
    ])
    // Its emails tell of the payment that sent the order to review (N10).
    const told = (await storedRows('order_emails', s.t.id)).map((row) => [
      row.kind,
      row.payment_attempt_id,
    ])
    expect(told).toEqual(
      expect.arrayContaining([
        ['payment-under-review', attemptId],
        ['needs-review', attemptId],
      ]),
    )
  })
})

// A payment under way is confirmed with the account it started with, so its key stays while an
// order awaits payment, but for the same key given again and a key Stripe refuses (A5).
describe('the credentials of a Stripe account with a payment under way', () => {
  const connect = (t: Tenant, credentials: object) =>
    request(app.getHttpServer())
      .put('/shop/provider-account')
      .use(session(t.head.token))
      .set('X-Tenant-Slug', t.slug)
      .send({ provider: 'stripe', credentials })
  const endHold = (orderId: string) =>
    setColumn('orders', orderId, 'hold_ends_at', new Date(Date.now() - MINUTE).toISOString())
  const expiry = (tenantId: string) => app.get(OrderExpiry).run(new Date(), { tenantId })

  it('are corrected for the same key, with another signing secret', async () => {
    const s = await shop()
    const placed = await s.place()
    await s.started(placed)

    await connect(s.t, {
      apiKey: s.credentials.apiKey,
      webhookSecret: account().credentials.webhookSecret,
    }).expect(200)
  })

  // Another session of a paid order stays open until it closes (T3), and its event is judged
  // with the signing secret the convention holds when it comes.
  it('stay while another session of a paid order may still be paid, and its payment is found', async () => {
    const s = await shop()
    const alerted = await orgs(s)
    const placed = await s.place()
    const [first, second] = [await s.started(placed), await s.started(placed)]
    await s.notify(stripe.pay(first, 'blik')).expect(200)
    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    // An open shop keeps a ready account anyway (docs/specs/0031-confirm-a-provider-accounts-activation.md, P8).
    await closeShop(s.edition)

    const kept = await connect(s.t, account().credentials).expect(409)
    expect(kept.body).toMatchObject({ code: 'shop.payments-under-way' })

    await s.notify(stripe.pay(second, 'blik')).expect(200)
    expect(await s.attempts()).toMatchObject([
      { id: first, status: 'paid', money_with: 'convention' },
      { id: second, status: 'paid', money_with: 'convention' },
    ])
    expect(await s.emails('payment-not-needed-orgs')).toEqual(alerted)
  })

  it('give way to another key once Stripe refuses them, and the order nobody can be asked about expires', async () => {
    const s = await shop()
    const placed = await s.place()
    await s.started(placed)
    const another = account().credentials

    // Stripe still answers to the stored key: the payment is confirmed with it.
    const kept = await connect(s.t, another).expect(409)
    expect(kept.body).toMatchObject({ code: 'shop.payments-under-way' })

    // The key is gone at Stripe: nothing is confirmed with it again.
    stripe.forget(s.credentials.apiKey)
    await endHold(placed.orderId)
    expect(await expiry(s.t.id)).toMatchObject({ waiting: 1 })
    // Out of reach is no refusal.
    stripe.down = true
    await connect(s.t, another).expect(409)
    stripe.down = false

    // A live key of another account waits for its activation to be confirmed (A7), so it leaves an
    // open shop with no ready account: it waits for the shop to close
    // (docs/specs/0031-confirm-a-provider-accounts-activation.md, P8).
    await connect(s.t, another).expect(409)
    await closeShop(s.edition)
    await connect(s.t, another).expect(200)

    // The new account knows no such session: nothing was paid into it.
    expect(await expiry(s.t.id)).toMatchObject({ expired: 1 })
    expect(await s.stored(placed)).toMatchObject({ status: 'expired' })
  })
})

describe('the notifications of Stripe under a limit', () => {
  let limited: NestExpressApplication
  /** The default limit of this API: anything counted against it is refused at once. */
  const DEFAULT = 3

  beforeAll(async () => {
    limited = await createApp({ STRIPE_URL: stripe.url }, [], { limit: DEFAULT, ttl: 60_000 })
    await limited.listen(0, '127.0.0.1')
  })

  afterAll(async () => {
    await limited.close()
  })

  it('skip the default limit, and count against their address under a limit of their own', async () => {
    const ip = '203.0.113.80'
    const tell = (from = ip) =>
      request(limited.getHttpServer())
        .post('/payments/stripe/notifications')
        .set('X-Forwarded-For', from)
        .send({ hello: 'world' })
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      for (let told = 0; told <= DEFAULT; told += 1) await tell().expect(200)
      const { limit } = ROUTE_RATE_LIMITS.providerNotifications
      const limiter = limited.get(RouteRateLimiter)
      for (let told = DEFAULT + 1; told < limit; told += 1) {
        await limiter.consume('providerNotifications', `ip:${ip}`)
      }

      const res = await tell()

      expect(res.status).toBe(429)
      expect(res.body).toMatchObject({ code: 'request.rate-limited' })
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0)
      // Another address of Stripe is still heard.
      await tell('203.0.113.81').expect(200)
    } finally {
      warn.mockRestore()
    }
  })
})

describe('a failed payment Stripe reports', () => {
  it.each([
    [
      { code: 'card_declined', declineCode: 'insufficient_funds' },
      'insufficient-funds',
      'insufficient_funds',
    ],
    [{ code: 'card_declined', declineCode: 'generic_decline' }, 'declined', 'generic_decline'],
    [{ code: 'incorrect_cvc' }, 'wrong-code', 'incorrect_cvc'],
    // BLIK's, as a sandbox answers them.
    [
      { code: 'payment_method_invalid_parameter', declineCode: 'code_invalid' },
      'wrong-code',
      'code_invalid',
    ],
    [
      { code: 'payment_method_provider_decline', declineCode: 'customer_declined' },
      'canceled',
      'customer_declined',
    ],
    [
      { code: 'payment_method_provider_timeout', declineCode: 'generic_decline' },
      'timed-out',
      'payment_method_provider_timeout',
    ],
    // A code the module does not know is the general failure.
    [{ code: 'something_new' }, 'failed', 'something_new'],
  ])(
    'fails the attempt with %o as %s, with Stripe’s code kept and nothing of the card',
    async (failure, reason, code) => {
      const s = await shop()
      const placed = await s.place()
      const attemptId = await s.started(placed)

      await s.notify(stripe.fail(attemptId, { ...failure, message: 'Odmowa banku' })).expect(200)

      // Read from the payment, once.
      expect(reads(stripe.paymentOf(attemptId)!.id)).toHaveLength(1)
      expect(await s.attempts()).toMatchObject([
        {
          status: 'failed',
          failure_reason: reason,
          failure_code: code,
          failure_message: 'Odmowa banku',
        },
      ])
      expect(await s.stored(placed)).toMatchObject({ status: 'awaiting-payment', holds: true })
      const kept = JSON.stringify([await s.attempts(), await s.stored(placed)])
      for (const detail of CARD_DETAILS) expect(kept).not.toContain(detail)
    },
  )

  // docs/adr/0187-read-a-stripe-failures-reason-from-the-payment.md: an endpoint before
  // 2026-09-30.endive words every refused BLIK code `generic_decline`, and the payment read at the
  // pinned version tells the code as it is.
  it('fails the attempt with the reason its payment holds, whatever the version of the event', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)

    await s
      .notify(
        stripe.fail(attemptId, {
          code: 'payment_method_invalid_parameter',
          declineCode: 'code_invalid',
          olderDeclineCode: 'generic_decline',
          message: 'The BLIK code is invalid.',
        }),
      )
      .expect(200)

    expect(await s.attempts()).toMatchObject([
      {
        status: 'failed',
        failure_reason: 'wrong-code',
        failure_code: 'code_invalid',
        failure_message: 'The BLIK code is invalid.',
      },
    ])
    expect(await s.result(placed)).toMatchObject({ failureReason: 'wrong-code' })
  })

  // The buyer is told the event's reason at once, and Stripe repeats the event it was not
  // answered well for, which then tells the payment's.
  it('keeps the event’s reason while its payment cannot be read, and Stripe repeats it', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const event = stripe.fail(attemptId, {
      code: 'payment_method_invalid_parameter',
      declineCode: 'code_invalid',
      olderDeclineCode: 'generic_decline',
    })
    stripe.paymentReadAnswers = 500
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      const res = await s.notify(event).expect(503)

      expect(res.body).toMatchObject({ code: 'provider.unavailable' })
      expect(await s.attempts()).toMatchObject([
        { status: 'failed', failure_reason: 'declined', failure_code: 'generic_decline' },
      ])
      expect(await s.result(placed)).toMatchObject({ failureReason: 'declined' })
      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        'POST /payments/stripe/notifications: The payment provider is unavailable: Stripe answered 500 to payment_intents',
      ])
    } finally {
      warn.mockRestore()
    }

    stripe.paymentReadAnswers = undefined
    await s.notify(event).expect(200)
    expect(await s.attempts()).toMatchObject([
      { status: 'failed', failure_reason: 'wrong-code', failure_code: 'code_invalid' },
    ])
  })

  // Stripe may deliver an event twice: a repeat it cannot be asked about keeps the reason the
  // payment already gave, and puts no older wording over it.
  it('keeps the payment’s reason when a repeat of its event finds Stripe out of reach', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const event = stripe.fail(attemptId, {
      code: 'payment_method_invalid_parameter',
      declineCode: 'code_invalid',
      olderDeclineCode: 'generic_decline',
    })
    await s.notify(event).expect(200)
    stripe.paymentReadAnswers = 429
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      await s.notify(event).expect(503)
    } finally {
      warn.mockRestore()
    }

    expect(await s.attempts()).toMatchObject([
      { status: 'failed', failure_reason: 'wrong-code', failure_code: 'code_invalid' },
    ])
  })

  // A convention suspended while its payment is read takes no failure: Stripe is answered well, as
  // for any notification of a suspended convention, also when it could not be asked, for a repeat
  // would find the convention suspended alike.
  it.each([
    ['its payment is read', undefined],
    ['Stripe is out of reach', 500],
  ])('of a convention suspended while %s is answered and records nothing', async (_, answers) => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const providers = app.get(PaymentProviders)
    const failure = providers.failure.bind(providers)
    const reading = vi
      .spyOn(providers, 'failure')
      .mockImplementationOnce(async (...args: Parameters<typeof failure>) => {
        const answer = await failure(...args)
        await suspend(s.t.id)
        return answer
      })
    stripe.paymentReadAnswers = answers
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})

    try {
      await s
        .notify(stripe.fail(attemptId, { code: 'card_declined', declineCode: 'do_not_honor' }))
        .expect(200)

      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        'POST /payments/stripe/notifications: The notification was not taken: the convention of its attempt is suspended',
      ])
    } finally {
      warn.mockRestore()
      reading.mockRestore()
    }
    expect(reads(stripe.paymentOf(attemptId)!.id)).toHaveLength(1)
    expect(await s.attempts()).toMatchObject([
      { status: 'started', failure_reason: null, failure_code: null },
    ])
  })

  // Stripe clears the error once the buyer tries again: a failure that comes after the payment
  // went through, but before it is confirmed, fails nothing.
  it('records no failure whose payment went through since, and the payment then pays the order', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const failed = stripe.fail(attemptId, { code: 'card_declined', declineCode: 'do_not_honor' })
    const paid = stripe.pay(attemptId, 'card')

    await s.notify(failed).expect(200)

    expect(await s.attempts()).toMatchObject([
      { status: 'started', failure_reason: null, failure_code: null },
    ])
    expect(await s.result(placed)).toMatchObject({ failureReason: null })
    await s.notify(paid).expect(200)
    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
  })

  // The payment is read with the key of the attempt's own convention, and only the attempt the
  // event names records a failure.
  it('of another convention reads nothing of its payment, and fails nothing of either', async () => {
    const [s, other] = [await shop(), await shop()]
    const placed = await other.place()
    const theirs = await other.started(placed)
    const event = stripe.fail(theirs, { code: 'card_declined', declineCode: 'do_not_honor' })
    const payment = stripe.paymentOf(theirs)!.id

    // Signed with this convention's secret: its signature does not hold under the other's.
    await s.notify(event).expect(200)

    expect(reads(payment)).toEqual([])
    expect(await other.attempts()).toMatchObject([{ status: 'started', failure_reason: null }])
  })

  it('naming another convention’s payment records what its event told, and nothing of that payment', async () => {
    const [s, other] = [await shop(), await shop()]
    const placed = await s.place()
    const mine = await s.started(placed)
    const theirPlaced = await other.place()
    const theirs = await other.started(theirPlaced)
    stripe.fail(theirs, { code: 'payment_method_invalid_parameter', declineCode: 'code_invalid' })
    const event = stripe.fail(mine, { code: 'card_declined', declineCode: 'do_not_honor' })
    event.data.object.id = stripe.paymentOf(theirs)!.id

    await s.notify(event).expect(200)

    // Stripe does not know the other account's payment under this convention's key.
    expect(await s.attempts()).toMatchObject([
      { status: 'failed', failure_reason: 'declined', failure_code: 'do_not_honor' },
    ])
    expect(await other.attempts()).toMatchObject([{ status: 'started', failure_reason: null }])
  })

  it('changes nothing of an attempt already paid, and asks Stripe nothing of it', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    const failed = stripe.fail(attemptId, { code: 'card_declined', declineCode: 'do_not_honor' })
    await s.notify(stripe.pay(attemptId, 'card')).expect(200)
    const payment = stripe.paymentOf(attemptId)!.id
    const before = reads(payment).length

    await s.notify(failed).expect(200)

    expect(reads(payment)).toHaveLength(before)
    expect(await s.attempts()).toMatchObject([{ status: 'paid', failure_reason: null }])
  })

  // A failure does not close the attempt: a payment confirmed for it later still counts. Stripe's
  // page takes another card after a declined one, and the decline stays on the attempt for the orgs.
  it('does not close the attempt: a payment for it afterwards pays the order, the failure kept', async () => {
    const s = await shop()
    const placed = await s.place()
    const attemptId = await s.started(placed)
    await s
      .notify(
        stripe.fail(attemptId, {
          code: 'card_declined',
          declineCode: 'generic_decline',
          message: 'Odmowa banku',
        }),
      )
      .expect(200)

    await s.notify(stripe.pay(attemptId, 'card')).expect(200)

    expect(await s.stored(placed)).toMatchObject({ status: 'paid' })
    expect(await s.attempts()).toMatchObject([
      {
        status: 'paid',
        failure_reason: 'declined',
        failure_code: 'generic_decline',
        failure_message: 'Odmowa banku',
      },
    ])
  })
})

describe('the keys of a Stripe account', () => {
  it('are in no column and no log line, and no log line holds a card’s details, whatever the payment did', async () => {
    const s = await shop()
    const placed = await s.place()
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {})
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})

    try {
      const attemptId = await s.started(placed)
      await s
        .notify(stripe.fail(attemptId, { code: 'card_declined', declineCode: 'generic_decline' }))
        .expect(200)
      stripe.captureDown = true
      await s.notify(stripe.pay(attemptId, 'card')).expect(503)
      stripe.captureDown = false
      await s.notify(stripe.pay(attemptId, 'card')).expect(200)

      const logged = JSON.stringify([log.mock.calls, warn.mock.calls, error.mock.calls])
      const kept = JSON.stringify([
        await s.attempts(),
        await s.stored(placed),
        await storedRows('payment_provider_accounts', s.t.id),
        logged,
      ])
      for (const secret of Object.values(s.credentials)) expect(kept).not.toContain(secret)
      for (const detail of CARD_DETAILS) expect(logged).not.toContain(detail)
      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        'POST /payments/stripe/notifications: The payment provider is unavailable: Stripe answered 500 to payment_intents/capture',
      ])
    } finally {
      log.mockRestore()
      warn.mockRestore()
      error.mockRestore()
    }
  })
})
