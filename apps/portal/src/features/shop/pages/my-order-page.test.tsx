import { i18n } from '@lingui/core'
import { type MyOrder, type PublicTenant } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { MyOrderPage } from './my-order-page'
import { orderSeller } from './offer.fixture'

const api = vi.hoisted(() => ({
  list: vi.fn(),
  convention: vi.fn(),
  payNow: vi.fn(),
  leave: vi.fn(),
  failure: vi.fn(),
  draw: vi.fn(),
}))

vi.mock('../api/shop', () => ({
  myOrdersOptions: (slug: string) => ({
    queryKey: ['my-orders', slug],
    queryFn: () => api.list(slug) as Promise<MyOrder[]>,
  }),
  conventionOptions: (slug: string) => ({
    queryKey: ['convention', slug],
    queryFn: () => api.convention(slug) as Promise<PublicTenant>,
  }),
  payNow: api.payNow,
}))
vi.mock('../model/leave', () => ({ leaveTo: api.leave }))
vi.mock('qrcode', () => ({ toDataURL: api.draw }))
vi.mock('../../../shared/lib/notify', () => ({ notifyFailure: api.failure }))

const MINUTE = 60_000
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
const conventionA: PublicTenant = {
  name: 'Convention A',
  defaultLocale: 'pl',
  timezone: 'Europe/Warsaw',
  logo: null,
  linkPreview: { description: null, image: null },
}

const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

const line = (
  kind: MyOrder['lines'][number]['kind'],
  name: string,
  amountMinor: number,
  changes: Partial<MyOrder['lines'][number]> = {},
): MyOrder['lines'][number] => ({
  kind,
  name,
  variant: [],
  quantity: 1,
  amountMinor,
  handedOutAt: null,
  ...changes,
})

const order = (number: string, changes: Partial<MyOrder> = {}): MyOrder => ({
  id: `order-${number}`,
  number,
  status: 'paid',
  test: false,
  placedAt: '2027-05-01T10:00:00.000Z',
  holdEndsAt: null,
  payable: false,
  holderName: 'Ada Lovelace',
  edition: { id: 'edition-1', slug: '2027', name: 'Convention A 2027' },
  lines: [line('ticket', 'Standard', 12000)],
  totalMinor: 12000,
  currency: 'PLN',
  bought: { ticketTypeId: 'standard', addOnIds: [], itemIds: [] },
  qrCode: null,
  pickupInformation: null,
  seller: orderSeller(),
  ...changes,
})
const awaiting = (number: string, minutesLeft: number) =>
  order(number, {
    status: 'awaiting-payment',
    holdEndsAt: new Date(Date.now() + minutesLeft * MINUTE).toISOString(),
    // The shop's own word on whether "Pay now" would start an attempt.
    payable: minutesLeft > 0,
    bought: null,
  })

const PATH = '/account/orders/:tenantSlug/:orderId'
const view = (number: string, tenantSlug = 'convention-a') =>
  renderWithProviders(<MyOrderPage />, {
    url: `/account/orders/${tenantSlug}/order-${number}`,
    path: PATH,
  })
const heading = (number: string) =>
  screen.findByRole('heading', { name: `Order ${number}`, level: 1 })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  useSession.setState({ status: 'ready', account })
  for (const mock of Object.values(api)) mock.mockReset()
  api.list.mockResolvedValue([])
  api.convention.mockResolvedValue(conventionA)
  api.payNow.mockResolvedValue({ redirectUrl: 'https://provider.test/pay/7' })
  api.draw.mockResolvedValue('data:image/png;base64,QRCODE')
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// docs/specs/0025-account-orders-across-conventions.md, A9-A11: an order of the account opens
// on a page of its own, read from its convention's list of the account's orders.
describe('the page of an account’s order', () => {
  it('is named by the order, leads back to the orders and to its edition, and tells its status', async () => {
    api.list.mockResolvedValue([order('OTHER22222'), order('PAD2222222')])
    view('PAD2222222')

    expect(await heading('PAD2222222')).toBeDefined()
    expect(api.list).toHaveBeenCalledWith('convention-a')
    expect(screen.getByRole('link', { name: 'My orders' }).getAttribute('href')).toBe(
      '/account/orders',
    )
    expect(screen.getByRole('link', { name: 'Convention A 2027' }).getAttribute('href')).toBe(
      '/convention-a/2027',
    )
    expect(screen.getByText('Paid')).toBeDefined()
    expect(screen.getByText('Ada Lovelace')).toBeDefined()
    expect(screen.getByRole('rowheader', { name: /^Standard/ })).toBeDefined()

    expect(screen.queryByText(/OTHER22222/)).toBeNull()
    await waitFor(() => expect(document.title).toMatch(/^Order PAD2222222/))
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R1, R6 and R11.
  it('ends with the seller band of its convention, and none for a test order', async () => {
    api.list.mockResolvedValue([
      order('SOLD222222'),
      order('TEST222222', { test: true, seller: null }),
    ])
    view('SOLD222222')

    await heading('SOLD222222')
    const band = screen.getByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).getByRole('link', { name: 'Privacy policy' })).toBeDefined()

    cleanup()
    view('TEST222222')
    await heading('TEST222222')
    expect(screen.queryByRole('complementary', { name: 'Seller' })).toBeNull()
  })

  // The day it was placed, in the convention's time zone: 23:30 in UTC is the next day in Warsaw.
  it('tells the day it was placed where the convention is', async () => {
    api.list.mockResolvedValue([order('LATE222222', { placedAt: '2027-04-30T23:30:00.000Z' })])
    view('LATE222222')
    await heading('LATE222222')

    expect(screen.getByText('Placed').nextElementSibling?.textContent).toBe('May 1, 2027')
  })

  it('names nobody when the order has no name', async () => {
    api.list.mockResolvedValue([order('NAMELESS22', { holderName: '' })])
    view('NAMELESS22')

    await heading('NAMELESS22')
    expect(screen.queryByText('For')).toBeNull()
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, O4.
  it('says that a test order is one', async () => {
    api.list.mockResolvedValue([order('TEST222222', { test: true })])
    view('TEST222222')

    expect(await screen.findByText(/This is a test order/)).toBeDefined()
  })

  it('waits for the order in its shape, the way back drawn for real', () => {
    api.list.mockReturnValue(new Promise(() => {}))
    view('PAD2222222')
    expect(screen.getByRole('status')).toBeDefined()
    // The way back is known before the order, and drawn for real; the rest takes its shape.
    expect(screen.getByRole('link', { name: 'My orders' }).getAttribute('href')).toBe(
      '/account/orders',
    )
    expect(document.querySelector('[data-slot=hero] [data-slot=skeleton-action]')).not.toBeNull()
    expect(document.querySelector('[data-slot=skeleton-qr]')).not.toBeNull()
    expect(document.querySelector('[data-slot=skeleton-text]')).toBeNull()
    // The labels of its details and the heading of its lines are known, and drawn for real.
    expect(screen.getByText('Status').tagName).toBe('DT')
    expect(screen.getByText('Placed').tagName).toBe('DT')
    expect(screen.getByRole('heading', { name: 'What the order holds', level: 2 })).toBeDefined()
    expect(document.querySelector('[data-slot=skeleton-holder]')).not.toBeNull()
  })

  it('tells a failure to read the order', async () => {
    api.list.mockRejectedValue(new ORPCError('server.unavailable', { status: 503 }))
    view('PAD2222222')
    expect(await screen.findByRole('alert')).toBeDefined()
  })

  it('finds nothing at an order the account does not hold, nor in a convention there is not', async () => {
    api.list.mockResolvedValue([order('PAD2222222')])
    view('NOTMINE222')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined()
    cleanup()

    api.list.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    api.convention.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    view('PAD2222222', 'nowhere')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined()
  })
})

// docs/specs/0009-buyer-self-service.md, U2-U3: what the account can do with its order, now on
// the order's own page.
describe('what an account’s order offers on its page', () => {
  // docs/specs/0025-account-orders-across-conventions.md, A12: the page holds the QR code, and
  // nothing sends the order's confirmation again.
  it('offers a paid order more for the same ticket, and no way to have its QR code sent again', async () => {
    api.list.mockResolvedValue([order('PAD2222222', { qrCode: CODE })])
    view('PAD2222222')
    await heading('PAD2222222')

    expect(screen.getByRole('link', { name: 'Buy more' }).getAttribute('href')).toBe(
      '/convention-a/2027/shop/checkout?extends=order-PAD2222222',
    )
    expect(screen.queryByRole('button')).toBeNull()
  })

  // An order an org moved to another email passed to another person: the account it stays on
  // adds nothing to it.
  it('offers no "Buy more" for a paid order an org moved to another email', async () => {
    api.list.mockResolvedValue([order('MQVED22222', { bought: null })])
    view('MQVED22222')
    await heading('MQVED22222')

    expect(screen.getByText('Paid')).toBeDefined()
    expect(screen.queryByRole('link', { name: 'Buy more' })).toBeNull()
  })

  it('offers "Pay now" within the hold alone, and sends the buyer to the provider', async () => {
    api.list.mockResolvedValue([awaiting('HELD222222', 20), awaiting('LATE222222', -5)])
    view('LATE222222')
    await heading('LATE222222')
    expect(screen.queryByRole('button', { name: 'Pay now' })).toBeNull()
    expect(screen.getByText(/The time to pay for this order has ended/)).toBeDefined()
    cleanup()

    view('HELD222222')
    await heading('HELD222222')
    expect(screen.queryByRole('link', { name: 'Buy more' })).toBeNull()
    expect(screen.queryByText(/The time to pay for this order has ended/)).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay now' }))

    await waitFor(() => expect(api.leave).toHaveBeenCalledWith('https://provider.test/pay/7'))
    expect(api.payNow).toHaveBeenCalledWith('convention-a', 'edition-1', 'order-HELD222222')
  })

  // The shop says whether "Pay now" would start an attempt, by its own clock: the device's may
  // be off by more than the hold.
  it.each([
    ['ahead', 60],
    ['behind', -60],
  ])('offers "Pay now" by the shop’s word, with the device’s clock an hour %s', async (_, skew) => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + skew * MINUTE })
    api.list.mockResolvedValue([awaiting('HELD222222', 20)])
    view('HELD222222')

    expect(await screen.findByRole('button', { name: 'Pay now' })).toBeDefined()
  })

  it.each(['order.already-paid', 'order.hold-ended'])(
    'reads the order again when "Pay now" finds it changed meanwhile (%s)',
    async (code) => {
      api.list.mockResolvedValue([awaiting('HELD222222', 20)])
      api.payNow.mockRejectedValue(new ORPCError(code, { status: 409 }))
      view('HELD222222')

      await userEvent.setup().click(await screen.findByRole('button', { name: 'Pay now' }))

      await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
      expect(api.leave).not.toHaveBeenCalled()
      expect(api.failure).not.toHaveBeenCalled()
    },
  )

  it('tells any other failure of "Pay now" and reads nothing again', async () => {
    api.list.mockResolvedValue([awaiting('HELD222222', 20)])
    const failure = new ORPCError('server.unavailable', { status: 503 })
    api.payNow.mockRejectedValue(failure)
    view('HELD222222')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Pay now' }))

    await waitFor(() => expect(api.failure).toHaveBeenCalledWith(failure))
    expect(api.list).toHaveBeenCalledTimes(1)
    expect(api.leave).not.toHaveBeenCalled()
  })

  it('offers nothing for an order that expired or was canceled', async () => {
    api.list.mockResolvedValue([order('GQNE222222', { status: 'expired', bought: null })])
    view('GQNE222222')
    await heading('GQNE222222')

    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Buy more' })).toBeNull()
  })
})

// docs/specs/0025-account-orders-across-conventions.md, Q1-Q8: an order the account still holds
// shows its QR code, what was handed out of it and where to pick up what was not.
describe('the QR code and the hand-outs of an account’s order', () => {
  it('shows the QR code of the order', async () => {
    api.list.mockResolvedValue([order('PAD2222222', { qrCode: CODE })])
    view('PAD2222222')

    const picture = await screen.findByRole('img', { name: 'QR code of the order PAD2222222' })
    expect(picture.getAttribute('src')).toBe('data:image/png;base64,QRCODE')
    expect(screen.getByText(CODE)).toBeDefined()
    expect(api.draw).toHaveBeenCalledWith(CODE, expect.anything())
  })

  // An order bought with "Buy more" carries the code of the order it adds to: the code names
  // each order it carries.
  it('names, under the QR code, every order of the account that carries it', async () => {
    api.list.mockResolvedValue([
      order('MQRE222222', { qrCode: CODE }),
      order('FRIEND2222', { qrCode: 'ZYXWVUTSRQPONMLKJIHGFEDCBA765432' }),
      order('PAD2222222', { qrCode: CODE }),
    ])
    view('PAD2222222')

    const code = await screen.findByRole('figure', {
      name: 'QR code of the orders MQRE222222 and PAD2222222',
    })
    expect(within(code).getByRole('img').getAttribute('alt')).toBe(
      'QR code of the orders MQRE222222 and PAD2222222',
    )
    expect(screen.getAllByRole('img')).toHaveLength(1)
  })

  it('shows no QR code of an order without one: unpaid, canceled or moved away', async () => {
    api.list.mockResolvedValue([awaiting('HELD222222', 20)])
    view('HELD222222')
    await heading('HELD222222')

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.queryByText(/To pick up|Picked up|Entered|Not used/)).toBeNull()
  })

  it('tells beside each line what was handed out and when, apart from what is still to pick up', async () => {
    api.list.mockResolvedValue([
      order('PAD2222222', {
        lines: [
          line('ticket', 'Standard', 12000, { handedOutAt: '2027-06-01T08:15:00.000Z' }),
          line('add_on', 'Workshop', 4000),
          line('merchandise', 'Mug', 3000, { handedOutAt: '2027-06-01T09:30:00.000Z' }),
          line('merchandise', 'T-shirt', 8000, { variant: ['M'] }),
          line('discount', 'early10', -1200),
        ],
        totalMinor: 25800,
        qrCode: CODE,
      }),
    ])
    view('PAD2222222')
    await heading('PAD2222222')
    const status = (name: string) =>
      screen.getByRole('rowheader', { name: new RegExp(`^${name}`) }).textContent

    // In the convention's time zone: 08:15 in UTC is 10:15 in Warsaw.
    expect(status('Standard')).toMatch(/Entered .*10:15/)
    expect(status('Mug')).toMatch(/Picked up .*11:30/)
    expect(status('Workshop')).toMatch(/To pick up$/)
    expect(status('T-shirt')).toMatch(/To pick up$/)
    expect(status('Discount code EARLY10')).not.toMatch(/pick up|Picked|Entered/)
    expect(screen.queryByText('Everything picked up')).toBeNull()
  })

  // Q3: what a discount code took off is never handed out, so it waits for nothing.
  it('says of an order handed out whole that everything was picked up', async () => {
    const at = '2027-06-01T08:15:00.000Z'
    api.list.mockResolvedValue([
      order('DONE222222', {
        lines: [
          line('ticket', 'Standard', 12000, { handedOutAt: at }),
          line('merchandise', 'Mug', 3000, { handedOutAt: at }),
          line('discount', 'early10', -1200),
        ],
        totalMinor: 13800,
        qrCode: CODE,
      }),
    ])
    view('DONE222222')
    await heading('DONE222222')

    expect(screen.getByText('Everything picked up')).toBeDefined()
  })

  it('tells nothing handed out of a test order, which admits nobody', async () => {
    api.list.mockResolvedValue([order('TEST222222', { test: true, qrCode: CODE })])
    view('TEST222222')
    await heading('TEST222222')

    expect(screen.queryByText(/To pick up|Picked up|Entered|Not used/)).toBeNull()
  })

  it('tells where to pick up merchandise while an item waits, and nothing of it otherwise', async () => {
    const pickup = 'At the merchandise desk in hall A.'
    api.list.mockResolvedValue([
      order('PAD2222222', {
        lines: [line('ticket', 'Standard', 12000), line('merchandise', 'Mug', 3000)],
        qrCode: CODE,
        pickupInformation: pickup,
      }),
      order('NONE222222', { qrCode: CODE }),
    ])
    view('PAD2222222')
    expect(await screen.findByRole('heading', { name: 'Picking up merchandise' })).toBeDefined()
    expect(screen.getByText(pickup)).toBeDefined()
    cleanup()

    view('NONE222222')
    await heading('NONE222222')
    expect(screen.queryByRole('heading', { name: 'Picking up merchandise' })).toBeNull()
  })
})
