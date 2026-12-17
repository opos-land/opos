import { describe, expect, it, vi } from 'vitest'
import { type OrderSettlement } from '../checkout/order-settlement.service'
import { type OrdersRepository } from '../checkout/orders.repository'
import { type PaymentsRepository } from '../checkout/payments.repository'
import { type ManagedOrdersRepository } from './managed-orders.repository'
import { OrderSettling } from './order-settling.service'

// docs/PRODUCT.md, Checkout and orders: an account holds one free ticket an edition, and a test
// order counts in no limit. What marking an order paid writes is in test/orders-settling.test.ts.

/**
 * Marks paid an order in review of a free ticket that holds nothing, every statement answered:
 * `another` is whether the order's account holds another free ticket.
 */
function inReview({ test = false, another = false } = {}) {
  const order = {
    id: 'order',
    tenantId: 'tenant',
    editionId: 'edition',
    status: 'needs-review',
    email: 'buyer@example.test',
    holds: false,
    discountCodeId: null,
    freeTicket: true,
    test,
  }
  const change = vi.fn(() => Promise.resolve())
  const anotherFreeTicket = vi.fn(() => Promise.resolve(another))
  const settling = new OrderSettling(
    { locked: () => Promise.resolve(order), change } as unknown as ManagedOrdersRepository,
    {
      lockExtended: () => Promise.resolve(),
      lockLimits: () => Promise.resolve(),
      anotherFreeTicket,
    } as unknown as OrdersRepository,
    {
      cart: () => Promise.resolve({}),
      gone: () => Promise.resolve(undefined),
    } as unknown as PaymentsRepository,
    { paid: () => Promise.resolve() } as unknown as OrderSettlement,
  )
  return { markPaid: () => settling.markPaid('edition', 'order'), change, anotherFreeTicket, order }
}

describe('marking paid an order in review of a free ticket that holds nothing', () => {
  it('pays it while its account holds no other', async () => {
    const { markPaid, change, anotherFreeTicket, order } = inReview()

    await markPaid()

    expect(anotherFreeTicket).toHaveBeenCalledWith(order)
    expect(change).toHaveBeenCalledWith(order, expect.objectContaining({ status: 'paid' }))
  })

  it('is refused while its account holds another, changing nothing', async () => {
    const { markPaid, change } = inReview({ another: true })

    await expect(markPaid()).rejects.toMatchObject({ code: 'order.free-ticket-taken' })
    expect(change).not.toHaveBeenCalled()
  })

  it('pays a test order, whatever free ticket its account holds, without counting them', async () => {
    const { markPaid, change, anotherFreeTicket } = inReview({ test: true, another: true })

    await markPaid()

    expect(anotherFreeTicket).not.toHaveBeenCalled()
    expect(change).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'paid' }),
    )
  })
})
