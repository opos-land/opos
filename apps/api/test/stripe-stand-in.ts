import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { type AddressInfo } from 'node:net'
import { signatureHeader } from '../src/modules/payments/stripe/signature'

// A stand-in for Stripe's REST API that answers as its documentation says (version
// 2026-11-18.endive): a list of Checkout Sessions, a session created and read, a PaymentIntent
// read, captured and canceled. What a buyer does on Stripe's page, a test does here, and gets the
// event Stripe would send, which `delivered` signs with the endpoint's secret. An event may be
// worded at an endpoint's older version, while the payment read answers at the pinned one.

export interface Received {
  method: string
  path: string
  /** The fields of the request, from its query or its form, as Stripe reads them. */
  fields: Record<string, string>
  headers: IncomingMessage['headers']
}

interface Session {
  id: string
  key: string
  fields: Record<string, string>
  status: 'open' | 'complete' | 'expired'
  payment?: string
}

interface Payment {
  id: string
  key: string
  session: string
  status:
    | 'requires_payment_method'
    | 'requires_confirmation'
    | 'requires_action'
    | 'requires_capture'
    | 'processing'
    | 'succeeded'
    | 'canceled'
  amount: number
  currency: string
  attempt: string
  /** When it was created and when its charge was made, in seconds since the epoch. */
  created: number
  charged?: number
  /** What it took, when less than its amount: a capture for less made in Stripe's dashboard. */
  received?: number
  /** Stripe's fee of its charge, in minor units. */
  fee: number
  /** The currency of the charge's balance transaction, when it is not the payment's own. */
  balanceCurrency?: string
  /** While true the charge has no balance transaction yet, as in the first moments. */
  noBalance?: boolean
  /** The error of its last confirmation, which Stripe clears once the payment changes. */
  lastError?: Record<string, unknown>
}

/** An event of Stripe, as it is sent to a webhook endpoint. */
export interface StandInEvent {
  id: string
  object: 'event'
  type: string
  created: number
  data: { object: Record<string, unknown> }
}

const seconds = (at = new Date()) => Math.floor(at.getTime() / 1000)

/** A key of a Stripe account, built from its parts so that no string in the tests looks like one. */
export const stripeKey = (mode: 'live' | 'test', rest = randomBytes(12).toString('hex')) =>
  ['rk', mode, rest].join('_')

/** The bytes and the signature header of an event, as Stripe sends it to an endpoint. */
export function delivered(event: object, secret: string, at = new Date()) {
  const raw = JSON.stringify(event)
  return { raw, header: signatureHeader(Buffer.from(raw), secret, seconds(at)) }
}

const read = async (request: IncomingMessage) => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

const error = (status: number, message: string) => ({
  status,
  body: { error: { type: 'invalid_request_error', message } },
})

export class StripeStandIn {
  /** Every request it took, in order: what the module sent Stripe. */
  readonly received: Received[] = []
  /** While true no call answers well: Stripe is out of reach. */
  down = false
  /** While true a capture does not answer well, and everything else does. */
  captureDown = false
  /** While true a cancel does not answer well, and everything else does. */
  cancelDown = false
  /** While set a capture answers 200 with the payment in this status, and takes nothing. */
  captureAnswersStatus: string | undefined
  /** While set a payment read answers this status, and everything else answers well. */
  paymentReadAnswers: number | undefined
  private readonly keys = new Set<string>()
  private readonly sessions = new Map<string, Session>()
  private readonly payments = new Map<string, Payment>()
  /** The answer of each idempotency key, as Stripe repeats it for 24 hours. */
  private readonly repeated = new Map<string, { status: number; body: unknown }>()
  private next = 1

  private constructor(private readonly server: Server) {}

  static async start(): Promise<StripeStandIn> {
    const server = createServer()
    const standIn = new StripeStandIn(server)
    server.on('request', (request, response) => {
      void standIn.answer(request).then(({ status, body }) => {
        response.writeHead(status, { 'content-type': 'application/json' })
        response.end(JSON.stringify(body))
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return standIn
  }

  get url() {
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  close() {
    return new Promise<void>((resolve) => this.server.close(() => resolve()))
  }

  /** A restricted key of an account Stripe knows. */
  key(mode: 'live' | 'test' = 'live') {
    const key = stripeKey(mode)
    this.keys.add(key)
    return key
  }

  /** Stripe forgets a key, as when the org rolls it in the dashboard. */
  forget(key: string) {
    this.keys.delete(key)
  }

  /** The calls of one kind it took, such as `POST /v1/payment_intents`. */
  calls(method: string, path: string) {
    return this.received.filter((call) => call.method === method && call.path.startsWith(path))
  }

  session(id: string) {
    return this.sessions.get(id)
  }

  /** The session an attempt opened, by its reference. */
  sessionOf(attemptId: string) {
    const session = [...this.sessions.values()].find(
      (one) => one.fields.client_reference_id === attemptId,
    )
    if (!session) throw new Error(`Stripe opened no session for ${attemptId}`)
    return session
  }

  payment(id: string) {
    return this.payments.get(id)
  }

  /** The payment of an attempt's session, once the buyer paid or tried to. */
  paymentOf(attemptId: string) {
    const { payment } = this.sessionOf(attemptId)
    return payment === undefined ? undefined : this.payments.get(payment)
  }

  /**
   * The buyer pays on the session's page: by card the payment is held until the shop captures
   * it, by BLIK it is taken at once. Answers the event Stripe sends of the completed session.
   */
  pay(attemptId: string, method: 'card' | 'blik' = 'card', at = new Date()): StandInEvent {
    const session = this.sessionOf(attemptId)
    const payment = this.paymentFor(session, at)
    payment.status = method === 'card' ? 'requires_capture' : 'succeeded'
    payment.charged = seconds(at)
    delete payment.lastError
    session.status = 'complete'
    return this.event('checkout.session.completed', this.sessionView(session, false), at)
  }

  /** The session runs out unpaid, as Stripe ends it once its time is over. */
  expire(attemptId: string) {
    this.sessionOf(attemptId).status = 'expired'
  }

  /**
   * A payment on the session's page fails: the event Stripe sends of it. The payment keeps the
   * error; `olderDeclineCode` is the decline code an endpoint at an older version words it with
   * in the event, as one before 2026-09-30.endive words every refused BLIK code
   * `generic_decline`.
   */
  fail(
    attemptId: string,
    failure: { code: string; declineCode?: string; message?: string; olderDeclineCode?: string },
    at = new Date(),
  ): StandInEvent {
    const session = this.sessionOf(attemptId)
    const payment = this.paymentFor(session, at)
    payment.status = 'requires_payment_method'
    payment.lastError = {
      type: 'card_error',
      code: failure.code,
      decline_code: failure.declineCode,
      message: failure.message ?? 'Your card was declined.',
      // What Stripe tells of the card, which nothing keeps.
      payment_method: {
        id: 'pm_standin',
        card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030 },
      },
    }
    const view = this.paymentView(payment, false)
    return this.event(
      'payment_intent.payment_failed',
      failure.olderDeclineCode === undefined
        ? view
        : {
            ...view,
            last_payment_error: { ...payment.lastError, decline_code: failure.olderDeclineCode },
          },
      at,
    )
  }

  /** An event of the account, of any kind. */
  event(type: string, object: Record<string, unknown>, at = new Date()): StandInEvent {
    return {
      id: `evt_${this.next++}`,
      object: 'event',
      type,
      created: seconds(at),
      data: { object },
    }
  }

  private paymentFor(session: Session, at: Date) {
    if (session.payment) return this.payments.get(session.payment)!
    const payment: Payment = {
      id: `pi_standin_${this.next++}`,
      key: session.key,
      session: session.id,
      status: 'requires_payment_method',
      amount: Number(session.fields['line_items[0][price_data][unit_amount]']),
      currency: session.fields['line_items[0][price_data][currency]']!,
      attempt: session.fields['payment_intent_data[metadata][opos_attempt]']!,
      created: seconds(at),
      fee: 129,
    }
    this.payments.set(payment.id, payment)
    session.payment = payment.id
    return payment
  }

  private paymentView(payment: Payment, expanded: boolean) {
    const charge = payment.charged && {
      id: `ch_${payment.id}`,
      object: 'charge',
      created: payment.charged,
      balance_transaction: payment.noBalance
        ? null
        : expanded
          ? {
              id: `txn_${payment.id}`,
              object: 'balance_transaction',
              currency: payment.balanceCurrency ?? 'pln',
              fee: payment.fee,
            }
          : `txn_${payment.id}`,
    }
    return {
      id: payment.id,
      object: 'payment_intent',
      status: payment.status,
      amount: payment.amount,
      amount_capturable: payment.status === 'requires_capture' ? payment.amount : 0,
      amount_received: payment.status === 'succeeded' ? (payment.received ?? payment.amount) : 0,
      currency: payment.currency,
      capture_method: 'manual',
      created: payment.created,
      metadata: { opos_attempt: payment.attempt },
      latest_charge: charge ? (expanded ? charge : charge.id) : null,
      last_payment_error: payment.lastError ?? null,
    }
  }

  private sessionView(session: Session, expanded: boolean) {
    const payment = session.payment ? this.payments.get(session.payment) : undefined
    return {
      id: session.id,
      object: 'checkout.session',
      mode: session.fields.mode,
      status: session.status,
      payment_status:
        session.status === 'complete' && payment?.status === 'succeeded' ? 'paid' : 'unpaid',
      amount_total: Number(session.fields['line_items[0][price_data][unit_amount]']),
      currency: session.fields['line_items[0][price_data][currency]'],
      client_reference_id: session.fields.client_reference_id,
      metadata: { opos_attempt: session.fields['metadata[opos_attempt]'] },
      customer_email: session.fields.customer_email,
      url: session.status === 'open' ? `${this.url}/pay/${session.id}` : null,
      payment_intent: payment ? (expanded ? this.paymentView(payment, true) : payment.id) : null,
    }
  }

  private async answer(request: IncomingMessage): Promise<{ status: number; body: unknown }> {
    const method = request.method ?? 'GET'
    const [path = '', query = ''] = (request.url ?? '').split('?')
    const form = method === 'POST' ? await read(request) : query
    const fields = Object.fromEntries(new URLSearchParams(form))
    this.received.push({ method, path, fields, headers: request.headers })
    if (this.down) return error(503, 'Service unavailable')

    const [scheme, key = ''] = (request.headers.authorization ?? '').split(' ')
    if (scheme !== 'Bearer' || !this.keys.has(key)) return error(401, 'Invalid API Key provided')

    const idempotency = request.headers['idempotency-key']
    const remembered = typeof idempotency === 'string' && this.repeated.get(`${key} ${idempotency}`)
    if (method === 'POST' && remembered) return remembered
    const answer = this.route(method, path, fields, key)
    // Stripe keeps the answer of a key for 24 hours, an error of its own (500) included.
    if (method === 'POST' && typeof idempotency === 'string' && answer.status <= 500) {
      this.repeated.set(`${key} ${idempotency}`, answer)
    }
    return answer
  }

  private route(
    method: string,
    path: string,
    fields: Record<string, string>,
    key: string,
  ): { status: number; body: unknown } {
    if (method === 'GET' && path === '/v1/checkout/sessions') {
      return { status: 200, body: { object: 'list', data: [], has_more: false } }
    }
    if (method === 'POST' && path === '/v1/checkout/sessions') {
      // Removed from a session's creation in 2026-09-30.endive: allowed_payment_method_types
      // took its place.
      if (Object.keys(fields).some((name) => name.startsWith('payment_method_types'))) {
        return error(400, 'Received unknown parameter: payment_method_types')
      }
      const session: Session = { id: `cs_standin_${this.next++}`, key, fields, status: 'open' }
      this.sessions.set(session.id, session)
      return { status: 200, body: this.sessionView(session, false) }
    }
    const sessionPath = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(path)
    if (method === 'GET' && sessionPath) {
      const session = this.sessions.get(decodeURIComponent(sessionPath[1]!))
      if (!session || session.key !== key) return error(404, 'No such checkout.session')
      return { status: 200, body: this.sessionView(session, true) }
    }
    const paymentPath = /^\/v1\/payment_intents\/([^/]+)(\/capture|\/cancel)?$/.exec(path)
    const payment = paymentPath && this.payments.get(decodeURIComponent(paymentPath[1]!))
    if (paymentPath && (!payment || payment.key !== key)) {
      return error(404, 'No such payment_intent')
    }
    if (method === 'GET' && payment && !paymentPath[2]) {
      if (this.paymentReadAnswers) return error(this.paymentReadAnswers, 'An error occurred')
      return { status: 200, body: this.paymentView(payment, true) }
    }
    if (method === 'POST' && payment && paymentPath[2] === '/capture') {
      if (this.captureDown) return error(500, 'An unknown error occurred')
      if (payment.status !== 'requires_capture') {
        return error(400, `This PaymentIntent could not be captured: it is ${payment.status}`)
      }
      if (this.captureAnswersStatus) {
        return {
          status: 200,
          body: { ...this.paymentView(payment, false), status: this.captureAnswersStatus },
        }
      }
      payment.status = 'succeeded'
      return { status: 200, body: this.paymentView(payment, false) }
    }
    if (method === 'POST' && payment && paymentPath[2] === '/cancel') {
      if (this.cancelDown) return error(500, 'An unknown error occurred')
      if (payment.status !== 'requires_capture' && payment.status !== 'requires_payment_method') {
        return error(400, `This PaymentIntent could not be canceled: it is ${payment.status}`)
      }
      payment.status = 'canceled'
      return { status: 200, body: this.paymentView(payment, false) }
    }
    return error(404, `Unrecognized request URL (${method}: ${path})`)
  }
}
