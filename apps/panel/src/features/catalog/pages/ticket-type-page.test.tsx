import { i18n } from '@lingui/core'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FORMATTING } from '../../../../test/hint'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { TicketTypePage } from './ticket-type-page'
import { pasteDate, shownDate } from '../../../../test/date-field'

const state = vi.hoisted<Partial<Levels>>(() => ({ tickets: 'none' }))
const readTypes = vi.hoisted(() => vi.fn())
const readAddOns = vi.hoisted(() => vi.fn())
const readItems = vi.hoisted(() => vi.fn())
const readShop = vi.hoisted(() => vi.fn())
const createType = vi.hoisted(() => vi.fn())
const updateType = vi.hoisted(() => vi.fn())
const removeType = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({
    access: state,
    // The wall-clock times of UTC, so that a field holds the start of the instant's own text.
    time: {
      timeZone: 'UTC',
      fromInput: (value: string) =>
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00.000Z` : null,
    },
  }),
)
vi.mock('../../editions', () => ({
  useEditionBySlug: () => ({
    isPending: false,
    isError: false,
    error: null,
    edition: { id: 'edition-2026', slug: '2026', name: 'Edition 2026' },
  }),
}))
vi.mock('../../shop', () => ({
  editionShopOptions: () => ({ queryKey: ['shop', 'edition'], queryFn: readShop }),
}))
vi.mock('../api/catalog', () => ({
  ticketTypesOptions: () => ({ queryKey: ['catalog', 'ticket-types'], queryFn: readTypes }),
  addOnsOptions: () => ({ queryKey: ['catalog', 'add-ons'], queryFn: readAddOns }),
  merchandiseOptions: () => ({ queryKey: ['catalog', 'merchandise'], queryFn: readItems }),
  createTicketTypeOptions: () => ({ mutationFn: createType }),
  updateTicketTypeOptions: () => ({ mutationFn: updateType }),
  removeTicketTypeOptions: () => ({ mutationFn: removeType }),
  catalogKey: () => ['catalog'],
}))

const standard = {
  id: 'type-1',
  editionId: 'edition-2026',
  name: 'Standard',
  shortDescription: 'Three days.',
  longDescription: '',
  notice: 'Wait if you submitted a programme item.',
  noticeKind: 'warning',
  capacity: 800,
  saleStartsAt: '2027-01-01T08:00:00.000Z',
  saleEndsAt: '2027-06-01T08:00:00.000Z',
  ageBands: ['teen', 'adult'],
  discountsExcluded: false,
  shownOutsideSaleWindow: false,
  position: 1,
  hidden: false,
  tiers: [
    {
      amountMinor: 12000,
      startsAt: '2027-01-01T08:00:00.000Z',
      endsAt: '2027-03-01T08:00:00.000Z',
    },
  ],
  supporterPrices: [20000],
  perks: ['A pin'],
  addOnIds: ['room'],
  merchandiseItemIds: [],
}

const unset = { blocked: false, message: null }
const shop = (settings: object = {}, seniorFromAge: number | null = 65) => ({
  ageBands:
    seniorFromAge === undefined ? null : { teenFromAge: 13, adultFromAge: 18, seniorFromAge },
  ageBandSettings: { child: unset, teen: unset, adult: unset, senior: unset, ...settings },
})

const view = (path = 'new') =>
  renderWithProviders(
    <Routes>
      <Route
        path="/:tenantSlug/editions/:editionSlug/ticket-types/new"
        element={<TicketTypePage />}
      />
      <Route
        path="/:tenantSlug/editions/:editionSlug/ticket-types/:ticketTypeId"
        element={<TicketTypePage />}
      />
      <Route
        path="/:tenantSlug/editions/:editionSlug/ticket-types"
        element={<p>the list of ticket types</p>}
      />
    </Routes>,
    { url: `/convention-a/editions/2026/ticket-types/${path}` },
  )

const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label)
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(field(label), { target: { value } })
const box = (name: string) => screen.getByRole('checkbox', { name })
const ticked = (name: string) => box(name).getAttribute('aria-checked') === 'true'

beforeAll(() => {
  i18n.load('en', {})
  i18n.activate('en')
})

beforeEach(() => {
  state.tickets = 'write'
  readTypes.mockResolvedValue([standard])
  readAddOns.mockResolvedValue([
    { id: 'room', name: 'Sleeping room' },
    { id: 'workshop', name: 'Workshop' },
  ])
  readItems.mockResolvedValue([{ id: 'shirt', name: 'T-shirt' }])
  readShop.mockResolvedValue(shop())
  createType.mockResolvedValue({ ...standard, id: 'type-9', name: 'Supporter' })
  updateType.mockResolvedValue(standard)
  removeType.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('a new ticket type', () => {
  it('is not offered to a member who only reads the tickets', async () => {
    state.tickets = 'read'

    view()

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
  })

  it('starts with every age band allowed and nothing else set', async () => {
    view()

    await screen.findByLabelText('Name')
    expect(['Child', 'Teen', 'Adult', 'Senior'].map(ticked)).toEqual([true, true, true, true])
    // The long description stands formatted in the shop, the short one as it is
    // (docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md).
    expect(
      screen.getByRole('textbox', { name: 'Long description', description: FORMATTING }),
    ).toBeDefined()
    expect(
      screen.queryByRole('textbox', { name: 'Short description', description: FORMATTING }),
    ).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Short description' })).toBeDefined()
    expect(screen.getByRole('textbox', { name: 'Notice', description: FORMATTING })).toBeDefined()
    expect(screen.getByLabelText<HTMLSelectElement>('Kind of the notice').value).toBe('info')
    expect(field('Notice').maxLength).toBe(500)
    expect(field('Name').value).toBe('')
    expect(screen.queryByLabelText(/^Price/)).toBeNull()
  })

  // docs/specs/0026-age-band-messages-and-blocks.md, A1 and A5.
  it('offers the senior band only when the edition sets a senior age', async () => {
    readShop.mockResolvedValue(shop({}, null))

    view()

    await screen.findByLabelText('Name')
    expect(screen.queryByRole('checkbox', { name: 'Senior' })).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Adult' })).toBeDefined()
  })

  it('shows a blocked band unticked and disabled, says it is blocked and allows it nowhere', async () => {
    readShop.mockResolvedValue(shop({ child: { blocked: true, message: 'Children enter free.' } }))

    view()

    await screen.findByLabelText('Name')
    expect(box('Child').matches('[disabled], [aria-disabled="true"], [data-disabled]')).toBe(true)
    expect(ticked('Child')).toBe(false)
    expect(screen.getByText(/The edition sells no ticket to this age band/)).toBeDefined()
    expect(['Teen', 'Adult', 'Senior'].map(ticked)).toEqual([true, true, true])
  })

  it('is added without a blocked band', async () => {
    const user = userEvent.setup()
    readShop.mockResolvedValue(shop({ child: { blocked: true, message: 'Children enter free.' } }))
    view()
    await screen.findByLabelText('Name')

    await user.type(field('Name'), 'Supporter')
    pasteDate('Sale starts', '2027-01-01T10:00')
    pasteDate('Sale ends', '2027-06-01T10:00')
    await user.click(screen.getByRole('button', { name: 'Add a price tier' }))
    await user.clear(field(/^Price \(/))
    await user.type(field(/^Price \(/), '0')
    pasteDate('From', '2027-01-01T10:00')
    pasteDate('Until', '2027-06-01T10:00')
    await user.click(screen.getByRole('button', { name: 'Add the ticket type' }))

    await waitFor(() => expect(createType).toHaveBeenCalledTimes(1))
    expect(createType.mock.calls[0]![0]).toMatchObject({
      body: { ageBands: ['teen', 'adult', 'senior'] },
    })
  })

  it('is added with its sale window, a tier, a supporter price, a perk and what it offers', async () => {
    const user = userEvent.setup()
    view()
    await screen.findByLabelText('Name')

    type('Name', ' Supporter ')
    pasteDate('Sale starts', '2027-01-01T10:00')
    pasteDate('Sale ends', '2027-06-01T10:00')
    type('Capacity', '100')
    // Pasted, not typed: a key at a time renders the whole form once a key and outlasts the timeout on a busy runner.
    await user.click(field('Notice'))
    await user.paste(' Wait if you **submitted** a programme item. ')
    await user.selectOptions(screen.getByLabelText('Kind of the notice'), 'Caution')
    fireEvent.click(box('Child'))
    fireEvent.click(screen.getByRole('button', { name: 'Add a price tier' }))
    type(/^Price \(/, '400')
    pasteDate('From', '2027-01-01T10:00')
    pasteDate('Until', '2027-06-01T10:00')
    fireEvent.click(screen.getByRole('button', { name: 'Add a supporter price' }))
    type(/^Supporter price 1/, '600,50')
    fireEvent.click(screen.getByRole('button', { name: 'Add a perk' }))
    type('Perk 1', 'A supporter pin')
    fireEvent.click(box('Excluded from discounts'))
    fireEvent.click(box('Workshop'))
    fireEvent.click(box('T-shirt'))
    fireEvent.click(screen.getByRole('button', { name: 'Add the ticket type' }))

    await waitFor(() => expect(createType).toHaveBeenCalledTimes(1))
    expect(createType.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: {
        name: 'Supporter',
        shortDescription: '',
        longDescription: '',
        notice: 'Wait if you **submitted** a programme item.',
        noticeKind: 'caution',
        capacity: 100,
        saleStartsAt: '2027-01-01T10:00:00.000Z',
        saleEndsAt: '2027-06-01T10:00:00.000Z',
        ageBands: ['teen', 'adult', 'senior'],
        discountsExcluded: true,
        shownOutsideSaleWindow: false,
        tiers: [
          {
            amountMinor: 40000,
            startsAt: '2027-01-01T10:00:00.000Z',
            endsAt: '2027-06-01T10:00:00.000Z',
          },
        ],
        supporterPrices: [60050],
        perks: ['A supporter pin'],
        addOnIds: ['workshop'],
        merchandiseItemIds: ['shirt'],
      },
    })
  })

  it('names what is wrong where it is, and sends nothing', async () => {
    view()
    await screen.findByLabelText('Name')

    for (const name of ['Child', 'Teen', 'Adult', 'Senior']) fireEvent.click(box(name))
    fireEvent.click(screen.getByRole('button', { name: 'Add a price tier' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add the ticket type' }))

    expect(await screen.findByText('Enter a name.')).toBeDefined()
    expect(screen.getByText(/Enter when the sale starts and when it ends/)).toBeDefined()
    expect(screen.getByText('Allow at least one age band.')).toBeDefined()
    expect(screen.getByText(/Give every tier a price and both moments/)).toBeDefined()
    expect(createType).not.toHaveBeenCalled()
  })

  it('refuses tiers that overlap before they are sent', async () => {
    view()
    await screen.findByLabelText('Name')
    type('Name', 'Standard')
    pasteDate('Sale starts', '2027-01-01T10:00')
    pasteDate('Sale ends', '2027-06-01T10:00')

    for (const [from, until] of [
      ['2027-01-01T10:00', '2027-03-01T10:00'],
      ['2027-02-01T10:00', '2027-04-01T10:00'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: 'Add a price tier' }))
      const scope = screen.getAllByRole('group', { name: /^Price tier \d$/ }).at(-1)!
      const tier = within(scope)
      fireEvent.change(tier.getByLabelText(/^Price/), { target: { value: '100' } })
      pasteDate('From', from, scope)
      pasteDate('Until', until, scope)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Add the ticket type' }))

    expect(await screen.findByText(/Two tiers cover the same time/)).toBeDefined()
    expect(createType).not.toHaveBeenCalled()
  })
})

describe('a ticket type that exists', () => {
  it('fills the form with what it holds', async () => {
    view('type-1')

    await waitFor(() => expect(field('Name').value).toBe('Standard'))
    expect(shownDate('Sale starts')).toBe('01/01/2027, 08:00')
    expect(field('Capacity').value).toBe('800')
    expect(['Child', 'Teen', 'Adult', 'Senior'].map(ticked)).toEqual([false, true, true, false])
    expect(field(/^Price \(/).value).toBe('120.00')
    expect(field(/^Supporter price 1/).value).toBe('200.00')
    expect(field('Perk 1').value).toBe('A pin')
    expect(['Sleeping room', 'Workshop', 'T-shirt'].map(ticked)).toEqual([true, false, false])
  })

  // docs/specs/0033-ticket-type-notice.md
  it('fills the notice and its kind, and saves a change of either', async () => {
    const user = userEvent.setup()
    view('type-1')
    await waitFor(() =>
      expect(field('Notice').value).toBe('Wait if you submitted a programme item.'),
    )
    expect(screen.getByLabelText<HTMLSelectElement>('Kind of the notice').value).toBe('warning')

    await user.clear(field('Notice'))
    await user.paste('Speakers get a discount code.')
    await user.selectOptions(screen.getByLabelText('Kind of the notice'), 'Information')
    await user.click(screen.getByRole('button', { name: 'Save the ticket type' }))

    await waitFor(() => expect(updateType).toHaveBeenCalledTimes(1))
    expect(updateType.mock.calls[0]![0]).toMatchObject({
      body: { notice: 'Speakers get a discount code.', noticeKind: 'info' },
    })
  })

  it('is saved with its lists as they stand in the form', async () => {
    view('type-1')
    await waitFor(() => expect(field('Name').value).toBe('Standard'))

    type('Name', 'Regular')
    fireEvent.click(screen.getByRole('button', { name: 'Remove perk 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove price tier 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save the ticket type' }))

    await waitFor(() => expect(updateType).toHaveBeenCalledTimes(1))
    expect(updateType.mock.calls[0]![0]).toMatchObject({
      params: { editionId: 'edition-2026', ticketTypeId: 'type-1' },
      body: {
        name: 'Regular',
        notice: 'Wait if you submitted a programme item.',
        noticeKind: 'warning',
        capacity: 800,
        ageBands: ['teen', 'adult'],
        tiers: [],
        supporterPrices: [20000],
        perks: [],
        addOnIds: ['room'],
      },
    })
  })

  // A ticket type made before the senior band allows it where it allows an adult; the form hides
  // the band while the edition has no senior age, and it counts for nothing there.
  it('is not saved with only the senior band left while the edition has no senior age', async () => {
    const user = userEvent.setup()
    readTypes.mockResolvedValue([{ ...standard, ageBands: ['child', 'teen', 'adult', 'senior'] }])
    readShop.mockResolvedValue(shop({}, null))
    view('type-1')
    await waitFor(() => expect(field('Name').value).toBe('Standard'))
    expect(screen.queryByRole('checkbox', { name: 'Senior' })).toBeNull()

    for (const name of ['Child', 'Teen', 'Adult']) await user.click(box(name))
    await user.click(screen.getByRole('button', { name: 'Save the ticket type' }))

    expect(await screen.findByText('Allow at least one age band.')).toBeDefined()
    expect(updateType).not.toHaveBeenCalled()
  })

  it('is deleted only once the modal that names it is confirmed', async () => {
    view('type-1')

    fireEvent.click(await screen.findByRole('button', { name: 'Delete the ticket type' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Delete the ticket type “Standard”?')).toBeDefined()
    expect(removeType).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete the ticket type' }))

    await waitFor(() => expect(removeType).toHaveBeenCalledTimes(1))
    expect(removeType.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026', ticketTypeId: 'type-1' },
    })
    expect(await screen.findByText('the list of ticket types')).toBeDefined()
  })

  it('is shown to a reader with every field disabled and nothing to press', async () => {
    state.tickets = 'read'

    view('type-1')

    await waitFor(() => expect(field('Name').value).toBe('Standard'))
    expect(field('Name').matches(':disabled')).toBe(true)
    expect(field(/^Price \(/).matches(':disabled')).toBe(true)
    expect(
      screen.queryAllByRole('button').filter((button) => !button.matches(':disabled')),
    ).toEqual([])
  })

  it('is not found under an identifier the edition does not hold', async () => {
    view('type-404')

    expect(await screen.findByRole('heading', { name: /not found/i })).toBeDefined()
  })
})

describe('the wait of the page of a ticket type', () => {
  it('stands under its fixed title when the page is for a new one', async () => {
    let answer: (list: object[]) => void = () => {}
    readTypes.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    view('new')

    expect(screen.getByRole('heading', { level: 1, name: 'New ticket type' })).toBeDefined()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    answer([standard])

    expect(await screen.findByLabelText(/^Name/)).toBeDefined()
    expect(screen.getByRole('heading', { level: 1, name: 'New ticket type' })).toBeDefined()
  })

  it('stands under a block when the page is for an existing one, as its name comes with the data', async () => {
    let answer: (list: object[]) => void = () => {}
    readTypes.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    view('type-1')

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    answer([standard])

    expect(await screen.findByRole('heading', { level: 1, name: 'Standard' })).toBeDefined()
  })

  it('keeps the way back to the list while it waits, as the loaded page has it', () => {
    readTypes.mockReturnValue(new Promise(() => {}))
    view('type-1')

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All ticket types' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/ticket-types',
    )
  })
})
