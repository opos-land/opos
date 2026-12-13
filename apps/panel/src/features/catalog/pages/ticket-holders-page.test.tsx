import { i18n } from '@lingui/core'
import { QueryClient } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { TicketHoldersPage } from './ticket-holders-page'

const state = vi.hoisted<Partial<Levels>>(() => ({ tickets: 'none' }))
const readShop = vi.hoisted(() => vi.fn())
const updateShop = vi.hoisted(() => vi.fn())
const readFields = vi.hoisted(() => vi.fn())
const createField = vi.hoisted(() => vi.fn())
const updateField = vi.hoisted(() => vi.fn())
const removeField = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({ access: state }),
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
  updateEditionShopOptions: () => ({ mutationFn: updateShop }),
}))
vi.mock('../api/catalog', () => ({
  customFieldsOptions: () => ({ queryKey: ['catalog', 'custom-fields'], queryFn: readFields }),
  createCustomFieldOptions: () => ({ mutationFn: createField }),
  updateCustomFieldOptions: () => ({ mutationFn: updateField }),
  removeCustomFieldOptions: () => ({ mutationFn: removeField }),
  catalogKey: () => ['catalog'],
}))

const shop = (fields: object = {}) => ({
  open: false,
  openedAt: null,
  ageBands: null,
  ageBandSettings: {
    child: { blocked: false, message: null },
    teen: { blocked: false, message: null },
    adult: { blocked: false, message: null },
    senior: { blocked: false, message: null },
  },
  guardianConsentFormUrl: null,
  merchPreorderDeadline: null,
  merchOnlyEnabled: false,
  salesClosedMessage: null,
  conditions: {},
  ...fields,
})
const customField = (position: number, fields: object = {}) => ({
  id: `field-${position}`,
  editionId: 'edition-2026',
  label: `Field ${position}`,
  isRequired: false,
  position,
  hidden: false,
  ...fields,
})

const view = (client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  renderWithProviders(<TicketHoldersPage />, {
    url: '/convention-a/editions/2026/ticket-holders',
    path: '/:tenantSlug/editions/:editionSlug/ticket-holders',
    client,
  })

const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label)
const TEEN = 'A teen from the age of'
const ADULT = 'An adult from the age of'
const SENIOR = 'A senior from the age of'
const FORM = 'Web address of the guardian consent form'
const BLOCK = 'Sell no ticket to this band'
/** The fieldset of one age band, named by its legend. */
const band = (name: string) => within(screen.getByRole('group', { name }))

beforeAll(() => {
  i18n.load('en', {})
  i18n.activate('en')
})

beforeEach(() => {
  state.tickets = 'write'
  readShop.mockResolvedValue(shop())
  readFields.mockResolvedValue([])
  updateShop.mockImplementation(({ body }: { body: object }) => Promise.resolve(shop(body)))
  for (const mock of [createField, updateField, removeField]) mock.mockResolvedValue({})
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("the ticket holders' data page", () => {
  it('announces one wait while both of its lists load', () => {
    state.tickets = 'write'
    readShop.mockReturnValue(new Promise(() => {}))
    readFields.mockReturnValue(new Promise(() => {}))

    view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('shows nothing to a member without tickets access', async () => {
    state.tickets = 'none'

    view()

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(readShop).not.toHaveBeenCalled()
    expect(readFields).not.toHaveBeenCalled()
  })

  it('shows the ages and the form the edition has set', async () => {
    readShop.mockResolvedValue(
      shop({
        ageBands: { teenFromAge: 13, adultFromAge: 18 },
        guardianConsentFormUrl: 'https://convention.test/consent.pdf',
      }),
    )

    view()

    await waitFor(() => expect(field(TEEN).value).toBe('13'))
    expect(field(ADULT).value).toBe('18')
    expect(field(FORM).value).toBe('https://convention.test/consent.pdf')
  })

  it('saves the two ages together with the web address of the form', async () => {
    view()
    await screen.findByLabelText(TEEN)

    fireEvent.change(field(TEEN), { target: { value: '13' } })
    fireEvent.change(field(ADULT), { target: { value: '18' } })
    fireEvent.change(field(FORM), { target: { value: ' https://convention.test/consent.pdf ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the age bands' }))

    await waitFor(() => expect(updateShop).toHaveBeenCalledTimes(1))
    expect(updateShop.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: {
        ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null },
        guardianConsentFormUrl: 'https://convention.test/consent.pdf',
      },
    })
  })

  it('fills the form with what the edition holds by now, and saves only what was changed in it', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    view(client)
    await screen.findByLabelText(TEEN)

    // Someone else set the form since the fields were filled.
    act(() => {
      client.setQueryData(
        ['shop', 'edition'],
        shop({ guardianConsentFormUrl: 'https://convention.test/consent.pdf' }),
      )
    })
    await waitFor(() => expect(field(FORM).value).toBe('https://convention.test/consent.pdf'))

    fireEvent.change(field(TEEN), { target: { value: '13' } })
    fireEvent.change(field(ADULT), { target: { value: '18' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the age bands' }))
    await waitFor(() => expect(updateShop).toHaveBeenCalledTimes(1))
    expect(updateShop.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null } },
    })
  })

  // docs/specs/0026-age-band-messages-and-blocks.md, A1: the senior age is optional and above the
  // adult age.
  it('shows the senior age and saves a changed one with the two ages', async () => {
    const user = userEvent.setup()
    readShop.mockResolvedValue(
      shop({ ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 } }),
    )
    view()
    await waitFor(() => expect(field(SENIOR).value).toBe('65'))

    await user.clear(field(SENIOR))
    await user.type(field(SENIOR), '60')
    await user.click(screen.getByRole('button', { name: 'Save the age bands' }))

    await waitFor(() => expect(updateShop).toHaveBeenCalledTimes(1))
    expect(updateShop.mock.calls[0]![0]).toMatchObject({
      body: { ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 60 } },
    })
  })

  it('refuses a senior age not above the adult age without calling the API', async () => {
    const user = userEvent.setup()
    view()
    await screen.findByLabelText(TEEN)

    await user.clear(field(TEEN))
    await user.type(field(TEEN), '13')
    await user.clear(field(ADULT))
    await user.type(field(ADULT), '18')
    await user.clear(field(SENIOR))
    await user.type(field(SENIOR), '18')
    await user.click(screen.getByRole('button', { name: 'Save the age bands' }))

    expect(await screen.findByText(/each higher than the one before/)).toBeDefined()
    expect(updateShop).not.toHaveBeenCalled()
  })

  it('shows a message and a block for each band that exists, the senior band with its age', async () => {
    const user = userEvent.setup()
    readShop.mockResolvedValue(
      shop({ ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null } }),
    )
    view()
    await screen.findByLabelText('Message for a child')

    expect(screen.getByLabelText('Message for a teen')).toBeDefined()
    expect(screen.getByLabelText('Message for an adult')).toBeDefined()
    expect(screen.queryByLabelText('Message for a senior')).toBeNull()

    await user.clear(field(SENIOR))
    await user.type(field(SENIOR), '65')

    expect(screen.getByLabelText('Message for a senior')).toBeDefined()
  })

  // As in the shop, the three bands exist before any age divides them: a block set before the ages
  // were cleared stays in force there, and is lifted here.
  it('shows the child, teen and adult bands before the ages are set, and lifts a block', async () => {
    const user = userEvent.setup()
    readShop.mockResolvedValue(
      shop({
        ageBandSettings: {
          child: { blocked: true, message: 'Children enter free.' },
          teen: { blocked: false, message: null },
          adult: { blocked: false, message: null },
          senior: { blocked: false, message: null },
        },
      }),
    )
    view()
    await screen.findByLabelText('Message for a child')
    const box = band('Child').getByRole('checkbox', { name: BLOCK })

    expect(band('Teen').getByLabelText('Message for a teen')).toBeDefined()
    expect(band('Adult').getByLabelText('Message for an adult')).toBeDefined()
    expect(screen.queryByRole('group', { name: 'Senior' })).toBeNull()
    expect(box.getAttribute('aria-checked')).toBe('true')

    await user.click(band('Child').getByRole('checkbox', { name: BLOCK }))
    await user.click(screen.getByRole('button', { name: 'Save the age bands' }))

    await waitFor(() => expect(updateShop).toHaveBeenCalledTimes(1))
    expect(updateShop.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { ageBandSettings: { child: { blocked: false, message: 'Children enter free.' } } },
    })
  })

  // The form is filled anew from what the edition holds: a stale one would unblock a band another
  // member has just blocked.
  it('fills the bands anew when another member blocks one meanwhile', async () => {
    const { client } = view()
    await screen.findByLabelText('Message for a child')
    expect(band('Child').getByRole('checkbox', { name: BLOCK }).getAttribute('aria-checked')).toBe(
      'false',
    )

    act(() => {
      client.setQueryData(
        ['shop', 'edition'],
        shop({
          ageBandSettings: {
            child: { blocked: true, message: 'Children enter free.' },
            teen: { blocked: false, message: null },
            adult: { blocked: false, message: null },
            senior: { blocked: false, message: null },
          },
        }),
      )
    })

    await waitFor(() =>
      expect(
        band('Child').getByRole('checkbox', { name: BLOCK }).getAttribute('aria-checked'),
      ).toBe('true'),
    )
    expect(band('Child').getByLabelText<HTMLTextAreaElement>('Message for a child').value).toBe(
      'Children enter free.',
    )
  })

  it('saves the message and the block of a band, only for the bands changed', async () => {
    const user = userEvent.setup()
    readShop.mockResolvedValue(
      shop({
        ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: 65 },
        ageBandSettings: {
          child: { blocked: false, message: null },
          teen: { blocked: false, message: 'Bring consent.' },
          adult: { blocked: false, message: null },
          senior: { blocked: false, message: null },
        },
      }),
    )
    view()
    await waitFor(() => expect(field('Message for a teen').value).toBe('Bring consent.'))

    await user.clear(band('Child').getByLabelText('Message for a child'))
    await user.type(band('Child').getByLabelText('Message for a child'), ' Children enter free. ')
    await user.click(band('Child').getByRole('checkbox', { name: BLOCK }))
    await user.click(screen.getByRole('button', { name: 'Save the age bands' }))

    await waitFor(() => expect(updateShop).toHaveBeenCalledTimes(1))
    expect(updateShop.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { ageBandSettings: { child: { blocked: true, message: 'Children enter free.' } } },
    })
  })

  it('refuses a blocked band with no message without calling the API', async () => {
    const user = userEvent.setup()
    readShop.mockResolvedValue(
      shop({ ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null } }),
    )
    view()
    await screen.findByLabelText('Message for a child')

    await user.click(band('Child').getByRole('checkbox', { name: BLOCK }))
    await user.click(screen.getByRole('button', { name: 'Save the age bands' }))

    expect(await screen.findByText('A blocked band needs a message.')).toBeDefined()
    expect(updateShop).not.toHaveBeenCalled()
  })

  it('cannot change a band for a member who may only read', async () => {
    state.tickets = 'read'
    readShop.mockResolvedValue(
      shop({ ageBands: { teenFromAge: 13, adultFromAge: 18, seniorFromAge: null } }),
    )
    view()

    await screen.findByLabelText('Message for a child')
    expect(band('Child').getByLabelText('Message for a child').matches(':disabled')).toBe(true)
    expect(band('Child').getByRole('checkbox', { name: BLOCK }).getAttribute('aria-disabled')).toBe(
      'true',
    )
  })

  it('clears the ages and the form when their fields are emptied', async () => {
    readShop.mockResolvedValue(
      shop({
        ageBands: { teenFromAge: 13, adultFromAge: 18 },
        guardianConsentFormUrl: 'https://c.test/f',
      }),
    )
    view()
    await waitFor(() => expect(field(TEEN).value).toBe('13'))

    for (const label of [TEEN, ADULT, FORM])
      fireEvent.change(field(label), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the age bands' }))

    await waitFor(() => expect(updateShop).toHaveBeenCalledTimes(1))
    expect(updateShop.mock.calls[0]![0]).toMatchObject({
      body: { ageBands: null, guardianConsentFormUrl: null },
    })
  })

  it.each([
    ['an adult no older than a teen', '18', '18', '', /Enter the ages/],
    ['one age alone', '13', '', '', /Enter the ages/],
    ['a form that is no link', '13', '18', 'consent.pdf', /starts with https/],
  ])('refuses %s beside its field, and saves nothing', async (_, teen, adult, form, message) => {
    view()
    await screen.findByLabelText(TEEN)

    fireEvent.change(field(TEEN), { target: { value: teen } })
    fireEvent.change(field(ADULT), { target: { value: adult } })
    fireEvent.change(field(FORM), { target: { value: form } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the age bands' }))

    expect(await screen.findByText(message)).toBeDefined()
    expect(updateShop).not.toHaveBeenCalled()
  })

  it('says, where a field is defined, that it must ask for nothing sensitive', async () => {
    view()

    expect(await screen.findByText('Ask for nothing sensitive')).toBeDefined()
    expect(screen.getByText(/must not ask about health/)).toBeDefined()
  })

  it('lists the custom fields in their order, each required or optional', async () => {
    readFields.mockResolvedValue([
      customField(1, { label: 'City', isRequired: true }),
      customField(2, { label: 'Fandom', hidden: true }),
    ])

    view()

    const table = await screen.findByRole('table', { name: 'Custom fields in their order' })
    expect(
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((line) =>
          [...line.querySelectorAll('td')].slice(0, 2).map((cell) => cell.textContent),
        ),
    ).toEqual([
      ['City', 'Required'],
      ['FandomHidden from the shop', 'Optional'],
    ])
  })

  it('opens the page of a custom field from its row, for a member who may change it', async () => {
    readFields.mockResolvedValue([customField(1, { label: 'City' })])
    view()

    const link = await screen.findByRole('link', { name: 'City' })
    expect(link.getAttribute('href')).toBe(
      '/convention-a/editions/2026/ticket-holders/custom-fields/field-1',
    )
    // The list itself holds no form and deletes nothing.
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete the custom field' })).toBeNull()
  })

  it('moves and hides a field in the list itself', async () => {
    readFields.mockResolvedValue([customField(1), customField(2)])
    view()
    const first = within((await screen.findByText('Field 1')).closest('tr')!)

    expect(first.queryByRole('button', { name: 'Move up' })).toBeNull()
    fireEvent.click(first.getByRole('button', { name: 'Move down' }))
    fireEvent.click(first.getByRole('button', { name: 'Hide from the shop' }))

    await waitFor(() => expect(updateField).toHaveBeenCalledTimes(2))
    expect(updateField.mock.calls.map(([call]) => (call as { body: object }).body)).toEqual([
      { position: 2 },
      { hidden: true },
    ])
  })

  it('lets a reader see everything and change nothing', async () => {
    state.tickets = 'read'
    readFields.mockResolvedValue([customField(1)])

    view()

    await screen.findByText('Field 1')
    expect(screen.queryByRole('button')).toBeNull()
    // No page to open either: the page of a field is where it is changed.
    expect(screen.queryByRole('link')).toBeNull()
    expect(field(TEEN).matches(':disabled')).toBe(true)
  })

  it('links a member who may add to the page of a new custom field, and holds no form of one', async () => {
    view()
    await screen.findByText('The edition has no custom fields yet.')

    expect(screen.getByRole('link', { name: 'New custom field' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/ticket-holders/custom-fields/new',
    )
    expect(screen.queryByLabelText('Question')).toBeNull()
  })
})
