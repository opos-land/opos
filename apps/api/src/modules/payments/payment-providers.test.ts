import { describe, expect, it } from 'vitest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { FAKE_ACCOUNT, FakeProvider } from './fake-provider'
import { CredentialsVault, PaymentProviders, providerModules } from './payment-providers'

const API_URL = 'https://api.test/'
const context = new TenantContextService({} as never)
const LOCAL = { OPOS_ENV: 'local' } as const
const providers = new PaymentProviders(providerModules({ ...LOCAL, API_URL }), LOCAL)

describe('providerModules', () => {
  it.each(['local', 'dev'] as const)('loads the fake provider on %s', (OPOS_ENV) => {
    expect([...providerModules({ OPOS_ENV, API_URL }).keys()]).toContain('fake')
  })

  // docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md: a test account of
  // the fake provider connects on every environment.
  it('loads the fake provider on production too', () => {
    expect([...providerModules({ OPOS_ENV: 'production', API_URL }).keys()]).toContain('fake')
  })

  // The first real provider is there wherever the API runs.
  it.each(['local', 'dev', 'production'] as const)('loads Przelewy24 on %s', (OPOS_ENV) => {
    expect([...providerModules({ OPOS_ENV, API_URL }).keys()]).toContain('przelewy24')
  })

  // The second real provider, beside the first (docs/adr/0183-take-payments-through-stripe-beside-przelewy24.md).
  it.each(['local', 'dev', 'production'] as const)('loads Stripe on %s', (OPOS_ENV) => {
    expect([...providerModules({ OPOS_ENV, API_URL }).keys()]).toContain('stripe')
  })

  it('says which accounts take money: none of the fake provider, a sandbox none', () => {
    const modules = providerModules({ OPOS_ENV: 'production', API_URL })
    const merchant = { merchantId: '1', posId: '1', crc: 'c', apiKey: 'k' }

    expect(modules.get('fake')!.takesMoney({ account: 'demo' })).toBe(false)
    expect(modules.get('przelewy24')!.takesMoney({ ...merchant, sandbox: 'true' })).toBe(false)
    expect(modules.get('przelewy24')!.takesMoney({ ...merchant, sandbox: 'false' })).toBe(true)
    const key = (mode: string) => ['rk', mode, 'a1B2c3D4'].join('_')
    expect(modules.get('stripe')!.takesMoney({ apiKey: key('test') })).toBe(false)
    expect(modules.get('stripe')!.takesMoney({ apiKey: key('live') })).toBe(true)
  })
})

// docs/specs/0032-stripe.md: Stripe alone has one address for every account, so a notification to
// it names its attempt in the body.
describe('notifiesPerAccount and addressed', () => {
  const event = (object: unknown) => ({ data: { object } })

  it.each(['stripe'])('says %s notifies one address for every account', (name) => {
    expect(providers.notifiesPerAccount(name)).toBe(true)
  })

  it.each(['fake', 'przelewy24', 'unknown'])('says %s does not', (name) => {
    expect(providers.notifiesPerAccount(name)).toBe(false)
  })

  it('names the attempt in the metadata of the object of a Stripe event', () => {
    const body = event({ object: 'payment_intent', metadata: { opos_attempt: 'attempt-1' } })

    expect(providers.addressed('stripe', body)).toBe('attempt-1')
  })

  it('prefers the client reference of a checkout session to its metadata', () => {
    const session = (extra: object) =>
      event({
        object: 'checkout.session',
        metadata: { opos_attempt: 'from-metadata' },
        ...extra,
      })

    expect(providers.addressed('stripe', session({ client_reference_id: 'from-reference' }))).toBe(
      'from-reference',
    )
    expect(providers.addressed('stripe', session({}))).toBe('from-metadata')
  })

  it('ignores the client reference of an object that is not a checkout session', () => {
    const body = event({
      object: 'payment_intent',
      client_reference_id: 'from-reference',
      metadata: { opos_attempt: 'from-metadata' },
    })

    expect(providers.addressed('stripe', body)).toBe('from-metadata')
  })

  it.each([
    ['an event whose object names no attempt', event({ object: 'payment_intent', metadata: {} })],
    ['an event without an object', { data: {} }],
    ['an event without data', {}],
    ['a body that is a string', 'checkout.session.completed'],
    ['a body that is null', null],
    ['a body that is an array', []],
  ])('answers nothing for %s', (_name, body) => {
    expect(providers.addressed('stripe', body)).toBeUndefined()
  })

  it('answers nothing for a provider that has no such address', () => {
    const body = event({ object: 'payment_intent', metadata: { opos_attempt: 'attempt-1' } })

    for (const name of ['fake', 'przelewy24', 'unknown'])
      expect(providers.addressed(name, body)).toBeUndefined()
  })
})

// docs/specs/0023-test-a-shop-with-a-test-account.md, T3: the test account takes only an account
// that takes no money, and on production the real one only an account that does.
describe('the accounts a mode takes', () => {
  const production = new PaymentProviders(providerModules({ OPOS_ENV: 'production', API_URL }), {
    OPOS_ENV: 'production',
  })
  const merchant = {
    merchantId: '1',
    posId: '1',
    crc: 'c',
    apiKey: 'k',
    abandonedPaymentEmailOff: 'true',
  }
  const connect = (
    on: PaymentProviders,
    provider: 'fake' | 'przelewy24',
    credentials: Record<string, string>,
    mode: 'live' | 'test',
  ) => context.run(() => on.connect(provider, credentials, mode), '127.0.0.1')

  it('refuses a test account that takes money, before anything is asked', async () => {
    for (const on of [providers, production]) {
      expect(await connect(on, 'przelewy24', { ...merchant, sandbox: 'false' }, 'test')).toEqual({
        outcome: 'refused',
        reason: 'a test account takes no money',
      })
    }
  })

  it('refuses on production a real account that takes no money, before anything is asked', async () => {
    expect(await connect(production, 'fake', { account: 'demo' }, 'live')).toEqual({
      outcome: 'refused',
      reason: 'the real account takes money here',
    })
    expect(
      await connect(production, 'przelewy24', { ...merchant, sandbox: 'true' }, 'live'),
    ).toEqual({ outcome: 'refused', reason: 'the real account takes money here' })
  })

  it('connects a fake account as the test account on production, and as either elsewhere', async () => {
    expect(await connect(production, 'fake', { account: 'demo' }, 'test')).toEqual({
      outcome: 'ready',
    })
    for (const mode of ['live', 'test'] as const) {
      expect(await connect(providers, 'fake', { account: 'demo' }, mode)).toEqual({
        outcome: 'ready',
      })
    }
  })
})

describe('PaymentProviders', () => {
  const connect = (account: string) =>
    context.run(() => providers.connect('fake', { account }), '127.0.0.1')

  it('answers ready for credentials the provider accepts with nothing missing', async () => {
    expect(await connect('demo')).toEqual({ outcome: 'ready' })
  })

  it('answers not ready, with what is missing, for credentials accepted short of a condition', async () => {
    expect(await connect(FAKE_ACCOUNT.notReady)).toEqual({
      outcome: 'not-ready',
      missing: ['fake.not-ready'],
    })
  })

  it('answers refused and out of reach as the provider does', async () => {
    expect(await connect(FAKE_ACCOUNT.refused)).toEqual({
      outcome: 'refused',
      reason: 'the fake provider is asked to refuse',
    })
    expect(await connect(FAKE_ACCOUNT.unavailable)).toMatchObject({ outcome: 'unavailable' })
  })

  it('answers that a provider with no module loaded is none it knows', async () => {
    // An environment that loads the fake provider alone.
    const fakeAlone = new PaymentProviders(new Map([['fake', new FakeProvider()]]), LOCAL)

    expect(
      await context.run(() => fakeAlone.connect('przelewy24', { a: 'b' }), '127.0.0.1'),
    ).toEqual({ outcome: 'unknown-provider' })
    expect(fakeAlone.loaded('przelewy24')).toBe(false)
    expect(fakeAlone.loaded('fake')).toBe(true)
    expect(providers.loaded('przelewy24')).toBe(true)
  })

  it('answers a module that throws as a provider out of reach, naming the error and nothing it said', async () => {
    const module = Object.assign(new FakeProvider(), {
      connect: () => Promise.reject(new TypeError('refused for key=my-secret')),
    })
    const failing = new PaymentProviders(new Map([['fake', module]]), LOCAL)

    const answer = await context.run(
      () => failing.connect('fake', { account: 'my-secret' }),
      '127.0.0.1',
    )

    expect(answer).toEqual({
      outcome: 'unavailable',
      reason: "the provider's module threw TypeError",
    })
    expect(JSON.stringify(answer)).not.toContain('my-secret')
  })

  // A refusal that did not answer may or may not have reached the provider: it is asked again
  // when the notification repeats, never counted as money the convention took.
  it('answers a refusal whose module throws as one out of reach, not as a payment kept', async () => {
    const module = Object.assign(new FakeProvider(), {
      refuse: () => Promise.reject(new TypeError('fetch failed')),
    })
    const failing = new PaymentProviders(new Map([['fake', module]]), LOCAL)
    const attempt = { id: 'a1', amountMinor: 100, currency: 'PLN', reference: 'K1' }
    const payment = { paidAmountMinor: 100, paidAt: new Date(), providerReference: 'p1' }

    expect(await failing.refuse('fake', { account: 'x' }, attempt, payment)).toEqual({
      refused: false,
      unavailable: "the provider's module threw TypeError",
    })
  })

  // A call that could not be made: fetch says why in the code of its cause, such as a refused
  // connection or an address that does not resolve. The code goes on, never the cause's message.
  it.each([
    ['ECONNREFUSED', "the provider's module threw TypeError (ECONNREFUSED)"],
    ['UND_ERR_CONNECT_TIMEOUT', "the provider's module threw TypeError (UND_ERR_CONNECT_TIMEOUT)"],
    ['key=my-secret', "the provider's module threw TypeError"],
    // Shaped as a code, but none Node or fetch gives: a value of the request may hide in it.
    ['MY_SECRET_ABC123', "the provider's module threw TypeError"],
  ])('names the code %s of a call that could not be made when it is one', async (code, reason) => {
    const cause = Object.assign(new Error('connect to my-secret.example:443'), { code })
    const module = Object.assign(new FakeProvider(), {
      connect: () => Promise.reject(new TypeError('fetch failed', { cause })),
    })
    const failing = new PaymentProviders(new Map([['fake', module]]), LOCAL)

    const answer = await context.run(() => failing.connect('fake', { a: 'b' }), '127.0.0.1')

    expect(answer).toEqual({ outcome: 'unavailable', reason })
    expect(JSON.stringify(answer)).not.toContain('my-secret')
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, T3: production connects the fake
  // provider as the test account alone.
  it('names the providers each account can connect to, the fake one on production for the test account alone', () => {
    expect(providers.names('live')).toEqual(['fake', 'przelewy24', 'stripe'])
    expect(providers.names('test')).toEqual(['fake', 'przelewy24', 'stripe'])
    const production = { OPOS_ENV: 'production', API_URL } as const
    const there = new PaymentProviders(providerModules(production), production)
    expect(there.names('live')).toEqual(['przelewy24', 'stripe'])
    expect(there.names('test')).toEqual(['fake', 'przelewy24', 'stripe'])
  })

  // T3: on production a real account of a provider that never takes money sells nothing, however
  // it came to be connected.
  it('sells through the fake provider on production for the test account alone', () => {
    const production = { OPOS_ENV: 'production', API_URL } as const
    const there = new PaymentProviders(providerModules(production), production)

    expect(there.loaded('fake', 'live')).toBe(false)
    expect(there.loaded('fake', 'test')).toBe(true)
    expect(there.loaded('przelewy24', 'live')).toBe(true)
    expect(providers.loaded('fake', 'live')).toBe(true)
    expect(new PaymentProviders(new Map(), LOCAL).loaded('fake', 'test')).toBe(false)
  })

  // A provider's call is outbound I/O, which never runs inside a transaction
  // (docs/ARCHITECTURE.md, API conventions).
  it('refuses to call a provider inside a transaction', async () => {
    await expect(
      context.run(() => {
        TenantContextService.store().tx = {} as never
        return providers.connect('fake', { account: 'demo' })
      }, '127.0.0.1'),
    ).rejects.toThrow(/outside every transaction/)
  })

  it('says whether two sets of credentials name one account without calling anyone, and never for a provider with no module', () => {
    expect(providers.sameAccount('fake', { account: 'demo' }, { account: 'demo' })).toBe(true)
    expect(providers.sameAccount('fake', { account: 'demo' }, { account: 'other' })).toBe(false)
    const none = new PaymentProviders(new Map(), LOCAL)
    expect(none.sameAccount('fake', { account: 'demo' }, { account: 'demo' })).toBe(false)
  })

  it('names what stored credentials still miss without calling anyone, also inside a transaction', () => {
    expect(providers.missing('fake', { account: FAKE_ACCOUNT.notReady })).toEqual([
      'fake.not-ready',
    ])
    expect(providers.missing('fake', { account: 'demo' })).toEqual([])
    expect(
      new PaymentProviders(new Map([['fake', new FakeProvider()]]), LOCAL).missing('przelewy24', {
        a: 'b',
      }),
    ).toEqual(['provider.not-loaded'])
    // Credentials that name no account of Przelewy24 miss just that.
    expect(providers.missing('przelewy24', { a: 'b' })).toEqual(['przelewy24.credentials-invalid'])
  })
})

describe('CredentialsVault', () => {
  const vault = new CredentialsVault({ PAYMENT_CREDENTIALS_KEY: 'k'.repeat(64) })

  const mine = { tenantId: '0198c1a0-0000-7000-8000-00000000000a', provider: 'fake' } as const

  it('opens the credentials it sealed, and shows none of them sealed', () => {
    const sealed = vault.seal(mine, { merchant: '12345', crc: 'top-secret-crc' })

    expect(sealed).not.toContain('top-secret-crc')
    expect(sealed).not.toContain('12345')
    expect(vault.open(mine, sealed)).toEqual({ merchant: '12345', crc: 'top-secret-crc' })
  })

  it('does not open what another key sealed', () => {
    const other = new CredentialsVault({ PAYMENT_CREDENTIALS_KEY: 'o'.repeat(64) })

    expect(() => vault.open(mine, other.seal(mine, { account: 'demo' }))).toThrow(
      /could not be opened/,
    )
  })

  // Credentials copied into the row of another convention, or kept under another provider, by
  // someone who writes the database and holds no key.
  it('does not open the credentials of another tenant, nor under another provider', () => {
    const sealed = vault.seal(mine, { account: 'demo' })

    expect(() =>
      vault.open({ ...mine, tenantId: '0198c1a0-0000-7000-8000-00000000000b' }, sealed),
    ).toThrow(/could not be opened/)
    expect(() => vault.open({ ...mine, provider: 'przelewy24' }, sealed)).toThrow(
      /could not be opened/,
    )
  })
})

describe('a payment asked of a provider', () => {
  const demo = { account: 'demo' }
  const attempt = { id: 'a1', amountMinor: 5000, currency: 'PLN', reference: 'ABCDEFGHJK' }
  const request = {
    ...attempt,
    description: 'Order ABCDEFGHJK',
    email: 'buyer@example.test',
    locale: 'en',
    returnUrl: 'https://portal.test/result',
    payableUntil: new Date('2026-05-01T10:30:00Z'),
    notificationUrl: 'https://api.test/payments/fake/notifications/a1',
    additionalNotificationUrl: 'https://api.test/payments/fake/notifications/a1/additional',
  }
  const payment = { paidAmountMinor: 5000, paidAt: new Date(), providerReference: 'FAKE-1' }
  const outside = <T>(ask: () => Promise<T>) => context.run(ask, '127.0.0.1')
  /** A module whose every call fails outright, with an error that quotes a secret. */
  const broken = () => {
    const fail = () => Promise.reject(new Error('sent secret-key to the provider'))
    const module = Object.assign(new FakeProvider(), {
      start: fail,
      settle: fail,
      refuse: fail,
      state: fail,
      information: fail,
    })
    return new PaymentProviders(new Map([['fake', module]]), LOCAL)
  }
  const none = new PaymentProviders(new Map(), LOCAL)

  it('starts at the pay page of the fake provider, served at the API\u2019s own address', async () => {
    expect(await outside(() => providers.start('fake', demo, request))).toEqual({
      outcome: 'started',
      redirectUrl: 'https://api.test/payments/fake/pay/a1',
    })
  })

  it('reads a notification through the module, and nothing where no module is loaded', async () => {
    await outside(() => providers.start('fake', demo, request))
    const fake = providerOf(providers)
    const body = await fake.pay('a1')

    expect(providers.read('fake', demo, attempt, body, false)).toMatchObject({ kind: 'payment' })
    expect(none.read('fake', demo, attempt, body, false)).toBeUndefined()
  })

  it('settles, refuses, tells the state and gives the information of a payment', async () => {
    await outside(() => providers.start('fake', demo, request))
    await providerOf(providers).pay('a1')

    expect(await outside(() => providers.settle('fake', demo, attempt, payment))).toEqual({
      outcome: 'settled',
    })
    expect(await outside(() => providers.state('fake', demo, attempt))).toMatchObject({
      state: 'paid',
    })
    expect(await outside(() => providers.information('fake', demo, attempt, payment))).toEqual({
      transaction: 'FAKE-1',
    })
    expect(await outside(() => providers.refuse('fake', demo, attempt, payment))).toEqual({
      refused: true,
    })
    expect(providers.moneyWith('fake', 'buyer')).toHaveProperty('pl')
  })

  // A module that fails outright is a provider out of reach, and nothing of its error is passed
  // on: it may quote the request it sent.
  it('answers a module that throws as a provider out of reach', async () => {
    const providers = broken()

    for (const answer of [
      await outside(() => providers.start('fake', demo, request)),
      await outside(() => providers.settle('fake', demo, attempt, payment)),
    ]) {
      expect(answer).toMatchObject({ outcome: 'unavailable' })
      expect(JSON.stringify(answer)).not.toContain('secret-key')
    }
    const state = await outside(() => providers.state('fake', demo, attempt))
    expect(state).toMatchObject({ state: 'unavailable' })
    expect(JSON.stringify(state)).not.toContain('secret-key')
    // A refusal that did not answer is asked again, never counted as money kept; no information
    // is none.
    expect(await outside(() => providers.refuse('fake', demo, attempt, payment))).toMatchObject({
      refused: false,
      unavailable: expect.any(String) as string,
    })
    expect(await outside(() => providers.information('fake', demo, attempt, payment))).toEqual({})
  })

  it('answers a provider with no module here as one out of reach', async () => {
    expect(await outside(() => none.start('fake', demo, request))).toMatchObject({
      outcome: 'unavailable',
    })
    expect(await outside(() => none.settle('fake', demo, attempt, payment))).toMatchObject({
      outcome: 'unavailable',
    })
    expect(await outside(() => none.state('fake', demo, attempt))).toMatchObject({
      state: 'unavailable',
    })
    expect(await outside(() => none.refuse('fake', demo, attempt, payment))).toMatchObject({
      refused: false,
      unavailable: expect.any(String) as string,
    })
    expect(none.moneyWith('fake', 'buyer')).toBeUndefined()
  })

  // A failure a provider's notification told is asked of its payment where the module reads one
  // there (docs/adr/0187-read-a-stripe-failures-reason-from-the-payment.md); one that reads none
  // adds nothing to what the notification told.
  it('asks a failure of the payment where the module reads one, and adds nothing where it does not', async () => {
    const failure = { reason: 'wrong-code', code: 'code_invalid', message: null } as const
    const reading = Object.assign(new FakeProvider(), {
      failure: (_: unknown, of: { id: string }, reference: string) =>
        Promise.resolve(
          of.id === 'a1' && reference === 'pay-1'
            ? { outcome: 'failed' as const, failure }
            : { outcome: 'as-told' as const },
        ),
    })
    const there = new PaymentProviders(new Map([['fake', reading]]), LOCAL)

    expect(await outside(() => there.failure('fake', demo, attempt, 'pay-1'))).toEqual({
      outcome: 'failed',
      failure,
    })
    expect(await outside(() => providers.failure('fake', demo, attempt, 'pay-1'))).toEqual({
      outcome: 'as-told',
    })
  })

  it('answers a failure asked of a module that throws, or of no module, as out of reach', async () => {
    const throwing = Object.assign(new FakeProvider(), {
      failure: () => Promise.reject(new Error('sent secret-key to the provider')),
    })
    const there = new PaymentProviders(new Map([['fake', throwing]]), LOCAL)

    const answer = await outside(() => there.failure('fake', demo, attempt, 'pay-1'))
    expect(answer).toMatchObject({ outcome: 'unavailable' })
    expect(JSON.stringify(answer)).not.toContain('secret-key')
    expect(await outside(() => none.failure('fake', demo, attempt, 'pay-1'))).toMatchObject({
      outcome: 'unavailable',
    })
  })

  it.each(['start', 'settle', 'refuse', 'state', 'information', 'failure'] as const)(
    'refuses to %s inside a transaction',
    async (call) => {
      const inside = () =>
        TenantContextService.store.call(TenantContextService) as unknown as { tx?: unknown }
      const ask = {
        start: () => providers.start('fake', demo, request),
        settle: () => providers.settle('fake', demo, attempt, payment),
        refuse: () => providers.refuse('fake', demo, attempt, payment),
        state: () => providers.state('fake', demo, attempt),
        information: () => providers.information('fake', demo, attempt, payment),
        failure: () => providers.failure('fake', demo, attempt, 'pay-1'),
      }[call]

      await expect(
        context.run(() => {
          inside().tx = {}
          return ask()
        }, '127.0.0.1'),
      ).rejects.toThrow('outside every transaction')
    },
  )
})

/** The fake provider's own module, for what a test makes it do. */
function providerOf(providers: PaymentProviders) {
  return (providers as unknown as { modules: Map<string, FakeProvider> }).modules.get('fake')!
}

// docs/specs/0031-confirm-a-provider-accounts-activation.md, A1: only a real account of a provider
// whose module asks the confirmation needs it; the test account takes no money.
describe('whether an account needs the confirmation of its activation', () => {
  const merchant = { merchantId: '1', posId: '1', crc: 'c', apiKey: 'k', sandbox: 'false' }

  it('is asked of a live account of a provider whose module asks it', () => {
    expect(providers.needsActivation('przelewy24', merchant, 'live')).toBe(true)
  })

  it('is not asked of a live sandbox account, nor of the fake provider', () => {
    expect(providers.needsActivation('przelewy24', { ...merchant, sandbox: 'true' }, 'live')).toBe(
      false,
    )
    expect(providers.needsActivation('fake', { account: 'demo' }, 'live')).toBe(false)
  })

  it('is never asked of a test account, whatever its credentials', () => {
    expect(providers.needsActivation('przelewy24', merchant, 'test')).toBe(false)
  })

  it('is not asked of a provider with no module here', () => {
    const fakeAlone = new PaymentProviders(new Map([['fake', new FakeProvider()]]), LOCAL)

    expect(fakeAlone.needsActivation('przelewy24', merchant, 'live')).toBe(false)
  })
})
