import { expect, it, vi } from 'vitest'
import { type TenantContextService } from '../../common/als/tenant-context.service'
import { type MerchandiseRepository } from '../catalog/merchandise.repository'
import { ProductionNumbersService } from './production-numbers.service'

it('reads each grouped sales row once for the report, including when a variant has no sales', async () => {
  const variantId = vi.fn(() => 'shirt')
  const counts = [
    { status: 'paid', quantity: 2 },
    { status: 'paid-manual', quantity: 3 },
    { status: 'awaiting-payment', quantity: 4 },
    { status: 'needs-review', quantity: 1 },
  ].map((row) => ({
    ...row,
    get variantId() {
      return variantId()
    },
  }))
  const query = {
    from: () => query,
    where: () => query,
    innerJoin: () => query,
    groupBy: () => Promise.resolve(counts),
  }
  const tx = {
    select: vi
      .fn()
      .mockReturnValueOnce({ from: () => ({ where: () => [] }) })
      .mockReturnValue(query),
  }
  const items = {
    list: () =>
      Promise.resolve([
        {
          id: 'item',
          name: 'Shirt',
          axes: [],
          variants: ['shirt', 'unsold'].map((id) => ({ id, valueIds: [] })),
        },
      ]),
  }
  const service = new ProductionNumbersService(
    { tx: () => tx } as unknown as TenantContextService,
    items as unknown as MerchandiseRepository,
  )

  const report = await service.of('edition')

  expect(report.items[0]?.variants).toEqual([
    { variantId: 'shirt', labels: [], paid: 5, awaitingPayment: 4, needsReview: 1 },
    { variantId: 'unsold', labels: [], paid: 0, awaitingPayment: 0, needsReview: 0 },
  ])
  expect(variantId).toHaveBeenCalledTimes(counts.length)
})
