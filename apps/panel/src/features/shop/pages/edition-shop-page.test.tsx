import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { QueryClient } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { EditionShopPage } from './edition-shop-page'

const state = vi.hoisted<Partial<Levels>>(() => ({ tickets: 'none', shop: 'none' }))
const read = vi.hoisted(() => vi.fn())
const update = vi.hoisted(() => vi.fn())
const open = vi.hoisted(() => vi.fn())
const close = vi.hoisted(() => vi.fn())
const startTesting = vi.hoisted(() => vi.fn())
const endTesting = vi.hoisted(() => vi.fn())

// The preview of the shop's link has tests of its own.
vi.mock('../../link-previews', () => ({ LinkPreviewEditor: () => null }))
// The verification link has tests of its own.
vi.mock('../components/verification-link-section', () => ({
  VerificationLinkSection: ({ shopOpen, canWrite }: { shopOpen: boolean; canWrite: boolean }) => (
    <p>{`Verification link: shop ${shopOpen ? 'open' : 'closed'}, ${canWrite ? 'write' : 'read'}`}</p>
  ),
}))
vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({ access: state }),
)
vi.mock('../../editions', () => ({
  useEditionBySlug: (slug: string | undefined) => ({
    isPending: false,
    isError: false,
    error: null,
    edition:
      slug === '2026' ? { id: 'edition-2026', slug: '2026', name: 'Edition 2026' } : undefined,
  }),
}))
vi.mock('../api/shop', () => ({
  editionShopOptions: (_: unknown, editionId: string) => ({
    queryKey: ['shop', 'edition', editionId],
    queryFn: read,
  }),
  updateEditionShopOptions: () => ({ mutationFn: update }),
  openShopOptions: () => ({ mutationFn: open }),
  closeShopOptions: () => ({ mutationFn: close }),
  startTestingOptions: () => ({ mutationFn: startTesting }),
  endTestingOptions: () => ({ mutationFn: endTesting }),
  ordersKey: () => ['orders'],
  shopKey: () => ['shop'],
  verificationLinkOptions: (_: unknown, editionId: string) => ({
    queryKey: ['shop', 'verification-link', editionId],
    queryFn: vi.fn(),
  }),
}))

const met = {
  'provider-account': true,
  'seller-details': true,
  'shop-terms': true,
  'privacy-policy': true,
}
const closed = {
  open: false,
  openedAt: null,
  testing: false,
  testingSince: null,
  testAccountReady: true,
  testOrders: 0,
  salesClosedMessage: null,
  openingHours: null,
  reminderDaysBefore: null,
  reminderDueAt: null,
  reminderSentAt: null,
  conditions: met,
}
const opened = { ...closed, open: true, openedAt: '2027-06-01T08:00:00.000Z' }
const testing = {
  ...closed,
  testing: true,
  testingSince: '2027-05-01T08:00:00.000Z',
  testOrders: 2,
}

const view = (
  path = '/convention-a/editions/2026/shop',
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) =>
  renderWithProviders(<EditionShopPage />, {
    url: path,
    path: '/:tenantSlug/editions/:editionSlug/shop',
    client,
  })

/** The conditions as the page lists them: what each asks for, and whether it holds. */
const conditions = () =>
  within(screen.getByRole('list', { name: 'What opening the shop needs' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.tickets = 'none'
  state.shop = 'none'
  read.mockReset().mockResolvedValue(closed)
  update
    .mockReset()
    .mockImplementation(({ body }: { body: object }) => Promise.resolve({ ...closed, ...body }))
  open.mockReset().mockResolvedValue(opened)
  close.mockReset().mockResolvedValue(closed)
  startTesting.mockReset().mockResolvedValue(testing)
  endTesting.mockReset().mockResolvedValue(closed)
})

afterEach(cleanup)

describe('EditionShopPage', () => {
  it('is closed to a member without the tickets of the edition, and asks the API nothing', () => {
    state.shop = 'write'
    view()

    expect(screen.getByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(read).not.toHaveBeenCalled()
  })

  it('holds the verification link beside the opening, with the shop and the access it was given', async () => {
    state.tickets = 'read'
    view()
    expect(await screen.findByText('Verification link: shop closed, read')).toBeDefined()

    cleanup()
    state.tickets = 'write'
    read.mockResolvedValue(opened)
    view()
    expect(await screen.findByText('Verification link: shop open, write')).toBeDefined()
  })

  it('names itself, and shows each condition of opening as met or missing', async () => {
    state.tickets = 'write'
    read.mockResolvedValue({
      ...closed,
      conditions: { ...met, 'provider-account': false, 'privacy-policy': false },
    })
    view()

    expect(await screen.findByText('The shop is closed: nothing can be ordered.')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Shop', level: 1 })).toBeDefined()
    expect(document.title).toBe('Shop · Edition 2026 · OPOS panel')
    expect(conditions()).toEqual([
      'The convention’s payment provider account is connected and ready to sell.Missing',
      'The seller’s details of the convention are complete.Met',
      'The shop terms have a published version.Met',
      'The privacy policy has a published version.Missing',
    ])
  })

  it('leads to where each condition is set, the convention settings only for who reads the shop', async () => {
    state.tickets = 'write'
    view()
    await screen.findByText('The shop is closed: nothing can be ordered.')

    expect(screen.getByRole('link', { name: 'Documents and consents' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/documents',
    )
    expect(screen.queryByRole('link', { name: 'Shop settings of the convention' })).toBeNull()
    cleanup()

    state.shop = 'read'
    view()
    await screen.findByText('The shop is closed: nothing can be ordered.')
    expect(
      screen.getByRole('link', { name: 'Shop settings of the convention' }).getAttribute('href'),
    ).toBe('/convention-a/settings/shop')
  })

  it('ends on the payment provider: set for the whole convention, where who reads the shop is led', async () => {
    state.tickets = 'write'
    view()
    await screen.findByText('The shop is closed: nothing can be ordered.')

    const sections = screen.getAllByRole('heading', { level: 2 })
    expect(sections.at(-1)!.textContent).toBe('Payment provider')
    const provider = within(sections.at(-1)!.closest('section')!)
    expect(
      provider.getByText('The convention’s payment provider account is connected.'),
    ).toBeDefined()
    expect(
      provider.getByText('Every edition of the convention shares the same payment provider.'),
    ).toBeDefined()
    expect(provider.getByText('An organizer who holds the shop permission sets it.')).toBeDefined()
    expect(provider.queryByRole('link')).toBeNull()
    cleanup()

    state.shop = 'read'
    read.mockResolvedValue({ ...closed, conditions: { ...met, 'provider-account': false } })
    view()
    await screen.findByText('The shop is closed: nothing can be ordered.')
    const section = within(
      screen.getByRole('heading', { name: 'Payment provider', level: 2 }).closest('section')!,
    )
    expect(
      section.getByText('The convention has no payment provider account connected yet.'),
    ).toBeDefined()
    expect(
      section.getByRole('link', { name: 'Payment provider settings' }).getAttribute('href'),
    ).toBe('/convention-a/settings/shop')
  })

  // docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, N1.
  it('leads to the shop in the portal, where its orgs see it before it opens', async () => {
    state.tickets = 'read'
    view()

    const link = await screen.findByRole('link', { name: /View the shop in the portal/ })
    expect(link.getAttribute('href')).toBe('http://opos.localhost:5174/convention-a/2026/shop')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(
      screen.getByText(/Before the shop opens, only the organizers see its offer in the portal/),
    ).toBeDefined()
  })

  it('opens the shop, and says since when it is open', async () => {
    state.tickets = 'write'
    view()
    await screen.findByText('The shop is closed: nothing can be ordered.')

    fireEvent.click(screen.getByRole('button', { name: 'Open the shop' }))

    expect(
      await screen.findByText(/The shop has been open since at 2027-06-01T08:00:00.000Z/),
    ).toBeDefined()
    expect(open.mock.calls[0]?.[0]).toEqual({ params: { editionId: 'edition-2026' } })
    expect(screen.queryByRole('button', { name: 'Open the shop' })).toBeNull()
  })

  // Opening ends the shop's verification link on the server: the status of the link, read before,
  // would still say that it opens when the shop is closed again.
  it('reads the status of the verification link again once the shop opens', async () => {
    state.tickets = 'write'
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const key = ['shop', 'verification-link', 'edition-2026']
    client.setQueryData(key, { opens: true })
    view('/convention-a/editions/2026/shop', client)
    await screen.findByText('The shop is closed: nothing can be ordered.')

    fireEvent.click(screen.getByRole('button', { name: 'Open the shop' }))

    await screen.findByText(/The shop has been open since/)
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  })

  it('says which conditions a refused opening names, and reads them again', async () => {
    state.tickets = 'write'
    open.mockRejectedValue(
      new ORPCError('shop.not-ready', {
        status: 409,
        data: { 'seller-details': 'missing', 'shop-terms': 'missing' },
      }),
    )
    view()
    await screen.findByText('The shop is closed: nothing can be ordered.')
    read.mockResolvedValue({
      ...closed,
      conditions: { ...met, 'seller-details': false, 'shop-terms': false },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Open the shop' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('The shop was not opened')
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'The seller’s details of the convention are complete.',
      'The shop terms have a published version.',
    ])
    await vi.waitFor(() => expect(conditions()[1]).toMatch(/Missing$/))
  })

  it('closes an open shop, with nothing to confirm: it opens again here', async () => {
    state.tickets = 'write'
    read.mockResolvedValue(opened)
    view()
    await screen.findByText(/The shop has been open since/)

    fireEvent.click(screen.getByRole('button', { name: 'Close the shop' }))

    expect(await screen.findByText('The shop is closed: nothing can be ordered.')).toBeDefined()
    expect(close.mock.calls[0]?.[0]).toEqual({ params: { editionId: 'edition-2026' } })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, S1-S3.
  describe('test mode', () => {
    const shown = () => screen.findByRole('heading', { name: 'Test mode', level: 2 })
    const testMode = () =>
      within(screen.getByRole('heading', { name: 'Test mode', level: 2 }).closest('section')!)

    it('starts testing a closed shop, and says since when and what it lets the organizers do', async () => {
      state.tickets = 'write'
      view()
      await shown()
      expect(await testMode().findByText(/The shop is not in test mode/)).toBeDefined()

      fireEvent.click(testMode().getByRole('button', { name: 'Start a test' }))

      expect(
        await testMode().findByText(
          /The shop has been in test mode since at 2027-05-01T08:00:00.000Z/,
        ),
      ).toBeDefined()
      expect(startTesting.mock.calls[0]?.[0]).toEqual({ params: { editionId: 'edition-2026' } })
      expect(testMode().getByText(/2 test orders/)).toBeDefined()
      expect(screen.queryByRole('button', { name: 'Start a test' })).toBeNull()
    })

    it('waits for the test account to be ready, and leads to it who reads the shop', async () => {
      state.tickets = 'write'
      state.shop = 'read'
      read.mockResolvedValue({ ...closed, testAccountReady: false })
      view()
      await shown()

      expect(
        await testMode().findByText(/The convention’s test account is not ready to sell yet/),
      ).toBeDefined()
      expect(
        testMode().getByRole('button', { name: 'Start a test' }).hasAttribute('disabled'),
      ).toBe(true)
      expect(
        testMode()
          .getByRole('link', { name: 'Shop settings of the convention' })
          .getAttribute('href'),
      ).toBe('/convention-a/settings/shop')
    })

    it('ends a test in a modal that names how many test orders go', async () => {
      state.tickets = 'write'
      read.mockResolvedValue(testing)
      view()
      await shown()
      await testMode().findByText(/The shop has been in test mode since/)

      fireEvent.click(testMode().getByRole('button', { name: 'End the test' }))
      const dialog = screen.getByRole('alertdialog', {
        name: 'End the test and delete 2 test orders?',
      })
      expect(dialog.textContent).toContain('This action cannot be undone.')
      expect(endTesting).not.toHaveBeenCalled()
      fireEvent.click(within(dialog).getByRole('button', { name: 'End the test' }))

      expect(await screen.findByText(/The shop is not in test mode/)).toBeDefined()
      expect(endTesting.mock.calls[0]?.[0]).toEqual({ params: { editionId: 'edition-2026' } })
    })

    it('ends a test that holds no test order with nothing to ask: a new one starts here', async () => {
      state.tickets = 'write'
      read.mockResolvedValue({ ...testing, testOrders: 0 })
      view()
      await shown()
      await testMode().findByText(/The shop has been in test mode since/)

      fireEvent.click(testMode().getByRole('button', { name: 'End the test' }))

      await vi.waitFor(() => expect(endTesting).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('alertdialog')).toBeNull()
    })

    it('opens a testing shop in a modal that names how many test orders go', async () => {
      state.tickets = 'write'
      read.mockResolvedValue(testing)
      view()
      await shown()
      await testMode().findByText(/The shop has been in test mode since/)

      fireEvent.click(screen.getByRole('button', { name: 'Open the shop' }))
      const dialog = screen.getByRole('alertdialog', {
        name: 'Open the shop and delete 2 test orders?',
      })
      expect(open).not.toHaveBeenCalled()
      fireEvent.click(within(dialog).getByRole('button', { name: 'Open the shop' }))

      expect(await screen.findByText(/The shop has been open since/)).toBeDefined()
      expect(open).toHaveBeenCalledTimes(1)
    })

    // The orders a test held are gone: no list of them shows them from what it read before.
    it.each([
      ['End the test', 'End the test'],
      ['Open the shop', 'Open the shop'],
    ])('reads the orders anew once %s deletes the test orders', async (press, confirm) => {
      state.tickets = 'write'
      read.mockResolvedValue(testing)
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const invalidated = vi.spyOn(client, 'invalidateQueries')
      view(undefined, client)
      await shown()

      fireEvent.click(screen.getByRole('button', { name: press }))
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: confirm }),
      )

      await vi.waitFor(() => expect(invalidated).toHaveBeenCalledWith({ queryKey: ['orders'] }))
    })

    it('offers no test of an open shop, nor to who only reads the tickets', async () => {
      state.tickets = 'write'
      read.mockResolvedValue(opened)
      const { unmount } = view()
      await shown()
      expect(await testMode().findByText(/Close the shop to test it/)).toBeDefined()
      expect(testMode().queryByRole('button')).toBeNull()

      unmount()
      state.tickets = 'read'
      read.mockResolvedValue(closed)
      view()
      await shown()
      await testMode().findByText(/The shop is not in test mode/)
      expect(testMode().queryByRole('button')).toBeNull()
    })
  })

  it('saves the message of a shop with nothing on sale, and clears it with an empty field', async () => {
    state.tickets = 'write'
    view()
    await screen.findByText('The shop is closed: nothing can be ordered.')
    const field = () => screen.getByLabelText<HTMLTextAreaElement>('Message of a closed shop')

    fireEvent.change(field(), { target: { value: ' Tickets return in spring. ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the message' }))
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { salesClosedMessage: 'Tickets return in spring.' },
    })

    // The saved message fills the form anew.
    await waitFor(() => expect(field().value).toBe('Tickets return in spring.'))
    fireEvent.change(field(), { target: { value: ' ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the message' }))
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2))
    expect(update.mock.calls[1]?.[0]).toMatchObject({ body: { salesClosedMessage: null } })
  })

  it('fills its forms with what the edition holds by now, and saves only what was changed', async () => {
    state.tickets = 'write'
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    view(undefined, client)
    const days = () => screen.getByLabelText<HTMLInputElement>('Days before the edition')
    await screen.findByLabelText('Days before the edition')

    // Someone else set these since the forms were filled.
    act(() => {
      client.setQueryData(['shop', 'edition', 'edition-2026'], {
        ...closed,
        salesClosedMessage: 'Tickets return in spring.',
        openingHours: 'Daily from 10 to 20.',
      })
    })
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLTextAreaElement>('Opening hours').value).toBe(
        'Daily from 10 to 20.',
      ),
    )
    expect(screen.getByLabelText<HTMLTextAreaElement>('Message of a closed shop').value).toBe(
      'Tickets return in spring.',
    )

    fireEvent.change(days(), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the reminder' }))
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    // The opening hours were not touched: they are not sent.
    expect(update.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { reminderDaysBefore: 3 },
    })
  })

  it('names a number of days that is none beside its field, and sends nothing', async () => {
    state.tickets = 'write'
    read.mockResolvedValue(closed)
    view()

    fireEvent.change(await screen.findByLabelText('Days before the edition'), {
      target: { value: '90' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save the reminder' }))

    expect(
      await screen.findByText('Enter a whole number from 1 to 60, or leave it empty.'),
    ).toBeDefined()
    expect(update).not.toHaveBeenCalled()
  })

  it('says when the reminder will go out, and once it did, when', async () => {
    state.tickets = 'write'
    read.mockResolvedValue({
      ...closed,
      reminderDaysBefore: 3,
      reminderDueAt: '2027-06-01T07:00:00.000Z',
    })
    view()

    expect(
      await screen.findByText('The reminder will go out on at 2027-06-01T07:00:00.000Z.'),
    ).toBeDefined()
    cleanup()

    read.mockResolvedValue({
      ...closed,
      reminderDaysBefore: 3,
      reminderDueAt: '2027-06-01T07:00:00.000Z',
      reminderSentAt: '2027-06-01T07:00:04.000Z',
    })
    view()

    expect(
      await screen.findByText(
        'The reminder went out on at 2027-06-01T07:00:04.000Z. It goes out once: a change now sends nothing again.',
      ),
    ).toBeDefined()
  })

  it('shows the shop to a member who reads the tickets, with nothing to change it', async () => {
    state.tickets = 'read'
    read.mockResolvedValue({ ...opened, salesClosedMessage: 'Tickets return in spring.' })
    view()

    await screen.findByText(/The shop has been open since/)
    expect(screen.queryByRole('button')).toBeNull()
    const message = screen.getByLabelText<HTMLTextAreaElement>('Message of a closed shop')
    expect(message.matches(':disabled')).toBe(true)
    expect(message.value).toBe('Tickets return in spring.')
  })

  // docs/specs/0019-edition-faq.md, F1: the edition's questions are written under its page.
  it('asks for no address of an FAQ', async () => {
    state.tickets = 'write'
    view()

    await screen.findByText('The shop is closed: nothing can be ordered.')
    expect(screen.queryByLabelText('Address of the FAQ')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'FAQ' })).toBeNull()
  })
})
