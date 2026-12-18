import { describe, expect, it } from 'vitest'
import { FAKE_ACCOUNT, FakeProvider } from './fake-provider'
import { type StartRequest } from './provider'

const fake = new FakeProvider()

describe('the fake provider', () => {
  it('is named fake', () => {
    expect(fake.name).toBe('fake')
  })

  it('accepts any credentials, and finds nothing missing in them', async () => {
    expect(await fake.connect({ account: 'demo' })).toEqual({ outcome: 'accepted' })
    expect(await fake.connect({ anything: 'at all' })).toEqual({ outcome: 'accepted' })
    expect(fake.missing({ account: 'demo' })).toEqual([])
  })

  // docs/specs/0031-confirm-a-provider-accounts-activation.md, A1: it takes no money.
  it('asks no confirmation that a provider activated its account', () => {
    expect(fake.needsActivationConfirmation()).toBe(false)
  })

  it('refuses the one account it refuses', async () => {
    expect(await fake.connect({ account: FAKE_ACCOUNT.refused })).toEqual({
      outcome: 'refused',
      reason: 'the fake provider is asked to refuse',
    })
  })

  it('accepts the one account it reports as not ready, and names what it misses', async () => {
    expect(await fake.connect({ account: FAKE_ACCOUNT.notReady })).toEqual({ outcome: 'accepted' })
    expect(fake.missing({ account: FAKE_ACCOUNT.notReady })).toEqual(['fake.not-ready'])
  })

  it('is out of reach for the one account that stands for that', async () => {
    expect(await fake.connect({ account: FAKE_ACCOUNT.unavailable })).toMatchObject({
      outcome: 'unavailable',
    })
  })

  // Its `account` is what a real provider's merchant is: anything else of the credentials may
  // change, and they still name that account.
  it('takes two sets of credentials for one account when their `account` is the same', () => {
    expect(fake.sameAccount({ account: 'demo' }, { account: 'demo', secret: 'new' })).toBe(true)
    expect(fake.sameAccount({ account: 'demo' }, { account: 'another' })).toBe(false)
    expect(fake.sameAccount({ anything: 'at all' }, { anything: 'at all' })).toBe(false)
  })
})

describe('a payment at the fake provider', () => {
  const demo = { account: 'demo' }
  const request = (id = 'a1'): StartRequest => ({
    id,
    amountMinor: 12300,
    currency: 'PLN',
    reference: 'ABCDEFGHJK',
    description: 'Order ABCDEFGHJK',
    email: 'buyer@example.test',
    locale: 'pl',
    returnUrl: 'https://portal.test/result',
    payableUntil: new Date('2026-05-01T10:30:00Z'),
    notificationUrl: `https://api.test/payments/fake/notifications/${id}`,
    additionalNotificationUrl: `https://api.test/payments/fake/notifications/${id}/additional`,
  })
  const started = async (credentials = demo, id = 'a1') => {
    const provider = new FakeProvider('https://api.test')
    const answer = await provider.start(credentials, request(id))
    return { provider, answer }
  }

  it('starts at its own pay page, which knows the attempt and where the buyer returns', async () => {
    const { provider, answer } = await started()

    expect(answer).toEqual({
      outcome: 'started',
      redirectUrl: 'https://api.test/payments/fake/pay/a1',
    })
    expect(await provider.started('a1')).toMatchObject({
      amountMinor: 12300,
      reference: 'ABCDEFGHJK',
      returnUrl: 'https://portal.test/result',
      payableUntil: new Date('2026-05-01T10:30:00Z'),
    })
    expect(await provider.started('other')).toBeUndefined()
  })

  it('is out of reach for the account that stands for that', async () => {
    const { provider, answer } = await started({ account: FAKE_ACCOUNT.startUnavailable })

    expect(answer).toMatchObject({ outcome: 'unavailable' })
    expect(await provider.started('a1')).toBeUndefined()
  })

  // Out of reach, a provider may know the attempt after all; one that refused never will.
  it('refuses to start for the account that stands for that, and knows no such attempt', async () => {
    const { provider, answer } = await started({ account: FAKE_ACCOUNT.startRefused })

    expect(answer).toMatchObject({ outcome: 'refused' })
    expect(await provider.started('a1')).toBeUndefined()
  })

  it('reports a payment in a notification the module reads back', async () => {
    const { provider } = await started()
    const at = new Date('2026-05-01T10:00:00Z')

    const body = await provider.pay('a1', { at })

    expect(provider.read(demo, request(), body, false)).toEqual({
      kind: 'payment',
      payment: {
        paidAmountMinor: 12300,
        paidAt: at,
        providerReference: expect.stringMatching(/^FAKE-/) as string,
      },
    })
    // Through JSON, as it travels.
    expect(provider.read(demo, request(), JSON.parse(JSON.stringify(body)), false)).toMatchObject({
      kind: 'payment',
    })
  })

  it('reports another amount when asked to, as a provider may', async () => {
    const { provider } = await started()

    const body = await provider.pay('a1', { amountMinor: 100 })

    expect(provider.read(demo, request(), body, false)).toMatchObject({
      payment: { paidAmountMinor: 100 },
    })
  })

  it('reads nothing from a notification whose signature does not hold', async () => {
    const { provider } = await started()
    const body = await provider.pay('a1')

    // Another amount, another attempt, another account, no signature, and no object at all.
    expect(provider.read(demo, request(), { ...body, amountMinor: 1 }, false)).toBeUndefined()
    expect(provider.read(demo, request('a2'), body, false)).toBeUndefined()
    expect(provider.read({ account: 'other' }, request(), body, false)).toBeUndefined()
    expect(provider.read(demo, request(), { ...body, signature: undefined }, false)).toBeUndefined()
    expect(provider.read(demo, request(), { ...body, signature: 'zz' }, false)).toBeUndefined()
    for (const nothing of [null, undefined, 'paid', 12, []]) {
      expect(provider.read(demo, request(), nothing, false)).toBeUndefined()
    }
  })

  it('reports a payment on its own address and a failure on the additional one', async () => {
    const { provider } = await started()

    expect(provider.read(demo, request(), await provider.pay('a1'), true)).toBeUndefined()
    expect(
      provider.read(demo, request(), await provider.fail('a1', 'card-declined'), false),
    ).toBeUndefined()
  })

  it.each([
    ['card-declined', 'declined'],
    ['no-funds', 'insufficient-funds'],
    ['wrong-code', 'wrong-code'],
    ['timed-out', 'timed-out'],
    ['canceled', 'canceled'],
    // A code the module does not know is the general failure.
    ['E-4012', 'failed'],
  ] as const)('reads its failure %s as %s, and keeps its own code', async (code, reason) => {
    const { provider } = await started()

    expect(provider.read(demo, request(), await provider.fail('a1', code), true)).toEqual({
      kind: 'failure',
      reason,
      code,
      message: expect.any(String) as string,
    })
  })

  // A code that names what every object has is no code of the fake provider's own.
  it.each(['constructor', 'toString', '__proto__'])(
    'reads its failure %s as the general one',
    async (code) => {
      const { provider } = await started()

      expect(provider.read(demo, request(), await provider.fail('a1', code), true)).toMatchObject({
        kind: 'failure',
        reason: 'failed',
      })
    },
  )

  it('tells the state of an attempt: paid once it was paid, with the amount and the time', async () => {
    const { provider } = await started()
    const at = new Date('2026-05-01T10:00:00Z')

    expect(await provider.state(demo, request())).toEqual({ state: 'not-paid' })
    await provider.fail('a1', 'canceled')
    expect(await provider.state(demo, request())).toEqual({ state: 'not-paid' })
    await provider.pay('a1', { at })
    expect(await provider.state(demo, request())).toMatchObject({
      state: 'paid',
      payment: { paidAmountMinor: 12300, paidAt: at },
    })
    // An attempt it never started is not paid.
    expect(await provider.state(demo, request('never'))).toEqual({ state: 'not-paid' })
  })

  it('cannot tell the state of an attempt for the account that stands for that', async () => {
    const { provider } = await started()
    await provider.pay('a1')

    expect(
      await provider.state({ account: FAKE_ACCOUNT.stateUnavailable }, request()),
    ).toMatchObject({ state: 'unavailable' })
  })

  it('settles a payment, again and again, and is out of reach for the account that stands for that', async () => {
    const { provider } = await started()
    const payment = { paidAmountMinor: 12300, paidAt: new Date(), providerReference: 'FAKE-1' }

    expect(await provider.settle(demo, request(), payment)).toEqual({ outcome: 'settled' })
    expect(await provider.settle(demo, request(), payment)).toEqual({ outcome: 'settled' })
    expect(
      await provider.settle({ account: FAKE_ACCOUNT.settleUnavailable }, request(), payment),
    ).toMatchObject({ outcome: 'unavailable' })
  })

  it('refuses a payment, which is then no longer paid, unless its account cannot refuse', async () => {
    const { provider } = await started()
    await provider.pay('a1')
    const payment = { paidAmountMinor: 12300, paidAt: new Date(), providerReference: 'FAKE-1' }

    expect(
      await provider.refuse({ account: FAKE_ACCOUNT.cannotRefuse }, request(), payment),
    ).toEqual({ refused: false })
    expect(await provider.state(demo, request())).toMatchObject({ state: 'paid' })
    expect(await provider.refuse(demo, request(), payment)).toEqual({ refused: true })
    expect(await provider.state(demo, request())).toEqual({ state: 'not-paid' })
  })

  it('says where the money is, in English and in Polish, and keeps the transaction number', async () => {
    const { provider } = await started()
    const payment = { paidAmountMinor: 12300, paidAt: new Date(), providerReference: 'FAKE-1' }

    for (const where of ['convention', 'buyer'] as const) {
      expect(Object.keys(provider.moneyWith(where)).sort()).toEqual(['en', 'pl'])
    }
    expect(provider.moneyWith('convention')).not.toEqual(provider.moneyWith('buyer'))
    expect(await provider.information(demo, request(), payment)).toEqual({ transaction: 'FAKE-1' })
    expect(
      await provider.information(demo, request(), { ...payment, providerReference: null }),
    ).toEqual({})
  })
})

// docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md: production runs two
// processes of the API, and either answers the pay page and the state of an attempt.
describe('what the fake provider keeps beyond its process', () => {
  /** A store as the database keeps it: what was saved comes back through JSON. */
  function store(test = true) {
    const rows = new Map<string, string>()
    const row = (id: string) => JSON.parse(rows.get(id)!) as Record<string, unknown>
    const refusals: string[] = []
    return {
      refusals,
      save: ({ request, account }: { request: StartRequest; account: string }) => {
        rows.set(request.id, JSON.stringify({ request, account, payment: null, test }))
        return Promise.resolve()
      },
      find: (id: string) => {
        const kept = rows.get(id)
        return Promise.resolve(kept ? (JSON.parse(kept) as never) : undefined)
      },
      setPayment: (id: string, payment: unknown) => {
        rows.set(id, JSON.stringify({ ...row(id), payment }))
        return Promise.resolve()
      },
      refuse: (id: string) => {
        refusals.push(id)
        rows.set(id, JSON.stringify({ ...row(id), payment: null }))
        return Promise.resolve()
      },
    }
  }
  const url = 'https://api.test'
  const demo = { account: 'demo' }
  const request: StartRequest = {
    id: 'kept-1',
    amountMinor: 5000,
    currency: 'PLN',
    reference: 'ABCDEFGHJK',
    description: 'Order ABCDEFGHJK',
    email: 'buyer@example.test',
    locale: 'en',
    returnUrl: 'https://portal.test/result',
    payableUntil: new Date('2026-05-01T10:30:00Z'),
    notificationUrl: 'https://api.test/payments/fake/notifications/kept-1',
    additionalNotificationUrl: 'https://api.test/payments/fake/notifications/kept-1/additional',
  }
  const attempt = { id: 'kept-1', amountMinor: 5000, currency: 'PLN', reference: 'ABCDEFGHJK' }
  const payment = { paidAmountMinor: 5000, paidAt: new Date(), providerReference: null }

  it('answers in another process what one started and what was paid there', async () => {
    const kept = store()
    const [one, other] = [new FakeProvider(url, kept), new FakeProvider(url, kept)]
    await one.start(demo, request)

    expect(await other.started('kept-1')).toEqual(request)
    const notification = await other.pay('kept-1', { at: new Date('2026-05-01T10:00:00Z') })
    expect(one.read(demo, attempt, notification, false)).toMatchObject({ kind: 'payment' })
    expect(await one.state(demo, attempt)).toMatchObject({
      state: 'paid',
      payment: { paidAmountMinor: 5000, paidAt: new Date('2026-05-01T10:00:00Z') },
    })
    expect(await other.started('unknown')).toBeUndefined()
  })

  // What a process read before another changed it is never its answer.
  it('answers from the store alone, whatever this process read before', async () => {
    const kept = store()
    const [one, other] = [new FakeProvider(url, kept), new FakeProvider(url, kept)]
    await one.start(demo, request)
    expect(await one.state(demo, attempt)).toEqual({ state: 'not-paid' })

    await other.pay('kept-1')
    expect(await one.state(demo, attempt)).toMatchObject({ state: 'paid' })
    expect(await one.refuse(demo, attempt, payment)).toEqual({ refused: true })
    expect(await other.state(demo, attempt)).toEqual({ state: 'not-paid' })
    // The refusal is kept as one.
    expect(kept.refusals).toEqual(['kept-1'])
  })

  // On production it serves the test account alone: an attempt of any other order is none.
  it('knows on production the attempts of test orders alone', async () => {
    const [ofTest, ofSale] = [store(true), store(false)]
    for (const kept of [ofTest, ofSale]) await new FakeProvider(url, kept).start(demo, request)
    const there = (kept: ReturnType<typeof store>) => new FakeProvider(url, kept, true)

    expect(await there(ofTest).started('kept-1')).toEqual(request)
    expect(await there(ofSale).started('kept-1')).toBeUndefined()
    await expect(there(ofSale).pay('kept-1')).rejects.toThrow()
    await new FakeProvider(url, ofSale).pay('kept-1')
    expect(await there(ofSale).state(demo, attempt)).toEqual({ state: 'not-paid' })
    // Off production, it knows them all.
    expect(await new FakeProvider(url, ofSale).started('kept-1')).toEqual(request)
  })
})
