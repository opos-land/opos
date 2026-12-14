import { i18n } from '@lingui/core'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes, useNavigationType, useParams } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FORMATTING } from '../../../../test/hint'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { NewAddOnPage } from './new-add-on-page'

const state = vi.hoisted<Partial<Levels>>(() => ({ tickets: 'none' }))
const editionWait = vi.hoisted(() => ({ pending: false }))
const readAddOns = vi.hoisted(() => vi.fn())
const createAddOn = vi.hoisted(() => vi.fn())
const updateAddOn = vi.hoisted(() => vi.fn())
const removeAddOn = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({ access: state }),
)
vi.mock('../../editions', () => ({
  useEditionBySlug: () => ({
    isPending: editionWait.pending,
    isError: false,
    error: null,
    edition: { id: 'edition-2026', slug: '2026', name: 'Edition 2026' },
  }),
}))
vi.mock('../api/catalog', () => ({
  addOnsOptions: () => ({ queryKey: ['catalog', 'add-ons'], queryFn: readAddOns }),
  createAddOnOptions: () => ({ mutationFn: createAddOn }),
  updateAddOnOptions: () => ({ mutationFn: updateAddOn }),
  removeAddOnOptions: () => ({ mutationFn: removeAddOn }),
  catalogKey: () => ['catalog'],
}))

const view = () =>
  renderWithProviders(
    <Routes>
      <Route path="/:tenantSlug/editions/:editionSlug/add-ons/new" element={<NewAddOnPage />} />
      <Route
        path="/:tenantSlug/editions/:editionSlug/add-ons"
        element={<p>the list of add-ons</p>}
      />
      <Route path="/:tenantSlug/editions/:editionSlug/add-ons/:addOnId" element={<AddOnId />} />
    </Routes>,
    { url: '/convention-a/editions/2026/add-ons/new' },
  )

/** The page of an add-on, as the identifier in its address names it, and how it was reached. */
function AddOnId() {
  return (
    <p>
      the page of add-on {useParams().addOnId} by {useNavigationType()}
    </p>
  )
}

const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label)

beforeAll(() => {
  i18n.load('en', {})
  i18n.activate('en')
})

beforeEach(() => {
  state.tickets = 'write'
  readAddOns.mockResolvedValue([])
  for (const mock of [createAddOn, updateAddOn, removeAddOn]) mock.mockResolvedValue({})
})

afterEach(() => {
  editionWait.pending = false
  cleanup()
  vi.clearAllMocks()
})

describe('the page of a new add-on', () => {
  it('is closed to a member who only reads the tickets of the edition', async () => {
    state.tickets = 'read'

    view()

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(screen.queryByLabelText('Name')).toBeNull()
  })

  // docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md
  it('says how the description is formatted in the shop', async () => {
    view()

    expect(
      await screen.findByRole('textbox', { name: 'Description', description: FORMATTING }),
    ).toBeDefined()
  })

  it('names itself and links back to the add-ons', async () => {
    view()

    expect(await screen.findByRole('heading', { name: 'New add-on', level: 1 })).toBeDefined()
    expect(screen.getByRole('link', { name: 'All add-ons' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/add-ons',
    )
  })

  it('adds an add-on with the price read as an amount of minor units', async () => {
    createAddOn.mockResolvedValue({ id: 'add-on-7' })
    view()
    await screen.findByLabelText('Name')

    fireEvent.change(field('Name'), { target: { value: ' Workshop ' } })
    fireEvent.change(field(/^Price/), { target: { value: '40,5' } })
    fireEvent.change(field('Limit'), { target: { value: 'limited' } })
    fireEvent.change(field('Number of places'), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add the add-on' }))

    await waitFor(() => expect(createAddOn).toHaveBeenCalledTimes(1))
    expect(createAddOn.mock.calls[0]![0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: {
        name: 'Workshop',
        description: '',
        amountMinor: 4050,
        kind: 'limited',
        capacity: 30,
        placesLeftThreshold: null,
      },
    })
    // The member is led to the new add-on's page, where its picture is added
    // (docs/specs/0003-catalog.md, A4), and Back does not return to the form just sent.
    expect(await screen.findByText('the page of add-on add-on-7 by REPLACE')).toBeDefined()
  })

  it('names what is wrong beside its field, and sends nothing', async () => {
    view()
    await screen.findByLabelText('Name')

    fireEvent.change(field(/^Price/), { target: { value: 'free' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add the add-on' }))

    expect(await screen.findByText('Enter a name.')).toBeDefined()
    expect(screen.getByText('Enter an amount, such as 40 or 40.50.')).toBeDefined()
    expect(field('Name').getAttribute('aria-invalid')).toBe('true')
    expect(createAddOn).not.toHaveBeenCalled()
  })

  it('asks for the places of a limited add-on alone', async () => {
    view()
    await screen.findByLabelText('Name')

    expect(screen.queryByLabelText('Number of places')).toBeNull()
    fireEvent.change(field('Limit'), { target: { value: 'limited' } })

    expect(field('Number of places')).toBeDefined()
    expect(field('Show the places left when fewer than')).toBeDefined()
  })

  it('keeps the way back to the add-ons while the edition is read, as the loaded page has it', () => {
    editionWait.pending = true
    view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All add-ons' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/add-ons',
    )
  })
})
