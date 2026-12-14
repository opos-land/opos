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
const codeOf = (error: unknown) => ((error as Error).cause as { code: string }).code

const TOTAL = 10000

/** Takes a payment of an order in `status` whose attempt's change the database refuses. */
function confirmations(status: 'awaiting-payment' | 'expired') {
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
    cart: vi.fn().mockResolvedValueOnce({}).mockImplementation(behind),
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
    paidAmountMinor: TOTAL,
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
})
