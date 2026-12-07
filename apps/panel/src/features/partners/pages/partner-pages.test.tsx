import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NewPartnerPage } from './new-partner-page'
import { PartnerPage } from './partner-page'

const state = vi.hoisted(() => ({ editionPage: 'write' }))
const editionWait = vi.hoisted(() => ({ pending: false }))
const readSections = vi.hoisted(() => vi.fn())
const createPartner = vi.hoisted(() => vi.fn())
const updatePartner = vi.hoisted(() => vi.fn())
const removePartner = vi.hoisted(() => vi.fn())
const putLogo = vi.hoisted(() => vi.fn())
const removeLogo = vi.hoisted(() => vi.fn())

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
vi.mock('../../catalog', () => ({
  CatalogImage: ({ alt }: { alt: string }) => <img alt={alt} />,
  ImagePicker: ({ label }: { label: string }) => <p>{label}</p>,
}))
vi.mock('../api/partners', () => ({
  partnerSectionsOptions: () => ({ queryKey: ['partners', 'sections'], queryFn: readSections }),
  createPartnerOptions: () => ({ mutationFn: createPartner }),
  updatePartnerOptions: () => ({ mutationFn: updatePartner }),
  removePartnerOptions: () => ({ mutationFn: removePartner }),
  putPartnerLogoOptions: () => ({ mutationFn: putLogo }),
  removePartnerLogoOptions: () => ({ mutationFn: removeLogo }),
  partnerFileOptions: () => ({ queryKey: ['partners', 'file'] }),
  partnersKey: () => ['partners'],
}))

const tavern = {
  id: 'tavern',
  sectionId: 'sponsors',
  name: 'Tavern',
  size: 'large',
  url: 'https://tavern.example',
  description: 'Board games and coffee.',
  position: 1,
  hidden: false,
  logo: { fileId: 'file-1', width: 400, height: 200 },
}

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
              path="/:tenantSlug/editions/:editionSlug/partners/new"
              element={<NewPartnerPage />}
            />
            <Route
              path="/:tenantSlug/editions/:editionSlug/partners/:partnerId"
              element={<PartnerPage />}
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
    { id: 'sponsors', name: 'Sponsors', partners: [tavern] },
    { id: 'media', name: 'Media partners', partners: [] },
  ])
  createPartner.mockImplementation(() => {
    const radio = { ...tavern, id: 'radio', sectionId: 'media', name: 'Radio', logo: null }
    // The list read after the write holds the partner it added.
    readSections.mockResolvedValue([
      { id: 'sponsors', name: 'Sponsors', partners: [tavern] },
      { id: 'media', name: 'Media partners', partners: [radio] },
    ])
    return Promise.resolve(radio)
  })
  for (const mock of [updatePartner, removePartner, putLogo, removeLogo]) {
    mock.mockResolvedValue(undefined)
  }
})

afterEach(() => {
  editionWait.pending = false
  cleanup()
  vi.clearAllMocks()
})

describe('a new partner', () => {
  it('is added to the section it was asked for, and leads to its own page for its logo', async () => {
    const user = userEvent.setup()
    view(`${base}/new?section=media`)

    expect(await screen.findByLabelText<HTMLSelectElement>('Section')).toHaveProperty(
      'value',
      'media',
    )
    await user.type(screen.getByLabelText('Name'), 'Radio')
    await user.selectOptions(screen.getByLabelText('Size'), 'small')
    await user.type(screen.getByLabelText('Link to its site'), 'https://radio.example')
    await user.click(screen.getByRole('button', { name: 'Add the partner' }))

    await waitFor(() => expect(createPartner).toHaveBeenCalled())
    expect(createPartner.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026' },
      body: {
        sectionId: 'media',
        name: 'Radio',
        size: 'small',
        url: 'https://radio.example',
        description: null,
      },
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Radio' })).toBeDefined()
  })

  it('tells a link that is no web address beside its field, and sends nothing', async () => {
    const user = userEvent.setup()
    view(`${base}/new?section=media`)

    await user.type(await screen.findByLabelText('Name'), 'Radio')
    await user.type(screen.getByLabelText('Link to its site'), 'radio.example')
    await user.click(screen.getByRole('button', { name: 'Add the partner' }))

    expect(
      await screen.findByText('Enter a web address that starts with https:// or http://.'),
    ).toBeDefined()
    expect(createPartner).not.toHaveBeenCalled()
  })
})

describe('a partner', () => {
  it('is changed on its own page, a cleared link sent as none', async () => {
    const user = userEvent.setup()
    view(`${base}/tavern`)

    await user.clear(await screen.findByLabelText('Link to its site'))
    await user.click(screen.getByRole('button', { name: 'Save the partner' }))

    await waitFor(() => expect(updatePartner).toHaveBeenCalled())
    expect(updatePartner.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', partnerId: 'tavern' },
      body: {
        sectionId: 'sponsors',
        name: 'Tavern',
        size: 'large',
        url: null,
        description: 'Board games and coffee.',
      },
    })
  })

  it('shows its logo, and takes it away after a modal', async () => {
    const user = userEvent.setup()
    view(`${base}/tavern`)

    expect(await screen.findByRole('img', { name: 'Logo of Tavern' })).toBeDefined()
    await user.click(screen.getByRole('button', { name: 'Remove the logo' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Remove the logo' }))

    await waitFor(() => expect(removeLogo).toHaveBeenCalled())
    expect(removeLogo.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', partnerId: 'tavern' },
    })
  })

  it('is deleted after a modal, and leads back to the list', async () => {
    const user = userEvent.setup()
    view(`${base}/tavern`)

    await user.click(await screen.findByRole('button', { name: 'Delete the partner' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete the partner' }))

    await waitFor(() => expect(removePartner).toHaveBeenCalled())
    expect(await screen.findByText('the list')).toBeDefined()
  })

  it('is no page for a member who only reads the partners', async () => {
    state.editionPage = 'read'

    view(`${base}/tavern`)

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
  })

  it('keeps the way back to the partners while it waits, as the loaded page has it', () => {
    readSections.mockReturnValue(new Promise(() => {}))
    view(`${base}/tavern`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All partners' }).getAttribute('href')).toBe(base)
  })

  it('keeps the way back to the partners while the edition is read, in a new page', () => {
    editionWait.pending = true
    view(`${base}/new`)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'All partners' }).getAttribute('href')).toBe(base)
  })
})
