import { describe, expect, it } from 'vitest'
import { type TenantContextService } from '../../common/als/tenant-context.service'
import { type NewOrder, OrdersRepository } from './orders.repository'

// An order's number is drawn at random and is the convention's alone: a number another order
// has already writes nothing, and another is drawn.

/** A repository whose inserts answer `answers` in turn: no row for a number that is taken. */
function repository(answers: { id: string }[][]) {
  const numbers: string[] = []
  const tx = {
    insert: () => ({
      values: (row: { number: string }) => {
        numbers.push(row.number)
        return {
          onConflictDoNothing: () => ({ returning: () => Promise.resolve(answers.shift() ?? []) }),
        }
      },
    }),
  }
  const context = { tx: () => tx } as unknown as TenantContextService
  return { orders: new OrdersRepository(context), numbers }
}

const order = { tenantId: 'tenant-1', editionId: 'edition-1' } as Omit<NewOrder, 'number'>

describe('the row of an order', () => {
  it('is written under the first number drawn that no other order has', async () => {
    const { orders, numbers } = repository([[], [], [{ id: 'order-1' }]])

    const written = await orders.write(order)

    expect(numbers).toHaveLength(3)
    expect(new Set(numbers).size).toBe(3)
    expect(written).toEqual({ id: 'order-1', number: numbers[2] })
  })

  it('is not written once five numbers drawn were all taken', async () => {
    const { orders, numbers } = repository([])

    await expect(orders.write(order)).rejects.toThrow('No free order number')

    expect(numbers).toHaveLength(5)
  })
})
