import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  type AttemptOf,
  type CheckAnswer,
  type Credentials,
  type FailureReason,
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
} from './provider'

/**
 * The accounts the fake provider answers in a way of their own, by the `account` of the
 * credentials: one it refuses, one it accepts as not ready, and one it is out of reach for.
 */
export const FAKE_ACCOUNT = {
  refused: 'refused',
  notReady: 'not-ready',
  unavailable: 'unavailable',
  /** Starting an attempt finds the provider out of reach. */
  startUnavailable: 'start-unavailable',
  /** Starting an attempt is refused: the provider answers, and knows no such attempt. */
  startRefused: 'start-refused',
  /** Asking for the state of an attempt does not answer. */
  stateUnavailable: 'state-unavailable',
  /** Settling a payment does not answer. */
  settleUnavailable: 'settle-unavailable',
  /** A payment its order no longer needs cannot be refused: its money stays with the convention. */
  cannotRefuse: 'cannot-refuse',
} as const

/** The fake provider's own codes of a failure, by what the shop reads them as. */
const FAILURES: Readonly<Record<string, FailureReason>> = {
  'card-declined': 'declined',
  'no-funds': 'insufficient-funds',
  'wrong-code': 'wrong-code',
  'timed-out': 'timed-out',
  canceled: 'canceled',
}

/** What the fake provider sends the shop of an attempt, signed with the account's own secret. */
export interface FakeNotification {
  attemptId: string
  event: 'paid' | 'failed'
  /** Of a payment: what was paid, when, and the fake's number of the transaction. */
  amountMinor?: number
  paidAt?: string
  transaction?: string
  /** Of a failure: the fake's own code. */
  code?: string
  signature: string
}

const signed = (credentials: Credentials, fields: Omit<FakeNotification, 'signature'>) =>
  createHmac('sha256', `fake:${credentials.account ?? ''}`)
    .update(
      [
        fields.attemptId,
        fields.event,
        fields.amountMinor ?? '',
        fields.paidAt ?? '',
        fields.transaction ?? '',
        fields.code ?? '',
      ].join('|'),
    )
    .digest('hex')

/** A notification of the fake provider about an attempt, as an account of it signs it. */
export const fakeNotification = (
  credentials: Credentials,
  fields: Omit<FakeNotification, 'signature'>,
): FakeNotification => ({ ...fields, signature: signed(credentials, fields) })

/** What the fake provider knows of an attempt it started, as its store gives it back. */
interface FakeAttempt {
  request: StartRequest
  credentials: Credentials
  payment?: ReportedPayment
}

/** What a store keeps of an attempt: what it was started with, and the payment once made. */
interface KeptAttempt {
  request: StartRequest
  account: string
  payment: ReportedPayment | null
  /** Whether the attempt pays a test order. */
  test: boolean
}

/**
 * Where the fake provider keeps what it started, as a real provider keeps it on its own servers:
 * what every process of the API reads, and nothing else
 * (docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md). A value comes back
 * as JSON keeps it, its dates as text.
 */
export interface FakeAttemptStore {
  save(attempt: { request: StartRequest; account: string }): Promise<void>
  find(attemptId: string): Promise<KeptAttempt | undefined>
  setPayment(attemptId: string, payment: ReportedPayment): Promise<void>
  /** The payment is given back: it counts no longer, and the refusal is kept. */
  refuse(attemptId: string): Promise<void>
}

/** A store in the memory of the process: for a provider with no database beside it, as a test. */
function memoryStore(): FakeAttemptStore {
  const rows = new Map<string, string>()
  const kept = (id: string) => JSON.parse(rows.get(id)!) as KeptAttempt
  return {
    save: ({ request, account }) => {
      rows.set(request.id, JSON.stringify({ request, account, payment: null, test: false }))
      return Promise.resolve()
    },
    find: (id) => Promise.resolve(rows.has(id) ? kept(id) : undefined),
    setPayment: (id, payment) => {
      if (rows.has(id)) rows.set(id, JSON.stringify({ ...kept(id), payment }))
      return Promise.resolve()
    },
    refuse: (id) => {
      if (rows.has(id)) rows.set(id, JSON.stringify({ ...kept(id), payment: null }))
      return Promise.resolve()
    },
  }
}

/**
 * The fake payment provider, loaded on every environment for a test account, and off production
 * for the real one too (docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md).
 * It accepts any credentials but the accounts above, so that every answer of a real provider has
 * a test and a demo convention can connect an account. It takes no money: a payment is a press
 * of a button on its pay page. What it started and what was paid it keeps in `store` alone, read
 * anew for every answer, so that each process of the API answers alike. With
 * `testOrdersAlone`, as on production, it knows no attempt but one of a test order.
 */
export class FakeProvider implements PaymentProviderModule {
  readonly name = 'fake'
  readonly takesNoMoneyEver = true

  /** `apiUrl` is where its pay page is served: this API's own address. */
  constructor(
    private readonly apiUrl = 'http://localhost',
    private readonly store: FakeAttemptStore = memoryStore(),
    private readonly testOrdersAlone = false,
  ) {}

  /** The attempt as the store keeps it now, or undefined for one it does not know. */
  private async attempt(attemptId: string): Promise<FakeAttempt | undefined> {
    const kept = await this.store.find(attemptId)
    if (!kept || (this.testOrdersAlone && !kept.test)) return undefined
    return {
      request: { ...kept.request, payableUntil: new Date(kept.request.payableUntil) },
      credentials: { account: kept.account },
      ...(kept.payment && {
        payment: { ...kept.payment, paidAt: new Date(kept.payment.paidAt) },
      }),
    }
  }

  private async known(attemptId: string): Promise<FakeAttempt> {
    const attempt = await this.attempt(attemptId)
    if (!attempt) throw new Error(`The fake provider started no attempt ${attemptId}`)
    return attempt
  }

  connect(credentials: Credentials): Promise<CheckAnswer> {
    if (credentials.account === FAKE_ACCOUNT.refused) {
      return Promise.resolve({ outcome: 'refused', reason: 'the fake provider is asked to refuse' })
    }
    if (credentials.account === FAKE_ACCOUNT.unavailable) {
      return Promise.resolve({ outcome: 'unavailable', reason: 'the fake provider is asked to be' })
    }
    return Promise.resolve({ outcome: 'accepted' })
  }

  missing(credentials: Credentials): string[] {
    return credentials.account === FAKE_ACCOUNT.notReady ? ['fake.not-ready'] : []
  }

  /** It takes no money, whatever the account. */
  takesMoney(): boolean {
    return false
  }

  /** It takes no money, so there is nothing for a provider to activate. */
  needsActivationConfirmation(): boolean {
    return false
  }

  /** Its `account` is the account: whatever else the credentials carry may change. */
  sameAccount(one: Credentials, other: Credentials): boolean {
    return one.account !== undefined && one.account === other.account
  }

  /**
   * A consent of its own that "Select all required" may not tick, and an email no longer than a
   * real provider takes: what the shop's pages do with either has a test and a demo.
   */
  requirements(): ProviderRequirements {
    return {
      consent: {
        text: {
          en: 'I accept the terms of the fake payment provider, which takes no money.',
          pl: 'Akceptuję regulamin testowego dostawcy płatności, który nie pobiera pieniędzy.',
        },
        links: [
          {
            label: { en: 'Terms of the fake payment provider', pl: 'Regulamin testowego dostawcy' },
            url: 'https://example.com/fake-provider/terms',
          },
        ],
        selectAllAllowed: false,
      },
      maxEmailLength: 50,
      minTotalMinor: null,
    }
  }

  methods(): string[] {
    return ['blik', 'transfer', 'card']
  }

  async start(credentials: Credentials, request: StartRequest): Promise<StartAnswer> {
    if (credentials.account === FAKE_ACCOUNT.startUnavailable) {
      return { outcome: 'unavailable', reason: 'the fake provider is asked to be' }
    }
    if (credentials.account === FAKE_ACCOUNT.startRefused) {
      return { outcome: 'refused', reason: 'the fake provider is asked to refuse' }
    }
    await this.store.save({ request, account: credentials.account ?? '' })
    return { outcome: 'started', redirectUrl: `${this.apiUrl}/payments/fake/pay/${request.id}` }
  }

  /** What the pay page shows of an attempt this provider started, or undefined. */
  async started(attemptId: string): Promise<StartRequest | undefined> {
    return (await this.attempt(attemptId))?.request
  }

  /**
   * The buyer pays at the fake provider: the payment is remembered, and the notification the
   * provider sends of it is answered. `amountMinor` is for a provider that reports another
   * amount than the one it was asked for.
   */
  async pay(
    attemptId: string,
    { amountMinor, at = new Date() }: { amountMinor?: number; at?: Date } = {},
  ): Promise<FakeNotification> {
    const attempt = await this.known(attemptId)
    const payment = {
      paidAmountMinor: amountMinor ?? attempt.request.amountMinor,
      paidAt: at,
      providerReference: attempt.payment?.providerReference ?? `FAKE-${randomUUID()}`,
    }
    // Kept before the shop is told of it, so that any process answers it paid.
    await this.store.setPayment(attemptId, payment)
    return fakeNotification(attempt.credentials, {
      attemptId,
      event: 'paid',
      amountMinor: payment.paidAmountMinor,
      paidAt: at.toISOString(),
      transaction: payment.providerReference,
    })
  }

  /** The payment fails at the fake provider, with one of its own codes: the notification of it. */
  async fail(attemptId: string, code: string): Promise<FakeNotification> {
    const attempt = await this.known(attemptId)
    return fakeNotification(attempt.credentials, { attemptId, event: 'failed', code })
  }

  read(
    credentials: Credentials,
    attempt: AttemptOf,
    body: unknown,
    additional: boolean,
  ): Notification | undefined {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
    const { signature, ...fields } = body as Partial<FakeNotification>
    if (typeof signature !== 'string' || typeof fields.attemptId !== 'string') return undefined
    if (fields.event !== 'paid' && fields.event !== 'failed') return undefined
    const expected = Buffer.from(signed(credentials, fields as Omit<FakeNotification, 'signature'>))
    const given = Buffer.from(signature)
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined
    if (fields.attemptId !== attempt.id) return undefined
    // A payment comes on the notifications' own address, a failure on the additional one.
    if ((fields.event === 'failed') !== additional) return undefined
    if (fields.event === 'failed') {
      const code = fields.code ?? null
      return {
        kind: 'failure',
        reason: (code !== null && Object.hasOwn(FAILURES, code) && FAILURES[code]) || 'failed',
        code,
        message: `The fake provider reports ${code ?? 'a failure'}`,
      }
    }
    const paidAt = new Date(fields.paidAt ?? '')
    if (!Number.isInteger(fields.amountMinor) || Number.isNaN(paidAt.getTime())) return undefined
    return {
      kind: 'payment',
      payment: {
        paidAmountMinor: fields.amountMinor!,
        paidAt,
        providerReference: fields.transaction ?? null,
      },
    }
  }

  settle(
    credentials: Credentials,
    _attempt: AttemptOf,
    _payment: ReportedPayment,
  ): Promise<SettleAnswer> {
    if (credentials.account === FAKE_ACCOUNT.settleUnavailable) {
      return Promise.resolve({ outcome: 'unavailable', reason: 'the fake provider is asked to be' })
    }
    return Promise.resolve({ outcome: 'settled' })
  }

  async refuse(
    credentials: Credentials,
    attempt: AttemptOf,
    _payment: ReportedPayment,
  ): Promise<RefuseAnswer> {
    if (credentials.account === FAKE_ACCOUNT.cannotRefuse) {
      return Promise.resolve({ refused: false })
    }
    // Refused, the payment is the buyer's again: the provider no longer counts it as made.
    if (await this.attempt(attempt.id)) await this.store.refuse(attempt.id)
    return { refused: true }
  }

  async state(credentials: Credentials, attempt: AttemptOf): Promise<StateAnswer> {
    if (credentials.account === FAKE_ACCOUNT.stateUnavailable) {
      return { state: 'unavailable', reason: 'the fake provider is asked to be' }
    }
    const payment = (await this.attempt(attempt.id))?.payment
    return payment ? { state: 'paid', payment } : { state: 'not-paid' }
  }

  moneyWith(where: MoneyWith): Sentence {
    return where === 'convention'
      ? {
          en: 'The fake payment provider handed the payment over to the convention. It took no real money.',
          pl: 'Testowy dostawca płatności przekazał płatność konwentowi. Nie pobrał prawdziwych pieniędzy.',
        }
      : {
          en: 'The fake payment provider did not take the payment. It took no real money.',
          pl: 'Testowy dostawca płatności nie przyjął płatności. Nie pobrał prawdziwych pieniędzy.',
        }
  }

  information(
    _credentials: Credentials,
    _attempt: AttemptOf,
    payment: ReportedPayment,
  ): Promise<Record<string, string>> {
    const information: Record<string, string> = {}
    if (payment.providerReference !== null) information.transaction = payment.providerReference
    return Promise.resolve(information)
  }
}
