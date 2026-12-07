import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NewSectionPage } from './new-section-page'
import { SectionPage } from './section-page'

const state = vi.hoisted(() => ({ editionPage: 'write' }))
const editionWait = vi.hoisted(() => ({ pending: false }))
const readSections = vi.hoisted(() => vi.fn())
const createSection = vi.hoisted(() => vi.fn())
const updateSection = vi.hoisted(() => vi.fn())
const removeSection = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', () => ({
  atLeast: (held: string, needed: string) =>
    ['none', 'read', 'write'].indexOf(held) >= ['none', 'read', 'write'].indexOf(needed),
  useCurrentTenant: () => ({
    tenant: { slug: 'convention-a', name: 'Convention A' },
    access: {
      edition: () => ({
        program: 'none',
        websiteContent: 'none',
        editionPage: state.editionPage,
        tickets: 'none',
      }),
    },
    api: {},
  }),
}))
vi.mock('../../editions', () => ({
  useEditionBySlug: () => ({
    isPending: editionWait.pending,
    isError: false,
    error: null,
    edition: { id: 'edition-2026', slug: '2026', name: 'Edition 2026' },
  }),
}))
vi.mock('../api/partners', () => ({
  partnerSectionsOptions: () => ({ queryKey: ['partners', 'sections'], queryFn: readSections }),
  createPartnerSectionOptions: () => ({ mutationFn: createSection }),
  updatePartnerSectionOptions: () => ({ mutationFn: updateSection }),
  removePartnerSectionOptions: () => ({ mutationFn: removeSection }),
  partnersKey: () => ['partners'],
}))

const base = '/convention-a/editions/2026/partners'

const view = (path: string) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:tenantSlug/editions/:editionSlug/partners" element={<p>the list</p>} />
            <Route
              path="/:tenantSlug/editions/:editionSlug/partners/sections/new"
              element={<NewSectionPage />}
            />
            <Route
              path="/:tenantSlug/editions/:editionSlug/partners/sections/:sectionId"
              element={<SectionPage />}
            />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.editionPage = 'write'
  readSections.mockResolvedValue([
    {
      id: 'sponsors',
      name: 'Sponsors',
      partners: [{ id: 'p1' }, { id: 'p2' }],
    },
  ])
  createSection.mockResolvedValue({ id: 'media', name: 'Media', partners: [] })
  updateSection.mockResolvedValue({})
  removeSection.mockResolvedValue(undefined)
})

afterEach(() => {
  editionWait.pending = false
  cleanup()
  vi.clearAllMocks()
})

describe('a new section', () => {
  it('is added by its name, and leads back to the list', async () => {
    const user = userEvent.setup()
    view(`${base}/sections/new`)

    await user.type(await screen.findByLabelText('Name'), '  Media partners ')
    await user.click(screen.getByRole('button', { name: 'Add the section' }))

    await waitFor(() => expect(createSection).toHaveBeenCalled())
    expect(createSection.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: { name: 'Media partners' },
    })
    expect(await screen.findByText('the list')).toBeDefined()
  })

  it('is not added without a name', async () => {
    const user = userEvent.setup()
    view(`${base}/sections/new`)

    await user.click(await screen.findByRole('button', { name: 'Add the section' }))

    expect(await screen.findByText('Enter a name of up to 80 characters.')).toBeDefined()
    expect(createSection).not.toHaveBeenCalled()
  })

  it('is no page for a member who only reads the partners', async () => {
    state.editionPage = 'read'

    view(`${base}/sections/new`)

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
  })
})

describe('a section', () => {
  it('is renamed on its own page', async () => {
    const user = userEvent.setup()
    view(`${base}/sections/sponsors`)

    const name = await screen.findByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Our sponsors')
    await user.click(screen.getByRole('button', { name: 'Save the section' }))

    await waitFor(() => expect(updateSection).toHaveBeenCalled())
    expect(updateSection.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', sectionId: 'sponsors' },
      body: { name: 'Our sponsors' },
    })
  })

  it('is deleted after a modal that says its partners go with it', async () => {
    const user = userEvent.setup()
    view(`${base}/sections/sponsors`)

    await user.click(await screen.findByRole('button', { name: 'Delete the section' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/its 2 partners and their logos/)).toBeDefined()
    await user.click(within(dialog).getByRole('button', { name: 'Delete the section' }))

    await waitFor(() => expect(removeSection).toHaveBeenCalled())
    expect(removeSection.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', sectionId: 'sponsors' },
    })
    expect(await screen.findByText('the list')).toBeDefined()
  })

  it('is not found when the edition holds no section of that address', async () => {
    view(`${base}/sections/elsewhere`)

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined()
  })

  it('keeps the way back to the partners while it waits, as the loaded page has it', () => {
    readSections.mockReturnValue(new Promise(() => {}))
    view(`${base}/sections/sponsors`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All partners' }).getAttribute('href')).toBe(base)
  })

  it('keeps the way back to the partners while the edition is read, in a new page', () => {
    editionWait.pending = true
    view(`${base}/sections/new`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All partners' }).getAttribute('href')).toBe(base)
  })
})
