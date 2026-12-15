import { i18n } from '@lingui/core'
import { type MyOrder } from '@opos/contract'
import { cleanup, renderHook, screen, waitFor, within } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWrapper, renderWithProviders } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { useMyTicketPath } from '../hooks/use-my-orders'
import { MyOrders } from './my-orders'

const api = vi.hoisted(() => ({
  list: vi.fn(),
  draw: vi.fn(),
}))

vi.mock('../api/shop', () => ({
  myOrdersOptions: (slug: string) => ({
    queryKey: ['my-orders', slug],
    queryFn: () => api.list(slug) as Promise<MyOrder[]>,
  }),
}))
// Were a code drawn on the list, its picture would show.
vi.mock('qrcode', () => ({ toDataURL: api.draw }))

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
  seller: null,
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

const view = () =>
  renderWithProviders(<MyOrders tenantSlug="convention-a" timeZone="Europe/Warsaw" />)

const item = (number: string) => screen.findByRole('listitem', { name: `Order ${number}` })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  useSession.setState({ status: 'ready', account })
  for (const mock of Object.values(api)) mock.mockReset()
  api.list.mockResolvedValue([])
  api.draw.mockResolvedValue('data:image/png;base64,QRCODE')
})

afterEach(cleanup)

// docs/specs/0009-buyer-self-service.md, U1, and docs/specs/0025-account-orders-across-conventions.md,
// A9: a signed-in account sees, on a convention's page, a short list of its orders there, each
// opening its own page.
describe('the orders of an account on a convention’s page', () => {
  it('are asked for by nobody who is not signed in, and take no place when there are none', async () => {
    useSession.setState({ status: 'ready', account: null })
    const visitor = view()
    expect(visitor.container.textContent).toBe('')
    expect(api.list).not.toHaveBeenCalled()
    cleanup()

    useSession.setState({ status: 'ready', account })
    const buyer = view()
    await waitFor(() => expect(api.list).toHaveBeenCalledWith('convention-a'))
    expect(buyer.container.textContent).toBe('')
  })

  it('are listed in the order they come, each with its edition, its status and its total', async () => {
    api.list.mockResolvedValue([
      awaiting('NEWEST2222', 20),
      order('PAD2222222', {
        lines: [
          line('ticket', 'Standard', 12000),
          line('merchandise', 'T-shirt', 16000, { variant: ['M'], quantity: 2 }),
        ],
        totalMinor: 28000,
      }),
    ])
    view()

    expect(await screen.findByRole('heading', { name: 'My orders', level: 2 })).toBeDefined()
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('NEWEST2222'),
      expect.stringContaining('PAD2222222'),
    ])
    const paid = await item('PAD2222222')
    expect(within(paid).getByText('Paid')).toBeDefined()
    expect(within(paid).getByText(/Convention A 2027/)).toBeDefined()
    expect(within(paid).getByText(/Ada Lovelace/)).toBeDefined()
    expect(within(paid).getByText(/280/)).toBeDefined()
    expect(within(await item('NEWEST2222')).getByText('Awaiting payment')).toBeDefined()
  })

  // docs/specs/0025-account-orders-across-conventions.md, A9: a row of the list opens the order's
  // own page, which holds the rest.
  it('open each order on a page of its own, and hold nothing more of it', async () => {
    api.list.mockResolvedValue([
      order('PAD2222222', {
        lines: [line('ticket', 'Standard', 12000), line('merchandise', 'Mug', 3000)],
        qrCode: CODE,
        pickupInformation: 'At the merchandise desk in hall A.',
      }),
      awaiting('HELD222222', 20),
    ])
    view()

    for (const number of ['PAD2222222', 'HELD222222']) {
      const row = await item(number)
      const links = within(row).getAllByRole('link')
      expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
        [`Order ${number}`, `/account/orders/convention-a/order-${number}`],
      ])
      expect(within(row).queryByRole('button')).toBeNull()
      expect(within(row).queryByRole('rowheader')).toBeNull()
    }
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.queryByText(CODE)).toBeNull()
    expect(screen.queryByText(/merchandise desk/)).toBeNull()
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, O4.
  it('mark a test order', async () => {
    api.list.mockResolvedValue([order('TEST222222', { test: true }), order('REAL222222')])
    view()

    expect(within(await item('TEST222222')).getByText('Test order')).toBeDefined()
    expect(within(await item('REAL222222')).queryByText('Test order')).toBeNull()
  })

  // The day an order was placed, in the convention's time zone: 23:30 in UTC is the next day in
  // Warsaw.
  it('tell the day each order was placed where the convention is', async () => {
    api.list.mockResolvedValue([order('LATE222222', { placedAt: '2027-04-30T23:30:00.000Z' })])
    view()

    const row = within(await item('LATE222222')).getByText(/Convention A 2027/)
    expect(row.textContent).toBe('Convention A 2027, placed May 1, 2027, for Ada Lovelace')
  })

  // Nobody has to be named: an order with no name says its edition and its day alone.
  it('name the ticket holder of an order only when it has one', async () => {
    api.list.mockResolvedValue([order('NAMED22222'), order('NAMELESS22', { holderName: '' })])
    view()

    const named = within(await item('NAMED22222')).getByText(/Convention A 2027/)
    expect(named.textContent).toMatch(/, for Ada Lovelace$/)
    const nameless = within(await item('NAMELESS22')).getByText(/Convention A 2027/)
    expect(nameless.textContent).toMatch(/^Convention A 2027, placed [^,]+(, \d{4})?$/)
  })

  // docs/specs/0025-account-orders-across-conventions.md, Q5: the list says of an order whose
  // every line was handed out that it was, which its page tells line by line.
  it('say of an order whose every line was handed out that it was', async () => {
    const handed = { handedOutAt: '2027-06-01T08:15:00.000Z' }
    api.list.mockResolvedValue([
      order('DONE222222', {
        // What a discount code took off is never handed out, and waits for nothing.
        lines: [
          line('ticket', 'Standard', 12000, handed),
          line('merchandise', 'Mug', 3000, handed),
          line('discount', 'early10', -1200),
        ],
        qrCode: CODE,
      }),
      order('WAIT222222', {
        lines: [line('ticket', 'Standard', 12000, handed), line('merchandise', 'Mug', 3000)],
        qrCode: CODE,
      }),
      order('TEST222222', {
        lines: [line('ticket', 'Standard', 12000, handed)],
        qrCode: CODE,
        test: true,
      }),
    ])
    view()

    expect(within(await item('DONE222222')).getByText('Everything picked up')).toBeDefined()
    expect(within(await item('WAIT222222')).queryByText('Everything picked up')).toBeNull()
    expect(within(await item('TEST222222')).queryByText('Everything picked up')).toBeNull()
  })
})

// docs/specs/0025-account-orders-across-conventions.md, A13: an edition's page leads the account
// that bought a ticket there straight to the order that holds it.
describe('the way to an account’s ticket in an edition', () => {
  const pathOf = async (editionId: string | undefined) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(
      () => useMyTicketPath('convention-a', editionId),
      createWrapper({ client }),
    )
    // The answer settles once the orders are read: none before that tells nothing.
    await waitFor(() =>
      expect(client.getQueryState(['my-orders', 'convention-a'])?.status).toBe('success'),
    )
    return result.current
  }
  const other = { id: 'edition-2', slug: '2028', name: 'Convention A 2028' }

  it('leads to the newest paid order of the edition that holds a ticket', async () => {
    api.list.mockResolvedValue([
      order('MORE222222', { qrCode: CODE, lines: [line('merchandise', 'Mug', 3000)] }),
      order('OTHERED222', { qrCode: CODE, edition: other }),
      order('NEWT222222', { qrCode: CODE }),
      order('OLDT222222', { qrCode: CODE }),
    ])

    expect(await pathOf('edition-1')).toBe('/account/orders/convention-a/order-NEWT222222')
    expect(await pathOf('edition-2')).toBe('/account/orders/convention-a/order-OTHERED222')
  })

  it('leads nowhere without a ticket the account still holds there', async () => {
    api.list.mockResolvedValue([
      awaiting('HELD222222', 20),
      // Moved by an org to another email: it passed to another person with its code.
      order('MQVED22222', { qrCode: null, bought: null }),
      order('OTHERED222', { qrCode: CODE, edition: other }),
    ])

    expect(await pathOf('edition-1')).toBeUndefined()
    expect(await pathOf(undefined)).toBeUndefined()
  })

  it('asks nothing for a visitor', async () => {
    useSession.setState({ status: 'ready', account: null })
    const { result } = renderHook(
      () => useMyTicketPath('convention-a', 'edition-1'),
      createWrapper(),
    )

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(result.current).toBeUndefined()
    expect(api.list).not.toHaveBeenCalled()
  })
})
