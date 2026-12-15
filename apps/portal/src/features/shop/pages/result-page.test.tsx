import { i18n } from '@lingui/core'
import { type OrderResult } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { orderSeller } from './offer.fixture'
import { ResultPage } from './result-page'

const api = vi.hoisted(() => ({ result: vi.fn(), start: vi.fn(), leave: vi.fn() }))

vi.mock('../api/shop', () => ({
  orderResultOptions: (slug: string, orderId: string, token: string) => ({
    queryKey: ['result', slug, orderId, token],
    queryFn: () => api.result(slug, orderId, token) as Promise<OrderResult>,
  }),
  startPaymentAttemptByToken: api.start,
}))
vi.mock('../model/leave', () => ({ leaveTo: api.leave }))

const MINUTE = 60_000
const result = (changes: Partial<OrderResult> = {}): OrderResult => ({
  number: 'ABCDEFGHJK',
  status: 'awaiting-payment',
  test: false,
  holdEndsAt: new Date(Date.now() + 20 * MINUTE).toISOString(),
  payable: true,
  failureReason: null,
  moneyWith: null,
  editionSlug: '2027',
  seller: orderSeller(),
  ...changes,
})

const view = () =>
  renderWithProviders(<ResultPage />, {
    url: '/convention-a/2027/shop/result/order-1',
    path: '/:tenantSlug/:editionSlug/shop/result/:orderId',
  })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  window.sessionStorage.clear()
  window.sessionStorage.setItem('opos-order-result:order-1', 'token-1')
  api.result.mockReset().mockResolvedValue(result())
  api.start.mockReset().mockResolvedValue({ redirectUrl: 'https://provider.test/pay/2' })
  api.leave.mockReset()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('ResultPage', () => {
  it('says "Paid" with the order’s number and that the QR code was emailed', async () => {
    api.result.mockResolvedValue(result({ status: 'paid', holdEndsAt: null, payable: false }))
    view()

    expect(await screen.findByRole('heading', { name: 'Paid', level: 1 })).toBeDefined()
    expect(screen.getByText('ABCDEFGHJK')).toBeDefined()
    expect(screen.getByText(/QR code.*email/i)).toBeDefined()
    expect(api.result).toHaveBeenCalledWith('convention-a', 'order-1', 'token-1')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R1, R9 and R11.
  it('ends with the seller band: the seller, the shop terms and the privacy policy', async () => {
    view()

    const band = await screen.findByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).getByText('1 Main St, 00-001 Warszawa')).toBeDefined()
    expect(within(band).getByRole('link', { name: 'Shop terms' }).getAttribute('href')).toMatch(
      /\/public\/tenants\/convention-a\/document-versions\/.+$/,
    )
    expect(within(band).getByRole('link', { name: 'Privacy policy' })).toBeDefined()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R1.
  it.each([
    ['Paid', result({ status: 'paid', holdEndsAt: null, payable: false })],
    ['Not paid yet', result()],
    ['The order expired', result({ status: 'expired', holdEndsAt: null, payable: false })],
    ['Your payment is under review', result({ status: 'needs-review', holdEndsAt: null })],
    ['Canceled', result({ status: 'canceled', holdEndsAt: null, payable: false })],
  ])('ends the page "%s" with the seller band', async (title, shown) => {
    api.result.mockResolvedValue(shown)
    view()

    expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeDefined()
    expect(screen.getByRole('complementary', { name: 'Seller' })).toBeDefined()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R6.
  it('names no seller of a test order', async () => {
    api.result.mockResolvedValue(result({ test: true, seller: null }))
    view()

    expect(await screen.findByRole('heading', { name: 'Not paid yet', level: 1 })).toBeDefined()
    expect(screen.queryByRole('complementary', { name: 'Seller' })).toBeNull()
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, O4.
  it('says of a test order that it is one', async () => {
    api.result.mockResolvedValue(
      result({ status: 'paid', holdEndsAt: null, payable: false, test: true }),
    )
    view()

    expect(await screen.findByRole('heading', { name: 'Paid', level: 1 })).toBeDefined()
    expect(
      screen.getByText(
        'This is a test order, placed while the shop was in test mode. It admits nobody, and it goes when the test ends.',
      ),
    ).toBeDefined()
  })

  // The buyer's return is never proof of payment: until the provider confirms, it is not paid.
  it('says "Not paid yet" before a confirmation, and offers another try within the hold', async () => {
    view()

    expect(await screen.findByRole('heading', { name: 'Not paid yet', level: 1 })).toBeDefined()
    expect(screen.getByText(/updates by itself/)).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    await waitFor(() => expect(api.leave).toHaveBeenCalledWith('https://provider.test/pay/2'))
    expect(api.start).toHaveBeenCalledWith('convention-a', 'order-1', 'token-1')
  })

  it.each([
    ['declined', 'The payment was declined.'],
    ['insufficient-funds', 'There was not enough money to pay.'],
    ['wrong-code', 'The code was wrong.'],
    ['timed-out', 'The payment took too long.'],
    ['canceled', 'The payment was canceled.'],
    ['failed', 'The payment failed.'],
  ] as const)('says why an attempt failed (%s), and offers another try', async (reason, text) => {
    api.result.mockResolvedValue(result({ failureReason: reason }))
    view()

    expect(await screen.findByText(text)).toBeDefined()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined()
  })

  it.each([
    [
      'an order whose hold ended',
      result({ holdEndsAt: new Date(Date.now() - MINUTE).toISOString(), payable: false }),
    ],
    ['an expired order', result({ status: 'expired', holdEndsAt: null, payable: false })],
  ])('says the order expired for %s, and links a new checkout', async (_, shown) => {
    api.result.mockResolvedValue(shown)
    view()

    expect(
      await screen.findByRole('heading', { name: 'The order expired', level: 1 }),
    ).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Start a new order' }).getAttribute('href')).toBe(
      '/convention-a/2027/shop',
    )
  })

  // The shop says whether another try would start, by its own clock: the device's may be off
  // by more than the hold, and would then offer a try that starts nothing, or hide one that does.
  it('offers another try by the shop’s word, with the device’s clock an hour ahead', async () => {
    const shown = result()
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60 * MINUTE })
    api.result.mockResolvedValue(shown)
    view()

    expect(await screen.findByRole('heading', { name: 'Not paid yet', level: 1 })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined()
  })

  it('says the order expired by the shop’s word, with the device’s clock an hour behind', async () => {
    const shown = result({
      holdEndsAt: new Date(Date.now() - MINUTE).toISOString(),
      payable: false,
    })
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - 60 * MINUTE })
    api.result.mockResolvedValue(shown)
    view()

    expect(
      await screen.findByRole('heading', { name: 'The order expired', level: 1 }),
    ).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('says of an order that needs review that the payment arrived and where the money is', async () => {
    api.result.mockResolvedValue(
      result({
        status: 'needs-review',
        holdEndsAt: null,
        payable: false,
        moneyWith: { en: 'The money is with the convention.', pl: 'Pieniądze są u konwentu.' },
      }),
    )
    view()

    expect(
      await screen.findByRole('heading', { name: 'Your payment is under review', level: 1 }),
    ).toBeDefined()
    expect(screen.getByText('The money is with the convention.')).toBeDefined()
    expect(screen.getByText(/will get in touch/)).toBeDefined()
  })

  it('checks the status again when another try finds the order paid meanwhile', async () => {
    api.start.mockRejectedValue(new ORPCError('order.already-paid', { status: 409 }))
    view()
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    api.result.mockResolvedValue(result({ status: 'paid', holdEndsAt: null, payable: false }))

    expect(await screen.findByRole('heading', { name: 'Paid', level: 1 })).toBeDefined()
    expect(api.leave).not.toHaveBeenCalled()
  })

  // The result page opens with the order's result token alone.
  it('shows nothing of an order in a tab that holds no token of it', async () => {
    window.sessionStorage.clear()
    view()

    expect(await screen.findByText(/cannot show this order/)).toBeDefined()
    expect(api.result).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Go to the shop' }).getAttribute('href')).toBe(
      '/convention-a/2027/shop',
    )
  })

  it('is an unknown address for a token that opens nothing', async () => {
    api.result.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    view()

    expect(await screen.findByText(/cannot show this order/)).toBeDefined()
  })
})
