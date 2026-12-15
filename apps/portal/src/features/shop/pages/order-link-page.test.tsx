import { i18n } from '@lingui/core'
import { type LinkedOrder } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { linkClass } from '../../../shared/ui'
import { orderSeller } from './offer.fixture'
import { OrderLinkPage } from './order-link-page'

const api = vi.hoisted(() => ({ open: vi.fn(), renew: vi.fn(), draw: vi.fn() }))

vi.mock('../api/shop', () => ({ openOrderLink: api.open, renewOrderLink: api.renew }))
vi.mock('qrcode', () => ({ toDataURL: api.draw }))

const TOKEN = 'abcDEF_123-xyz456789012345678901234567890ab'
const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

const order = (changes: Partial<LinkedOrder> = {}): LinkedOrder => ({
  number: 'ABCDEFGHJK',
  status: 'paid',
  test: false,
  placedAt: '2027-05-01T10:00:00.000Z',
  convention: { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw' },
  edition: {
    slug: '2027',
    name: 'Convention A 2027',
    startsAt: '2027-06-01T08:00:00.000Z',
    endsAt: '2027-06-03T18:00:00.000Z',
  },
  lines: [
    {
      kind: 'ticket',
      name: 'Standard',
      variant: [],
      quantity: 1,
      amountMinor: 12000,
      handedOutAt: '2027-06-01T08:15:00.000Z',
    },
    {
      kind: 'merchandise',
      name: 'T-shirt',
      variant: ['M'],
      quantity: 2,
      amountMinor: 16000,
      handedOutAt: null,
    },
    {
      kind: 'discount',
      name: 'early10',
      variant: [],
      quantity: 1,
      amountMinor: -1200,
      handedOutAt: null,
    },
  ],
  totalMinor: 26800,
  currency: 'PLN',
  qrCode: CODE,
  pickupInformation: 'At the merchandise desk in hall A.\nEvery day from 10 to 18.',
  seller: orderSeller(),
  ...changes,
})

const view = (hash = `#${TOKEN}`) =>
  renderWithProviders(<OrderLinkPage />, { url: `/order${hash}`, path: '/order' })

// A section of the opened order: the wait draws the heading of its lines too, so the order's
// title comes first.
const section = async (name: string) => {
  await screen.findByRole('heading', { level: 1 })
  return within((await screen.findByRole('heading', { name, level: 2 })).closest('section')!)
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.open.mockReset().mockResolvedValue({ state: 'valid', order: order() })
  api.renew.mockReset().mockResolvedValue(undefined)
  api.draw.mockReset().mockResolvedValue('data:image/png;base64,QRCODE')
})

afterEach(cleanup)

describe('the page an order link opens while the order is read', () => {
  it('waits in one status, with blocks for the number and for the edition in the lead', () => {
    api.open.mockReturnValue(new Promise(() => {}))
    const { container } = view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    // The edition in the lead comes with the data: a hidden block in the lead's line, which no
    // role reaches.
    expect(container.querySelector('[data-slot=hero] p [data-slot=skeleton-lead]')).not.toBeNull()
  })

  // docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md: the order's shape, as the account's
  // own page of an order waits, without whom it is for, which a link never tells.
  it('draws the shape of the order, its labels and the heading of its lines for real', () => {
    api.open.mockReturnValue(new Promise(() => {}))
    const { container } = view()

    expect(screen.getByText('Status').tagName).toBe('DT')
    expect(screen.getByRole('heading', { name: 'What the order holds', level: 2 })).toBeDefined()
    expect(container.querySelector('[data-slot=skeleton-qr]')).not.toBeNull()
    expect(container.querySelector('[data-slot=skeleton-holder]')).toBeNull()
    expect(container.querySelector('[data-slot=skeleton-text]')).toBeNull()
  })
})

// docs/specs/0009-buyer-self-service.md, K2: the lines, the status, the QR code when it is paid
// and the edition's pick-up information. Nothing on it can be changed.
describe('the page an order link opens', () => {
  it('shows the order with its status, its QR code, its lines and where to pick up', async () => {
    view()

    expect(await screen.findByRole('heading', { name: 'Order ABCDEFGHJK', level: 1 })).toBeDefined()
    expect(api.open).toHaveBeenCalledWith(TOKEN)
    // The edition's link stands in the hero, on the paper: a link as any other of the page.
    const edition = screen.getByRole('link', { name: 'Convention A 2027' })
    expect(edition.closest('header')).not.toBeNull()
    expect(edition.getAttribute('href')).toBe('/convention-a/2027')
    expect(edition.className).toBe(linkClass)
    expect(screen.getByText('Paid')).toBeDefined()

    const code = await section('Your QR code')
    const picture = await code.findByRole('img', { name: 'QR code of the order ABCDEFGHJK' })
    expect(picture.getAttribute('src')).toBe('data:image/png;base64,QRCODE')
    expect(api.draw).toHaveBeenCalledWith(CODE, expect.any(Object))
    // The code itself, for a desk that types it by hand.
    expect(code.getByText(CODE)).toBeDefined()

    const lines = await section('What the order holds')
    expect(lines.getByRole('rowheader', { name: /^Standard/ })).toBeDefined()
    expect(lines.getByRole('rowheader', { name: /^2 × T-shirt \(M\)/ })).toBeDefined()
    expect(lines.getByRole('rowheader', { name: 'Discount code EARLY10' })).toBeDefined()
    const total = lines.getByRole('rowheader', { name: 'Total' }).closest('tr')!
    expect(within(total).getByText(/268[.,]00/)).toBeDefined()

    const pickUp = await section('Picking up merchandise')
    expect(pickUp.getByText(/At the merchandise desk in hall A/)).toBeDefined()
    // Nothing on the page changes the order.
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R1, R6 and R11.
  it('ends with the seller band of the order’s convention', async () => {
    view()

    const band = await screen.findByRole('complementary', { name: 'Seller' })
    expect(within(band).getByText('Seller Ltd')).toBeDefined()
    expect(within(band).getByRole('link', { name: 'shop@seller.test' })).toBeDefined()
    expect(within(band).getByRole('link', { name: 'Shop terms' }).getAttribute('href')).toMatch(
      /\/public\/tenants\/convention-a\/document-versions\/.+$/,
    )
  })

  it('names no seller of a test order', async () => {
    api.open.mockResolvedValue({ state: 'valid', order: order({ test: true, seller: null }) })
    view()

    expect(await screen.findByRole('heading', { name: 'Order ABCDEFGHJK', level: 1 })).toBeDefined()
    expect(screen.queryByRole('complementary', { name: 'Seller' })).toBeNull()
  })

  // docs/specs/0025-account-orders-across-conventions.md, Q9 with Q3 and Q6.
  it('tells beside each line of a paid order what was handed out and when', async () => {
    view()

    const lines = await section('What the order holds')
    const status = (name: RegExp) => lines.getByRole('rowheader', { name }).textContent
    // In the convention's time zone: 08:15 in UTC is 10:15 in Warsaw.
    expect(status(/^Standard/)).toMatch(/Entered .*10:15/)
    expect(status(/^2 × T-shirt/)).toMatch(/To pick up$/)
    expect(status(/^Discount code/)).toBe('Discount code EARLY10')
  })

  it('tells nothing handed out of a test order, nor of one that is not paid', async () => {
    for (const changes of [{ test: true }, { status: 'canceled' as const, qrCode: null }]) {
      api.open.mockResolvedValue({ state: 'valid', order: order(changes) })
      view()

      const lines = await section('What the order holds')
      expect(lines.getByRole('rowheader', { name: 'Standard' })).toBeDefined()
      expect(lines.queryByText(/To pick up|Picked up|Entered|Not used/)).toBeNull()
      cleanup()
    }
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, O3-O4.
  it('says of a test order that it is one', async () => {
    api.open.mockResolvedValue({ state: 'valid', order: order({ test: true }) })
    view()

    expect(
      await screen.findByText(
        'This is a test order, placed while the shop was in test mode. It admits nobody, and it goes when the test ends.',
      ),
    ).toBeDefined()
  })

  it('shows no QR code of an order that is not paid, and says what became of it', async () => {
    api.open.mockResolvedValue({
      state: 'valid',
      order: order({ status: 'canceled', qrCode: null, pickupInformation: null }),
    })
    view()

    expect(await screen.findByText('Canceled')).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'Your QR code' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Picking up merchandise' })).toBeNull()
    expect(api.draw).not.toHaveBeenCalled()
  })

  // K4: an expired link shows nothing of the order and offers a fresh one, and the answer is
  // the same whether a link was sent or not.
  it('offers to send a fresh link for one that expired, and says the same whatever came of it', async () => {
    api.open.mockResolvedValue({ state: 'expired' })
    view()

    expect(
      await screen.findByRole('heading', { name: 'This link has expired', level: 1 }),
    ).toBeDefined()
    expect(screen.queryByText(/ABCDEFGHJK/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Send a new link' }))

    await waitFor(() => expect(api.renew).toHaveBeenCalledWith(TOKEN))
    expect(
      await screen.findByText(
        'If this link belonged to an order, a new link is on its way to the email address of that order.',
      ),
    ).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Send a new link' })).toBeNull()
  })

  it('says it cannot open the order for a link nobody made, and for an address with no token', async () => {
    api.open.mockRejectedValue(new ORPCError('request.not-found', { status: 404 }))
    view()

    expect(
      await screen.findByRole('heading', { name: 'We cannot open this order', level: 1 }),
    ).toBeDefined()
    cleanup()
    api.open.mockClear()

    view('')

    expect(
      await screen.findByRole('heading', { name: 'We cannot open this order', level: 1 }),
    ).toBeDefined()
    expect(api.open).not.toHaveBeenCalled()
  })
})
