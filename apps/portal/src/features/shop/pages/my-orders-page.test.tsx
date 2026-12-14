import { i18n } from '@lingui/core'
import { type MyOrder, type OrderEdition } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { MyOrdersPage } from './my-orders-page'

const api = vi.hoisted(() => ({
  editions: vi.fn(),
  list: vi.fn(),
}))

vi.mock('../api/shop', () => ({
  orderEditionsOptions: () => ({
    queryKey: ['order-editions'],
    queryFn: () => api.editions() as Promise<OrderEdition[]>,
  }),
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

const conventionA = { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw' }
const conventionB = { slug: 'convention-b', name: 'Convention B', timezone: 'Europe/Prague' }
const a2027: OrderEdition = {
  id: 'edition-a27',
  slug: '2027',
  name: 'Convention A 2027',
  tenant: conventionA,
}
const a2026: OrderEdition = {
  id: 'edition-a26',
  slug: '2026',
  name: 'Convention A 2026',
  tenant: conventionA,
}
const b2027: OrderEdition = {
  id: 'edition-b27',
  slug: '2027',
  name: 'Convention B 2027',
  tenant: conventionB,
}

const order = (number: string, edition: OrderEdition): MyOrder => ({
  id: `order-${number}`,
  number,
  status: 'paid',
  test: false,
  placedAt: '2027-05-01T10:00:00.000Z',
  holdEndsAt: null,
  payable: false,
  holderName: 'Ada Lovelace',
  edition: { id: edition.id, slug: edition.slug, name: edition.name },
  lines: [
    {
      kind: 'ticket',
      name: 'Standard',
      variant: [],
      quantity: 1,
      amountMinor: 12000,
      handedOutAt: null,
    },
  ],
  totalMinor: 12000,
  currency: 'PLN',
  bought: null,
  qrCode: null,
  pickupInformation: null,
  seller: null,
})

const view = () =>
  renderWithProviders(<MyOrdersPage />, { url: '/account/orders', path: '/account/orders' })

/** The group of an edition, by the heading that names it. */
const group = async (name: string) =>
  within((await screen.findByRole('heading', { name, level: 2 })).closest('section')!)

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  useSession.setState({ status: 'ready', account })
  for (const mock of Object.values(api)) mock.mockReset()
  api.editions.mockResolvedValue([])
  api.list.mockResolvedValue([])
})

afterEach(cleanup)

// docs/specs/0025-account-orders-across-conventions.md, A1-A8.
describe('the orders of an account in every convention', () => {
  // The portal's header leads to the account, and to these orders from anywhere.
  it('wait under their own heading, with no way back of their own', async () => {
    api.editions.mockReturnValue(new Promise(() => {}))
    view()

    expect(screen.getByRole('heading', { name: 'My orders', level: 1 })).toBeDefined()
    expect(screen.getByRole('status')).toBeDefined()
    expect(screen.queryByRole('link')).toBeNull()
    // The groups of editions are drawn while it is not known which they are.
    expect(document.querySelectorAll('[data-slot=skeleton-order-group]')).toHaveLength(2)
    expect(document.querySelector('[data-slot=skeleton-text]')).toBeNull()
    cleanup()

    api.editions.mockResolvedValue([])
    view()
    await screen.findByText(/You have no orders yet\./)
    expect(screen.queryByRole('link', { name: 'Your account' })).toBeNull()
  })

  it('stand in a group for each edition, in the order given, each with its own orders alone', async () => {
    api.editions.mockResolvedValue([b2027, a2027, a2026])
    api.list.mockImplementation((slug: string) =>
      Promise.resolve(
        slug === 'convention-a'
          ? [order('NEWA222222', a2027), order('OLDA222222', a2026)]
          : [order('BEEE222222', b2027)],
      ),
    )
    view()

    const b = await group('Convention B 2027')
    expect(await b.findByRole('listitem', { name: 'Order BEEE222222' })).toBeDefined()
    expect(b.getByRole('link', { name: 'Order BEEE222222' }).getAttribute('href')).toBe(
      '/account/orders/convention-b/order-BEEE222222',
    )
    expect(b.getByText('Convention B')).toBeDefined()
    expect(b.getByRole('link', { name: 'Convention B 2027' }).getAttribute('href')).toBe(
      '/convention-b/2027',
    )
    const newer = await group('Convention A 2027')
    expect(await newer.findByRole('listitem', { name: 'Order NEWA222222' })).toBeDefined()
    expect(newer.queryByRole('listitem', { name: 'Order OLDA222222' })).toBeNull()
    const older = await group('Convention A 2026')
    expect(await older.findByRole('listitem', { name: 'Order OLDA222222' })).toBeDefined()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Convention B 2027',
      'Convention A 2027',
      'Convention A 2026',
    ])
    // A convention is asked for its orders once, whatever the number of its editions here.
    expect(api.list.mock.calls).toEqual([['convention-b'], ['convention-a']])
  })

  it('draw a group’s rows while its convention’s orders are read, under its real heading', async () => {
    api.editions.mockResolvedValue([a2027])
    api.list.mockReturnValue(new Promise(() => {}))
    view()

    const a = (await screen.findByRole('heading', { name: 'Convention A 2027', level: 2 })).closest(
      'section',
    )!
    expect(within(a).getByText('Convention A')).toBeDefined()
    expect(a.querySelectorAll('[data-slot=skeleton-order]')).toHaveLength(2)
    expect(a.querySelector('[data-slot=skeleton-text]')).toBeNull()
  })

  // docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md: one wait, one status, however many
  // groups and conventions it fills.
  it('announce one wait while the groups of several conventions are read', async () => {
    api.editions.mockResolvedValue([b2027, a2027, a2026])
    api.list.mockReturnValue(new Promise(() => {}))
    view()

    await screen.findByRole('heading', { name: 'Convention B 2027', level: 2 })
    expect(document.querySelectorAll('[data-slot=skeleton-order]')).toHaveLength(6)
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('leave out an edition none of whose orders its convention answered', async () => {
    api.editions.mockResolvedValue([a2027, a2026])
    api.list.mockResolvedValue([order('NEWA222222', a2027)])
    view()

    expect(await screen.findByRole('listitem', { name: 'Order NEWA222222' })).toBeDefined()
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    expect(screen.queryByRole('heading', { name: 'Convention A 2026' })).toBeNull()
  })

  it('say there is none yet, and how an order comes here', async () => {
    view()

    // Two short paragraphs: that there is none, then how an order comes here.
    const none = await screen.findByText('You have no orders yet.')
    const how = screen.getByText(
      'Orders you place while signed in, or pay for with your account’s email address, show up here.',
    )
    expect(none.tagName).toBe('P')
    expect(how.tagName).toBe('P')
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(api.list).not.toHaveBeenCalled()
  })

  it('tell a failure to find where the orders are', async () => {
    api.editions.mockRejectedValue(new ORPCError('server.unavailable', { status: 503 }))
    view()

    expect(await screen.findByRole('alert')).toBeDefined()
    expect(api.list).not.toHaveBeenCalled()
  })

  it('keep the groups of the other conventions when one convention fails', async () => {
    api.editions.mockResolvedValue([a2027, b2027])
    api.list.mockImplementation((slug: string) =>
      slug === 'convention-a'
        ? Promise.reject(new ORPCError('server.unavailable', { status: 503 }))
        : Promise.resolve([order('BEEE222222', b2027)]),
    )
    view()

    expect(await (await group('Convention A 2027')).findByRole('alert')).toBeDefined()
    const b = await group('Convention B 2027')
    expect(await b.findByRole('listitem', { name: 'Order BEEE222222' })).toBeDefined()
  })
})
