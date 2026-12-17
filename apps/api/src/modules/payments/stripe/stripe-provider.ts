import {
  type AttemptOf,
  type CheckAnswer,
  type Credentials,
  type Delivery,
  type Failure,
  type FailureAnswer,
  type MoneyWith,
  type Notification,
  type PaymentProviderModule,
  type ProviderRequirements,
  type RefuseAnswer,
  type ReportedPayment,
  type Sentence,
  type SettleAnswer,
  type StartAnswer,
  type StartRequest,
  type StateAnswer,
} from '../provider'
import { accountOf, reasonOf, sameAccount, type StripeAccount, takesMoney } from './account'
import { StripeClient } from './client'
import { signedEvent } from './signature'

/** The conditions of readiness a Stripe account may still miss. */
export const MISSING = {
  /** The credentials stored do not name an account. */
  credentials: 'stripe.credentials-invalid',
} as const

/** The key of the metadata that names the attempt, on a session and on its payment. */
export const ATTEMPT_KEY = 'opos_attempt'

/** The languages Stripe's page is shown in, of those the shop speaks. */
const LANGUAGES = new Set(['pl', 'en'])

/**
 * How long a session stays open: Stripe's shortest, 30 minutes, and a minute for the clocks
 * (docs/specs/0032-stripe.md, T3).
 */
export const SESSION_SECONDS = 31 * 60

/** The longest email the shop itself takes, which Stripe's own limit is well above. */
const MAX_EMAIL_LENGTH = 254

/** The lowest charge Stripe takes in PLN: 2.00 zł. */
const MIN_TOTAL_MINOR = 200

/** The error code of a payment the buyer or the bank did not approve in time. */
const TIMEOUT = 'payment_method_provider_timeout'

type Fields = Record<string, unknown>

const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isWhole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value)
const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined)

/**
 * Why a call did not answer well, for the log: the call and the status alone, as nothing else of
 * a request or an answer is logged.
 */
const answered = (call: string, status: number) => `Stripe answered ${status} to ${call}`

/**
 * A payment Stripe is still taking may yet succeed: it is neither paid nor unpaid, and is asked
 * about again.
 */
const STILL_PROCESSING: StateAnswer = {
  state: 'unavailable',
  reason: 'the payment is processing at Stripe',
}

/** A payment Stripe took, with what it took when its answer says. */
const settled = (payment: Fields): SettleAnswer =>
  isWhole(payment.amount_received)
    ? { outcome: 'settled', paidAmountMinor: payment.amount_received }
    : { outcome: 'settled' }

/** The identifier an object answers, or the object an expanded field holds, by its own `id`. */
const idOf = (value: unknown) => (isRecord(value) ? text(value.id) : text(value))

/**
 * A payment's error as the shop keeps it: the decline code tells more than the error code, but for
 * a timeout, which comes with the generic decline code.
 */
function failureOf(error: Fields): Failure {
  const code =
    (error.code === TIMEOUT ? TIMEOUT : text(error.decline_code)) ?? text(error.code) ?? null
  return { reason: reasonOf(code ?? ''), code, message: text(error.message) ?? null }
}

/**
 * A payment that moved on since a failure: Stripe took it, holds it or is taking it, or its buyer
 * is trying again. It has no failure to record.
 */
const MOVED_ON = new Set([
  'succeeded',
  'requires_capture',
  'processing',
  'requires_action',
  'requires_confirmation',
])

/** The attempt an object of Stripe names: a session by its reference, either by its metadata. */
function attemptNamedBy(object: Fields): string | undefined {
  const named = isRecord(object.metadata) ? text(object.metadata[ATTEMPT_KEY]) : undefined
  return object.object === 'checkout.session' ? (text(object.client_reference_id) ?? named) : named
}

/** A payment of Stripe as the port reports it, while it is held or once it was taken. */
function reportedOf(payment: Fields, fallback: Date): ReportedPayment | undefined {
  const amount =
    payment.status === 'requires_capture'
      ? payment.amount_capturable
      : payment.status === 'succeeded'
        ? payment.amount_received
        : undefined
  const id = text(payment.id)
  if (!isWhole(amount) || !id) return undefined
  const charge = isRecord(payment.latest_charge) ? payment.latest_charge : undefined
  const created = isWhole(charge?.created) ? charge.created : payment.created
  return {
    paidAmountMinor: amount,
    // Made at Stripe's own time of its charge (docs/specs/0032-stripe.md, N6).
    paidAt: isWhole(created) ? new Date(created * 1000) : fallback,
    providerReference: id,
  }
}

/**
 * Stripe behind the port of a payment provider (docs/specs/0032-stripe.md): a convention connects
 * its own account with a restricted key, and its buyers pay by card or BLIK on Stripe's page. A
 * card payment is held until the order takes it; a BLIK payment is taken at once. The module holds
 * nothing: an attempt keeps Stripe's identifier of its session, and of its payment once confirmed.
 * Every notification of the account comes to one address and names its attempt in its body.
 * Nothing of a request or an answer is logged: they carry the key, the buyer's email and what
 * Stripe tells of the card.
 */
export class StripeProvider implements PaymentProviderModule {
  readonly name = 'stripe'
  readonly takesNoMoneyEver = false

  constructor(
    private readonly options: {
      client?: StripeClient
      now?: () => Date
    } = {},
    private readonly client = options.client ?? new StripeClient(),
    private readonly now = options.now ?? (() => new Date()),
  ) {}

  /** The account of the credentials; they were checked when they were stored. */
  private account(credentials: Credentials): StripeAccount {
    const account = accountOf(credentials)
    if (!account) throw new Error('The credentials do not name a Stripe account')
    return account
  }

  async connect(credentials: Credentials): Promise<CheckAnswer> {
    const account = accountOf(credentials)
    // A full-access key, or no key at all: it is never sent anywhere.
    if (!account) {
      return {
        outcome: 'refused',
        reason: 'the credentials are not a restricted key of a Stripe account and a signing secret',
      }
    }
    const answer = await this.client.call(account.apiKey, 'GET', '/v1/checkout/sessions', {
      limit: 1,
    })
    if (answer.status === 200 && isRecord(answer.body) && answer.body.object === 'list') {
      return { outcome: 'accepted' }
    }
    if (answer.status === 401 || answer.status === 403) {
      return { outcome: 'refused', reason: answered('checkout/sessions', answer.status) }
    }
    return { outcome: 'unavailable', reason: answered('checkout/sessions', answer.status) }
  }

  missing(credentials: Credentials): string[] {
    return accountOf(credentials) ? [] : [MISSING.credentials]
  }

  sameAccount(one: Credentials, other: Credentials): boolean {
    return sameAccount(one, other)
  }

  takesMoney(credentials: Credentials): boolean {
    return takesMoney(credentials)
  }

  /**
   * Stripe takes real money only from an account it activated, which reading with the key does
   * not tell, so the org says it did (docs/specs/0032-stripe.md, A7). A sandbox takes none.
   */
  needsActivationConfirmation(credentials: Credentials): boolean {
    return takesMoney(credentials)
  }

  /**
   * No consent of Stripe's is asked in the shop. Stripe charges no less than 2.00 PLN
   * (docs/specs/0032-stripe.md, G5).
   */
  requirements(): ProviderRequirements {
    return { consent: null, maxEmailLength: MAX_EMAIL_LENGTH, minTotalMinor: MIN_TOTAL_MINOR }
  }

  methods(): string[] {
    return ['blik', 'card']
  }

  async start(credentials: Credentials, request: StartRequest): Promise<StartAnswer> {
    const account = this.account(credentials)
    const answer = await this.client.call(
      account.apiKey,
      'POST',
      '/v1/checkout/sessions',
      {
        mode: 'payment',
        client_reference_id: request.id,
        metadata: { [ATTEMPT_KEY]: request.id },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: request.currency.toLowerCase(),
              unit_amount: request.amountMinor,
              // The convention and the order's number: nothing of the buyer.
              product_data: { name: request.description },
            },
          },
        ],
        // A card payment is held until the order takes it; BLIK cannot be, and is taken at once.
        // Of the two, Stripe offers those the account has turned on in its dashboard.
        allowed_payment_method_types: ['card', 'blik'],
        payment_method_options: { card: { capture_method: 'manual' } },
        payment_intent_data: {
          description: request.description,
          metadata: { [ATTEMPT_KEY]: request.id },
        },
        customer_email: request.email || undefined,
        locale: LANGUAGES.has(request.locale) ? request.locale : 'en',
        success_url: request.returnUrl,
        cancel_url: request.returnUrl,
        expires_at: Math.floor(this.now().getTime() / 1000) + SESSION_SECONDS,
      },
      // A repeat of the same attempt opens the same session for 24 hours.
      `opos-attempt-${request.id}`,
    )
    // An answer that the request is at fault: no session was created. Any other answer does not
    // say whether one was.
    if ([400, 401, 402, 403, 404].includes(answer.status)) {
      return { outcome: 'refused', reason: answered('checkout/sessions', answer.status) }
    }
    const session = isRecord(answer.body) ? answer.body : {}
    const id = text(session.id)
    const url = text(session.url)
    if (answer.status !== 200 || !id || !url) {
      return { outcome: 'unavailable', reason: answered('checkout/sessions', answer.status) }
    }
    return { outcome: 'started', redirectUrl: url, providerReference: id }
  }

  /** The attempt a notification names, by the object its event is about. */
  addressed(body: unknown): string | undefined {
    if (!isRecord(body) || !isRecord(body.data) || !isRecord(body.data.object)) return undefined
    return attemptNamedBy(body.data.object)
  }

  /**
   * Reads a notification to the account's address, once its signature holds over the bytes as
   * they came: a completed session is a payment, a failed payment a failure, and any other event
   * of the attempt nothing. Only an event about this attempt counts.
   */
  read(
    credentials: Credentials,
    attempt: AttemptOf,
    _body: unknown,
    additional: boolean,
    delivery?: Delivery,
  ): Notification | undefined {
    const account = accountOf(credentials)
    if (!account || additional || !delivery) return undefined
    const event = signedEvent(
      delivery.raw,
      delivery.headers['stripe-signature'],
      account.webhookSecret,
      this.now(),
    )
    if (!isRecord(event) || !isRecord(event.data) || !isRecord(event.data.object)) return undefined
    const object = event.data.object
    if (attemptNamedBy(object) !== attempt.id) return undefined

    if (event.type === 'checkout.session.completed') {
      return this.completed(attempt, object, event.created)
    }
    if (event.type === 'payment_intent.payment_failed') {
      // What the event tells, at its endpoint's version; the payment it names is asked at the
      // pinned one (failure, below).
      const told = failureOf(isRecord(object.last_payment_error) ? object.last_payment_error : {})
      const payment = text(object.id)
      return payment?.startsWith('pi_')
        ? { kind: 'failure', ...told, providerReference: payment }
        : { kind: 'failure', ...told }
    }
    return { kind: 'nothing' }
  }

  /**
   * The failure a payment holds, read at the pinned version: an endpoint words its events at its
   * own, which may tell less, as one before 2026-09-30.endive words every refused BLIK code
   * `generic_decline` (docs/adr/0186-read-a-stripe-failures-reason-from-the-payment.md). Stripe
   * clears the error once the payment changes, as when the buyer tries again: a payment that moved
   * on since has no failure, and one with no error, another attempt's or one Stripe does not know
   * adds nothing to the event.
   */
  async failure(
    credentials: Credentials,
    attempt: AttemptOf,
    providerReference: string,
  ): Promise<FailureAnswer> {
    if (!providerReference.startsWith('pi_')) return { outcome: 'as-told' }
    const { answer, payment } = await this.payment(this.account(credentials), providerReference)
    if (answer.status === 404) return { outcome: 'as-told' }
    if (!payment)
      return { outcome: 'unavailable', reason: answered('payment_intents', answer.status) }
    if (attemptNamedBy(payment) !== attempt.id) return { outcome: 'as-told' }
    if (MOVED_ON.has(String(payment.status))) return { outcome: 'moved-on' }
    return isRecord(payment.last_payment_error)
      ? { outcome: 'failed', failure: failureOf(payment.last_payment_error) }
      : { outcome: 'as-told' }
  }

  /**
   * A completed session of the attempt: the payment its session made, held or taken. Of another
   * amount or currency than the attempt's it is not this attempt's session.
   */
  private completed(
    attempt: AttemptOf,
    session: Fields,
    created: unknown,
  ): Notification | undefined {
    const payment = idOf(session.payment_intent)
    // Only the session the attempt opened, or once confirmed its payment: in an account two
    // conventions share, either can open a session naming the other's attempt.
    const own = attempt.providerReference
    if (!own || (own !== session.id && own !== payment)) return undefined
    if (
      session.status !== 'complete' ||
      session.mode !== 'payment' ||
      !payment ||
      session.currency !== attempt.currency.toLowerCase() ||
      session.amount_total !== attempt.amountMinor ||
      !isWhole(session.amount_total)
    ) {
      return undefined
    }
    return {
      kind: 'payment',
      payment: {
        paidAmountMinor: session.amount_total,
        paidAt: isWhole(created) ? new Date(created * 1000) : this.now(),
        providerReference: payment,
      },
    }
  }

  /** The payment of a confirmation, read at Stripe; undefined when Stripe did not answer it. */
  private async payment(account: StripeAccount, id: string, expand: string[] = []) {
    const answer = await this.client.call(
      account.apiKey,
      'GET',
      `/v1/payment_intents/${encodeURIComponent(id)}`,
      expand.length > 0 ? { expand } : {},
    )
    return {
      answer,
      payment: answer.status === 200 && isRecord(answer.body) ? answer.body : undefined,
    }
  }

  /**
   * Finishes the payment with Stripe: a held card payment is captured, a payment taken already is
   * settled as it is (N2, N3), each with what Stripe took of it, which a capture for less in
   * Stripe's dashboard makes less than the session's total. Anything else is not settled, for
   * Stripe to repeat its notification.
   */
  async settle(
    credentials: Credentials,
    attempt: AttemptOf,
    reported: ReportedPayment,
  ): Promise<SettleAnswer> {
    const account = this.account(credentials)
    const id = reported.providerReference
    if (!id?.startsWith('pi_')) {
      return { outcome: 'unavailable', reason: 'the payment names no payment of Stripe' }
    }
    const { answer, payment } = await this.payment(account, id)
    if (!payment)
      return { outcome: 'unavailable', reason: answered('payment_intents', answer.status) }
    if (attemptNamedBy(payment) !== attempt.id) {
      return { outcome: 'unavailable', reason: 'the payment at Stripe is of another attempt' }
    }
    if (payment.status === 'succeeded') return settled(payment)
    if (payment.status !== 'requires_capture') {
      return {
        outcome: 'unavailable',
        reason: `the payment is ${String(payment.status)} at Stripe`,
      }
    }
    const captured = await this.client.call(
      account.apiKey,
      'POST',
      `/v1/payment_intents/${encodeURIComponent(id)}/capture`,
      {},
      // No idempotency key: Stripe would answer every repeat with an error of its own for 24
      // hours, and the payment just read says whether it is still held.
    )
    if (
      captured.status === 200 &&
      isRecord(captured.body) &&
      captured.body.status === 'succeeded'
    ) {
      return settled(captured.body)
    }
    return { outcome: 'unavailable', reason: answered('payment_intents/capture', captured.status) }
  }

  /**
   * Refuses a payment its order no longer needs where Stripe can: a held card payment is canceled,
   * which costs nothing and leaves the money with the buyer. A payment taken already, BLIK's,
   * cannot be refused, and OPOS asks for no refund (N4, N9). A payment Stripe does not say is
   * one or the other is unavailable, for Stripe to repeat its notification: a hold no cancel
   * reached is still the buyer's money.
   */
  async refuse(
    credentials: Credentials,
    attempt: AttemptOf,
    reported: ReportedPayment,
  ): Promise<RefuseAnswer> {
    const account = this.account(credentials)
    const id = reported.providerReference
    if (!id?.startsWith('pi_')) {
      return { refused: false, unavailable: 'the payment names no payment of Stripe' }
    }
    const { answer, payment } = await this.payment(account, id)
    if (!payment) {
      return { refused: false, unavailable: answered('payment_intents', answer.status) }
    }
    if (attemptNamedBy(payment) !== attempt.id) {
      return { refused: false, unavailable: 'the payment at Stripe is of another attempt' }
    }
    if (payment.status === 'canceled') return { refused: true }
    // Taken already, at what Stripe took of it.
    if (payment.status === 'succeeded') {
      return isWhole(payment.amount_received)
        ? { refused: false, paidAmountMinor: payment.amount_received }
        : { refused: false }
    }
    if (payment.status !== 'requires_capture') {
      return { refused: false, unavailable: `the payment is ${String(payment.status)} at Stripe` }
    }
    const canceled = await this.client.call(
      account.apiKey,
      'POST',
      `/v1/payment_intents/${encodeURIComponent(id)}/cancel`,
      {},
      // No idempotency key, as for a capture.
    )
    if (canceled.status === 200 && isRecord(canceled.body) && canceled.body.status === 'canceled') {
      return { refused: true }
    }
    return { refused: false, unavailable: answered('payment_intents/cancel', canceled.status) }
  }

  /**
   * The state of the attempt at Stripe, read from its session and the session's payment (N6). An
   * attempt with no session was never paid: its buyer never had the address of its page (T7).
   */
  async state(credentials: Credentials, attempt: AttemptOf): Promise<StateAnswer> {
    const account = this.account(credentials)
    const reference = attempt.providerReference
    if (!reference) return { state: 'not-paid' }
    if (reference.startsWith('pi_')) {
      const { answer, payment } = await this.payment(account, reference, ['latest_charge'])
      if (answer.status === 404) return { state: 'not-paid' }
      if (!payment) {
        return { state: 'unavailable', reason: answered('payment_intents', answer.status) }
      }
      if (payment.status === 'processing') return STILL_PROCESSING
      const reported = reportedOf(payment, this.now())
      return reported ? { state: 'paid', payment: reported } : { state: 'not-paid' }
    }
    const answer = await this.client.call(
      account.apiKey,
      'GET',
      `/v1/checkout/sessions/${encodeURIComponent(reference)}`,
      { expand: ['payment_intent.latest_charge'] },
    )
    // A session Stripe does not know was never paid into this account.
    if (answer.status === 404) return { state: 'not-paid' }
    if (answer.status !== 200 || !isRecord(answer.body)) {
      return { state: 'unavailable', reason: answered('checkout/sessions', answer.status) }
    }
    const session = answer.body
    if (session.status !== 'complete' || !isRecord(session.payment_intent)) {
      return { state: 'not-paid' }
    }
    if (session.payment_intent.status === 'processing') return STILL_PROCESSING
    const reported = reportedOf(session.payment_intent, this.now())
    return reported ? { state: 'paid', payment: reported } : { state: 'not-paid' }
  }

  moneyWith(where: MoneyWith): Sentence {
    return where === 'convention'
      ? {
          en: 'The payment was taken through Stripe, and the money is with the convention.',
          pl: 'Płatność została przyjęta przez Stripe, a pieniądze są u konwentu.',
        }
      : {
          en: 'The payment was not taken: the card payment was canceled, and your bank releases the money held on your card.',
          pl: 'Płatność nie została przyjęta: płatność kartą została anulowana, a twój bank zwolni środki zablokowane na karcie.',
        }
  }

  /**
   * What an attempt keeps for the orgs: Stripe's identifier of the payment, by which it is found
   * in Stripe's dashboard, and Stripe's fee once its charge's balance transaction gives it in the
   * shop's currency (N8).
   */
  async information(
    credentials: Credentials,
    attempt: AttemptOf,
    reported: ReportedPayment,
  ): Promise<Record<string, string>> {
    const information: Record<string, string> = {}
    const id = reported.providerReference
    if (id === null) return information
    information.transaction = id
    const account = this.account(credentials)
    const { payment } = await this.payment(account, id, [
      'latest_charge.balance_transaction',
    ]).catch(() => ({ payment: undefined }))
    const charge = isRecord(payment?.latest_charge) ? payment.latest_charge : undefined
    const balance = isRecord(charge?.balance_transaction) ? charge.balance_transaction : undefined
    if (
      balance &&
      balance.currency === attempt.currency.toLowerCase() &&
      isWhole(balance.fee) &&
      balance.fee > 0
    ) {
      information.commissionMinor = String(balance.fee)
    }
    return information
  }
}
