import { i18n } from '@lingui/core'
import { type MyOrder } from '@opos/contract'
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWrapper } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { useMyOrders } from './use-my-orders'

const api = vi.hoisted(() => ({ list: vi.fn() }))

vi.mock('../api/shop', () => ({
  myOrdersOptions: (slug: string) => ({
    queryKey: ['my-orders', slug],
    queryFn: () => api.list(slug) as Promise<MyOrder[]>,
  }),
}))

const account = {
  id: 'account-1',
  email: 'jan@example.test',
  firstName: 'Jan',
  lastName: 'Kowal',
  publicName: null,
  locale: null,
  theme: null,
  mfaEnabled: false,
}

const order = (payable: boolean) => ({ id: 'order-1', payable }) as MyOrder

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  useSession.setState({ status: 'ready', account })
  api.list.mockReset()
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// A buyer back from the provider sees "Paid" by itself once the payment is confirmed: the orders
// are read again while one of them awaits its payment, and not otherwise.
describe('the orders of the signed-in account in a convention', () => {
  it('are read again every five seconds while one of them can still be paid', async () => {
    api.list.mockResolvedValue([order(true)])
    renderHook(() => useMyOrders('convention-a'), createWrapper())
    await vi.advanceTimersByTimeAsync(0)
    expect(api.list).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(5000)
    expect(api.list).toHaveBeenCalledTimes(2)
  })

  it('are not read again once none of them awaits its payment', async () => {
    api.list.mockResolvedValue([order(false)])
    renderHook(() => useMyOrders('convention-a'), createWrapper())
    await vi.advanceTimersByTimeAsync(0)

    await vi.advanceTimersByTimeAsync(15_000)
    expect(api.list).toHaveBeenCalledTimes(1)
  })
})
