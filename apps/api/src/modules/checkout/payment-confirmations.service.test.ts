import { describe, expect, it, vi } from 'vitest'
import { type TenantContextService } from '../../common/als/tenant-context.service'
import { type CredentialsVault, type PaymentProviders } from '../payments/payment-providers'
import { type OrderSettlement } from './order-settlement.service'
import { type OrdersRepository } from './orders.repository'
import { PaymentConfirmations } from './payment-confirmations.service'
import { type PaymentsRepository } from './payments.repository'

// The last step of a payment sends the attempt's change and goes on without its answer. When the
// database refuses that change, every statement behind it fails for that alone: the refusal is
// what the notification fails with. What the steps write is in test/payments.test.ts.

/** A statement the database refused, as drizzle throws it: the Postgres error is its cause. */
const refused = (code: string) =>
  new Error('Failed query', {
    cause: Object.assign(new Error(code), { severity: 'ERROR', code }),
  })
/** What the database answers to every statement behind one that ended the transaction. */
const behind = () => Promise.reject(refused('25P02'))
/** The same answer a macrotask later: once the promise jobs queued before it are done. */
const behindLater = () =>
  new Promise<never>((_resolve, reject) => setImmediate(() => reject(refused('25P02'))))
const codeOf = (error: unknown) => ((error as Error).cause as { code: string }).code

const TOTAL = 10000

/**
 * Takes a payment of `paidAmountMinor` of an order in `status` whose attempt's change the database
 * refuses; `cartBehind` answers the read of an expired order's cart in the last step.
 */
function confirmations(
  status: 'awaiting-payment' | 'expired',
  { paidAmountMinor = TOTAL, cartBehind = behind } = {},
) {
  const order = {
    id: 'order',
    editionId: 'edition',
    status,
    totalMinor: TOTAL,
    currency: 'PLN',
    number: 'ABCDEFGHJK',
    email: 'buyer@example.test',
    discountCodeId: null,
    test: false,
  }
  const attempt = { id: 'attempt', provider: 'fake', amountMinor: TOTAL, confirmedAt: null }
  const payments = {
    ofAttempt: () => () => undefined,
    orderOf: () => Promise.resolve(order),
    providerAccountOf: () => Promise.resolve({ provider: 'fake', credentials: 'sealed' }),
    attempt: () => Promise.resolve(attempt),
    // An expired order's decision reads its cart in each step: in the last one, behind the
    // refused change.
    cart: vi.fn().mockResolvedValueOnce({}).mockImplementation(cartBehind),
    stillThere: () => Promise.resolve(true),
    changeAttempt: () => Promise.reject(refused('23514')),
    changeOrder: () => behind(),
    orgs: () => behind(),
  }
  const orders = {
    lockExtendedOf: () => Promise.resolve(undefined),
    lockLimits: () => Promise.resolve(),
    queueEmail: () => behind(),
  }
  const service = new PaymentConfirmations(
    payments as unknown as PaymentsRepository,
    orders as unknown as OrdersRepository,
    { paid: () => behind() } as unknown as OrderSettlement,
    {
      settle: () => Promise.resolve({ outcome: 'settled' }),
      information: () => Promise.resolve({}),
    } as unknown as PaymentProviders,
    { open: () => ({}) } as unknown as CredentialsVault,
    {
      withTenant: (_tenantId: string, run: () => Promise<unknown>) => run(),
    } as unknown as TenantContextService,
  )
  const payment = {
    paidAmountMinor,
    paidAt: new Date('2027-05-01T10:05:00Z'),
    providerReference: 'T-1',
  }
  const take = () => service.take('tenant', '00000000-0000-4000-8000-000000000001', payment)
  return take
}

describe('the outcome of a payment', () => {
  it.each(['awaiting-payment', 'expired'] as const)(
    "fails with the attempt's change the database refused, for an order %s",
    async (status) => {
      const take = confirmations(status)

      expect(codeOf(await take().catch((error: unknown) => error))).toBe('23514')
    },
  )

  it("fails with the attempt's change the database refused, for a payment that sends its order to review", async () => {
    // Another amount than the total: the orgs and the order's change are sent behind the attempt's.
    const take = confirmations('awaiting-payment', { paidAmountMinor: TOTAL - 1 })

    expect(codeOf(await take().catch((error: unknown) => error))).toBe('23514')
  })

  it("leaves the refused change of the attempt no unhandled rejection while the order's read waits", async () => {
    // The cart's read answers a macrotask after the change was refused: by then Node has reported
    // every rejection nothing handled, and one would end the API's process.
    const take = confirmations('expired', { cartBehind: behindLater })
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      expect(codeOf(await take().catch((error: unknown) => error))).toBe('23514')
      await new Promise((resolve) => setImmediate(resolve))
      expect(unhandled).not.toHaveBeenCalled()
    } finally {
      process.off('unhandledRejection', unhandled)
    }
  })
})

/**
 * Takes a payment that comes for an expired order of a free ticket, every statement answered:
 * `another` is whether the order's account holds another free ticket meanwhile.
 */
function lateFreeTicket({ test = false, another = false } = {}) {
  const order = {
    id: 'order',
    editionId: 'edition',
    status: 'expired',
    totalMinor: TOTAL,
    currency: 'PLN',
    number: 'ABCDEFGHJK',
    email: 'buyer@example.test',
    discountCodeId: null,
    freeTicket: true,
    test,
  }
  const attempt = { id: 'attempt', provider: 'fake', amountMinor: TOTAL, confirmedAt: null }
  const payments = {
    ofAttempt: () => () => undefined,
    orderOf: () => Promise.resolve(order),
    providerAccountOf: () => Promise.resolve({ provider: 'fake', credentials: 'sealed' }),
    attempt: () => Promise.resolve(attempt),
    cart: () => Promise.resolve({}),
    stillThere: () => Promise.resolve(true),
    changeAttempt: () => Promise.resolve(),
    changeOrder: vi.fn(() => Promise.resolve()),
    orgs: () => Promise.resolve([]),
  }
  const anotherFreeTicket = vi.fn(() => Promise.resolve(another))
  const orders = {
    lockExtendedOf: () => Promise.resolve(undefined),
    lockLimits: () => Promise.resolve(),
    queueEmail: () => Promise.resolve(),
    anotherFreeTicket,
  }
  const service = new PaymentConfirmations(
    payments as unknown as PaymentsRepository,
    orders as unknown as OrdersRepository,
    { paid: () => Promise.resolve() } as unknown as OrderSettlement,
    {
      settle: () => Promise.resolve({ outcome: 'settled' }),
      information: () => Promise.resolve({}),
    } as unknown as PaymentProviders,
    { open: () => ({}) } as unknown as CredentialsVault,
    {
      withTenant: (_tenantId: string, run: () => Promise<unknown>) => run(),
    } as unknown as TenantContextService,
  )
  const payment = {
    paidAmountMinor: TOTAL,
    paidAt: new Date('2027-05-01T10:05:00Z'),
    providerReference: 'T-1',
  }
  const take = () => service.take('tenant', '00000000-0000-4000-8000-000000000001', payment)
  return { take, anotherFreeTicket, order }
}

// docs/PRODUCT.md, Checkout and orders: an account holds one free ticket an edition, and a test
// order counts in no limit. What the payment writes is in test/orders-settling.test.ts.
describe('a payment that comes for an expired order of a free ticket', () => {
  it('pays it while its account holds no other', async () => {
    const { take, anotherFreeTicket, order } = lateFreeTicket()

    expect(await take()).toBe('paid')
    expect(anotherFreeTicket).toHaveBeenCalledWith(order)
  })

  it('sends it to review once its account holds another', async () => {
    const { take } = lateFreeTicket({ another: true })

    expect(await take()).toBe('review')
  })

  it('pays a test order, whatever free ticket its account holds, without counting them', async () => {
    const { take, anotherFreeTicket } = lateFreeTicket({ test: true, another: true })

    expect(await take()).toBe('paid')
    expect(anotherFreeTicket).not.toHaveBeenCalled()
  })
})
