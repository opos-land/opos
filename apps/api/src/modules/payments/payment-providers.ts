import { Inject, Injectable } from '@nestjs/common'
import { type PaymentProvider } from '@opos/contract'
import { type ProviderAccountMode } from '@opos/db'
import { open, providerAccountOf, seal, sealingKey } from '@opos/db/sealed'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ENV, type Env } from '../../config/env'
import { type FakeAttemptStore, FakeProvider } from './fake-provider'
import { PRZELEWY24_ADDRESSES, Przelewy24Client } from './przelewy24/client'
import { Przelewy24Provider } from './przelewy24/przelewy24-provider'
import { STRIPE_ADDRESS, StripeClient } from './stripe/client'
import { StripeProvider } from './stripe/stripe-provider'
import {
  type AttemptOf,
  type CheckAnswer,
  type ConnectAnswer,
  type Credentials,
  type Delivery,
  type FailureAnswer,
  type MoneyWith,
  type Notification,
  type PaymentProviderModule,
  type RefuseAnswer,
  type ReportedPayment,
  type Sentence,
  type SettleAnswer,
  type StartAnswer,
  type StartRequest,
  type StateAnswer,
} from './provider'

export const PROVIDER_MODULES = Symbol('PROVIDER_MODULES')

/**
 * The provider modules this environment loads, by name: the fake provider, Przelewy24 and Stripe,
 * on every environment. Which mode an account of theirs connects as, PaymentProviders.connect says
 * by whether it takes money (docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md).
 * The fake provider keeps what it started in `store`, where every process reads it.
 */
export function providerModules(
  env: Pick<Env, 'OPOS_ENV' | 'API_URL'> &
    Partial<Pick<Env, 'PRZELEWY24_URL' | 'PRZELEWY24_SANDBOX_URL' | 'STRIPE_URL'>>,
  store?: FakeAttemptStore,
): ReadonlyMap<PaymentProvider, PaymentProviderModule> {
  const przelewy24 = new Przelewy24Provider({
    client: new Przelewy24Client({
      production: env.PRZELEWY24_URL ?? PRZELEWY24_ADDRESSES.production,
      sandbox: env.PRZELEWY24_SANDBOX_URL ?? PRZELEWY24_ADDRESSES.sandbox,
    }),
  })
  const modules: PaymentProviderModule[] = [
    // On production it serves a test account alone: an attempt of any other order is none.
    new FakeProvider(env.API_URL.replace(/\/$/, ''), store, env.OPOS_ENV === 'production'),
    przelewy24,
    new StripeProvider({ client: new StripeClient(env.STRIPE_URL ?? STRIPE_ADDRESS) }),
  ]
  return new Map(modules.map((module) => [module.name, module]))
}

/**
 * Why a call could not be made, as fetch says it in the code of its error's cause: a refused
 * connection, an address that does not resolve, a connection that timed out. One of the codes
 * Node and fetch give alone (`ECONNREFUSED`, `ERR_…`, `UND_ERR_…`), never the cause's message,
 * which names the address.
 */
function causeCode(error: unknown): string | undefined {
  const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code
  return typeof code === 'string' && /^(E[A-Z0-9]+|ERR_[A-Z0-9_]+|UND_ERR_[A-Z0-9_]+)$/.test(code)
    ? code
    : undefined
}

/** The payment providers of this environment, as the shop asks them. */
@Injectable()
export class PaymentProviders {
  /** Whether real money is taken here: the real account then takes only an account that does. */
  private readonly production: boolean

  constructor(
    @Inject(PROVIDER_MODULES)
    private readonly modules: ReadonlyMap<PaymentProvider, PaymentProviderModule>,
    @Inject(ENV) env: Pick<Env, 'OPOS_ENV'>,
  ) {
    this.production = env.OPOS_ENV === 'production'
  }

  /**
   * The providers an account of the mode can connect to here: those this environment has a
   * module of, but for the real account on production one that never takes money
   * (docs/specs/0023-test-a-shop-with-a-test-account.md, T3).
   */
  names(mode: ProviderAccountMode): PaymentProvider[] {
    return [...this.modules.values()]
      .filter((module) => mode === 'test' || !this.production || !module.takesNoMoneyEver)
      .map((module) => module.name)
  }

  /**
   * Whether an account of the mode sells through the provider here: a module of it is loaded,
   * and on production the real account's takes money
   * (docs/specs/0023-test-a-shop-with-a-test-account.md, T3).
   */
  loaded(provider: PaymentProvider, mode: ProviderAccountMode = 'live') {
    const module = this.modules.get(provider)
    return module !== undefined && (mode === 'test' || !this.production || !module.takesNoMoneyEver)
  }

  /** A provider is asked outside every transaction: outbound I/O never runs in one. */
  private outside() {
    const store = TenantContextService.peek()
    if (store?.tx || store?.accountTx) {
      throw new Error('A payment provider is called outside every transaction')
    }
  }

  /**
   * Asks the provider's module, outside every transaction. A provider with no module here, and a
   * module that fails outright, are a provider out of reach, which `unavailable` answers. A
   * module's error may quote the request it sent, so only its name and the code of its cause go
   * on: no log line holds the credentials.
   */
  private async ask<T>(
    provider: PaymentProvider,
    call: (module: PaymentProviderModule) => Promise<T>,
    unavailable: (reason: string) => T,
  ): Promise<T> {
    this.outside()
    const module = this.modules.get(provider)
    if (!module) return unavailable('no module of the provider is loaded in this environment')
    try {
      return await call(module)
    } catch (error) {
      const name = error instanceof Error ? error.name : 'a value that is no error'
      const code = causeCode(error)
      return unavailable(`the provider's module threw ${name}${code ? ` (${code})` : ''}`)
    }
  }

  /**
   * Checks the credentials with their provider and says whether the account is ready to sell: a
   * call out, refused inside a transaction. The test account takes only an account that takes no
   * money, and on production the real one only an account that does; either is refused before
   * the provider is asked (docs/specs/0023-test-a-shop-with-a-test-account.md, T3).
   */
  async connect(
    provider: PaymentProvider,
    credentials: Credentials,
    mode: ProviderAccountMode = 'live',
  ): Promise<ConnectAnswer> {
    this.outside()
    const module = this.modules.get(provider)
    if (!module) return { outcome: 'unknown-provider' }
    const takesMoney = module.takesMoney(credentials)
    if (mode === 'test' && takesMoney) {
      return { outcome: 'refused', reason: 'a test account takes no money' }
    }
    if (mode === 'live' && this.production && !takesMoney) {
      return { outcome: 'refused', reason: 'the real account takes money here' }
    }
    const answer = await this.ask<CheckAnswer>(
      provider,
      (asked) => asked.connect(credentials),
      (reason) => ({ outcome: 'unavailable', reason }),
    )
    if (answer.outcome !== 'accepted') return answer
    const missing = module.missing(credentials)
    return missing.length === 0 ? { outcome: 'ready' } : { outcome: 'not-ready', missing }
  }

  /** Starts a payment attempt at the provider and answers where to send the buyer. */
  start(
    provider: PaymentProvider,
    credentials: Credentials,
    request: StartRequest,
  ): Promise<StartAnswer> {
    return this.ask<StartAnswer>(
      provider,
      (module) => module.start(credentials, request),
      (reason) => ({ outcome: 'unavailable', reason }),
    )
  }

  /**
   * Reads a notification about the attempt, with no call; undefined when its signature does not
   * hold, or no module of the provider is loaded here.
   */
  read(
    provider: PaymentProvider,
    credentials: Credentials,
    attempt: AttemptOf,
    body: unknown,
    additional: boolean,
    delivery?: Delivery,
  ): Notification | undefined {
    return this.modules.get(provider)?.read(credentials, attempt, body, additional, delivery)
  }

  /**
   * Whether the provider sends every notification of an account to one address, which names its
   * attempt in the body; false for a provider with no module here.
   */
  notifiesPerAccount(provider: string): boolean {
    return typeof this.modules.get(provider as PaymentProvider)?.addressed === 'function'
  }

  /**
   * The attempt a notification to the provider's one address names, before anything is judged;
   * undefined for one of no attempt, and for a provider that has no such address.
   */
  addressed(provider: string, body: unknown): string | undefined {
    return this.modules.get(provider as PaymentProvider)?.addressed?.(body)
  }

  /**
   * The failure the provider's payment holds, for a notification of a failure that names it. A
   * provider whose module reads none adds nothing to what its notification told.
   */
  failure(
    provider: PaymentProvider,
    credentials: Credentials,
    attempt: AttemptOf,
    providerReference: string,
  ): Promise<FailureAnswer> {
    return this.ask<FailureAnswer>(
      provider,
      (module) =>
        module.failure?.(credentials, attempt, providerReference) ??
        Promise.resolve({ outcome: 'as-told' }),
      (reason) => ({ outcome: 'unavailable', reason }),
    )
  }

  /** Finishes the provider's process for a payment the order takes. */
  settle(
    provider: PaymentProvider,
    credentials: Credentials,
    attempt: AttemptOf,
    payment: ReportedPayment,
  ): Promise<SettleAnswer> {
    return this.ask<SettleAnswer>(
      provider,
      (module) => module.settle(credentials, attempt, payment),
      (reason) => ({ outcome: 'unavailable', reason }),
    )
  }

  /**
   * Refuses a payment its order no longer needs. A provider that did not answer may or may not
   * have refused it: it is asked again when the notification repeats.
   */
  refuse(
    provider: PaymentProvider,
    credentials: Credentials,
    attempt: AttemptOf,
    payment: ReportedPayment,
  ): Promise<RefuseAnswer> {
    return this.ask<RefuseAnswer>(
      provider,
      (module) => module.refuse(credentials, attempt, payment),
      (reason) => ({ refused: false, unavailable: reason }),
    )
  }

  /** The state of an attempt at the provider. */
  state(
    provider: PaymentProvider,
    credentials: Credentials,
    attempt: AttemptOf,
  ): Promise<StateAnswer> {
    return this.ask<StateAnswer>(
      provider,
      (module) => module.state(credentials, attempt),
      (reason) => ({ state: 'unavailable', reason }),
    )
  }

  /** Where the money of a payment is, as the provider's module words it; no call. */
  moneyWith(provider: PaymentProvider, where: MoneyWith): Sentence | undefined {
    return this.modules.get(provider)?.moneyWith(where)
  }

  /** What an attempt keeps of a payment for the orgs; nothing when the provider gave none. */
  information(
    provider: PaymentProvider,
    credentials: Credentials,
    attempt: AttemptOf,
    payment: ReportedPayment,
  ): Promise<Record<string, string>> {
    return this.ask<Record<string, string>>(
      provider,
      (module) => module.information(credentials, attempt, payment),
      () => ({}),
    )
  }

  /**
   * What the provider's module requires of the shop's pages and the methods it lists, with no
   * call; undefined where no module of the provider is loaded.
   */
  pages(provider: PaymentProvider) {
    const module = this.modules.get(provider)
    return module && { requirements: module.requirements(), methods: module.methods() }
  }

  /**
   * The conditions of readiness stored credentials still miss, with no call; an account whose
   * provider has no module here cannot sell, and says so.
   */
  missing(provider: PaymentProvider, credentials: Credentials): string[] {
    return this.modules.get(provider)?.missing(credentials) ?? ['provider.not-loaded']
  }

  /**
   * Whether an account of the mode needs the org's confirmation that its provider activated it,
   * with no call: a real account of a provider whose module asks it, and no test account, which
   * takes no money (docs/specs/0031-confirm-a-provider-accounts-activation.md, A1).
   */
  needsActivation(
    provider: PaymentProvider,
    credentials: Credentials,
    mode: ProviderAccountMode,
  ): boolean {
    return (
      mode === 'live' &&
      (this.modules.get(provider)?.needsActivationConfirmation(credentials) ?? false)
    )
  }

  /**
   * Whether two sets of credentials name one account at the provider, with no call; never for a
   * provider with no module here, which nothing can be confirmed with.
   */
  sameAccount(provider: PaymentProvider, one: Credentials, other: Credentials): boolean {
    return this.modules.get(provider)?.sameAccount(one, other) ?? false
  }
}

/** The account credentials are sealed for: a tenant's, with one provider, real or test. */
export interface SealedFor {
  tenantId: string
  provider: PaymentProvider
  /** The real account unless told: a value moved between the two opens nothing. */
  mode?: ProviderAccountMode
}

/**
 * Seals a provider account's credentials with the key the API alone holds, and opens them to call
 * the provider. Sealed, they are the only form the database and a backup ever hold; they are
 * sealed for their tenant and provider, so a value moved to another account opens nothing.
 */
@Injectable()
export class CredentialsVault {
  private readonly key: Buffer

  constructor(@Inject(ENV) env: Pick<Env, 'PAYMENT_CREDENTIALS_KEY'>) {
    this.key = sealingKey(env.PAYMENT_CREDENTIALS_KEY)
  }

  seal(account: SealedFor, credentials: Credentials): string {
    return seal(
      this.key,
      JSON.stringify(credentials),
      providerAccountOf(account.tenantId, account.provider, account.mode),
    )
  }

  open(account: SealedFor, sealed: string): Credentials {
    return JSON.parse(
      open(this.key, sealed, providerAccountOf(account.tenantId, account.provider, account.mode)),
    ) as Credentials
  }
}
