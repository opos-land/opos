import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type Partner, type PartnerSection } from '@opos/contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PartnersPage } from './partners-page'

const state = vi.hoisted(() => ({ editionPage: 'none' }))
const readSections = vi.hoisted(() => vi.fn())
const updateSection = vi.hoisted(() => vi.fn())
const updatePartner = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', () => ({
  atLeast: (held: string, needed: string) =>
    ['none', 'read', 'write'].indexOf(held) >= ['none', 'read', 'write'].indexOf(needed),
  useCurrentTenant: () => ({
    tenant: { slug: 'convention-a', name: 'Convention A' },
    access: {
      edition: () => ({
        program: 'write',
        websiteContent: 'none',
        editionPage: state.editionPage,
        tickets: 'write',
      }),
    },
    api: {},
  }),
}))
vi.mock('../../editions', () => ({
  useEditionBySlug: () => ({
    isPending: false,
    isError: false,
    error: null,
    edition: { id: 'edition-2026', slug: '2026', name: 'Edition 2026' },
  }),
}))
vi.mock('../../catalog', () => ({ CatalogImage: ({ alt }: { alt: string }) => <img alt={alt} /> }))
vi.mock('../api/partners', () => ({
  partnerSectionsOptions: () => ({ queryKey: ['partners', 'sections'], queryFn: readSections }),
  updatePartnerSectionOptions: () => ({ mutationFn: updateSection }),
  updatePartnerOptions: () => ({ mutationFn: updatePartner }),
  partnerFileOptions: () => ({ queryKey: ['partners', 'file'] }),
  partnersKey: () => ['partners'],
}))

const partner = (id: string, size: Partner['size'], position: number, fields: object = {}) => ({
  id,
  sectionId: 'sponsors',
  name: id,
  size,
  url: null,
  description: null,
  position,
  hidden: false,
  logo: null,
  ...fields,
})

const sections: PartnerSection[] = [
  {
    id: 'sponsors',
    name: 'Sponsors',
    partners: [
      partner('Dragon Press', 'large', 2, {
        url: 'https://press.example',
        logo: { fileId: 'file-press', width: 400, height: 200 },
      }),
      partner('Tavern', 'medium', 1, { hidden: true }),
      partner('Inn', 'medium', 3),
      partner('Workshop', 'small', 4),
    ],
  },
  { id: 'media', name: 'Media partners', partners: [] },
]

const view = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/convention-a/editions/2026/partners']}>
          <Routes>
            <Route path="/:tenantSlug/editions/:editionSlug/partners" element={<PartnersPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

/** The section of the page under the heading of that name. */
const section = (name: string) =>
  within(screen.getByRole('heading', { level: 2, name }).closest('section')!)
const row = (name: string) => screen.getByText(name).closest('tr')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  state.editionPage = 'write'
  readSections.mockResolvedValue(sections)
  updateSection.mockResolvedValue({})
  updatePartner.mockResolvedValue({})
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('the partners page', () => {
  it('shows nothing to a member without the partners of the edition', async () => {
    state.editionPage = 'none'

    view()

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(readSections).not.toHaveBeenCalled()
  })

  it('asks for a section first in an edition that has none', async () => {
    readSections.mockResolvedValue([])

    view()

    expect(await screen.findByText(/has no partner sections yet/)).toBeDefined()
    expect(screen.getByRole('link', { name: 'New section' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/partners/sections/new',
    )
    expect(screen.queryByRole('link', { name: 'New partner' })).toBeNull()
  })

  it('lists each section under its name, its partners largest first, as the page shows them', async () => {
    view()

    await screen.findByRole('table', { name: 'Partners of Sponsors' })
    const rows = section('Sponsors')
      .getAllByRole('row')
      .slice(1)
      .map((line) => line.querySelectorAll('td')[1]?.textContent)
    expect(rows).toEqual(['Dragon Press', 'TavernHidden from the page', 'Inn', 'Workshop'])
    expect(within(row('Dragon Press')).getByText('Large')).toBeDefined()
    expect(within(row('Dragon Press')).getByText('https://press.example')).toBeDefined()
    expect(within(row('Workshop')).getByText('Small')).toBeDefined()
    expect(
      section('Media partners').getByText('No partner stands in this section yet.'),
    ).toBeDefined()
  })

  it("opens a partner’s page from its row and a section's page from its name", async () => {
    view()

    await screen.findByRole('table', { name: 'Partners of Sponsors' })
    expect(within(row('Inn')).getByRole('link', { name: 'Inn' }).getAttribute('href')).toBe(
      '/convention-a/editions/2026/partners/Inn',
    )
    expect(
      section('Sponsors').getByRole('link', { name: 'Edit the section' }).getAttribute('href'),
    ).toBe('/convention-a/editions/2026/partners/sections/sponsors')
    expect(
      section('Media partners').getByRole('link', { name: 'Add a partner' }).getAttribute('href'),
    ).toBe('/convention-a/editions/2026/partners/new?section=media')
  })

  // The logo stands first in its row, as the edition's page shows it, and says when there is none.
  it('shows each partner by its logo in its row', async () => {
    view()

    await screen.findByRole('table', { name: 'Partners of Sponsors' })
    expect(
      section('Sponsors')
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Logo', 'Name', 'Size', 'Link', 'Actions'])
    const first = (name: string) => row(name).querySelector('td')!
    expect(
      within(first('Dragon Press')).getByRole('img', { name: 'Logo of Dragon Press' }),
    ).toBeDefined()
    expect(first('Inn').textContent).toBe('No logo')
  })

  it('moves a partner among those of its size, and hides it from the page', async () => {
    view()

    await screen.findByRole('table', { name: 'Partners of Sponsors' })
    expect(within(row('Tavern')).queryByRole('button', { name: 'Move up' })).toBeNull()
    expect(within(row('Dragon Press')).queryByRole('button', { name: 'Move down' })).toBeNull()

    fireEvent.click(within(row('Inn')).getByRole('button', { name: 'Move up' }))
    await waitFor(() => expect(updatePartner).toHaveBeenCalled())
    expect(updatePartner.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', partnerId: 'Inn' },
      body: { position: 1 },
    })

    fireEvent.click(within(row('Tavern')).getByRole('button', { name: 'Show on the page' }))
    await waitFor(() => expect(updatePartner).toHaveBeenCalledTimes(2))
    expect(updatePartner.mock.calls[1]?.[0]).toMatchObject({ body: { hidden: false } })
  })

  it('moves a section among the sections', async () => {
    view()

    await screen.findByRole('table', { name: 'Partners of Sponsors' })
    expect(section('Sponsors').queryByRole('button', { name: 'Move the section up' })).toBeNull()

    fireEvent.click(section('Media partners').getByRole('button', { name: 'Move the section up' }))

    await waitFor(() => expect(updateSection).toHaveBeenCalled())
    expect(updateSection.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-2026', sectionId: 'media' },
      body: { position: 1 },
    })
  })

  it('shows a reader the partners with no way to change them', async () => {
    state.editionPage = 'read'

    view()

    await screen.findByRole('table', { name: 'Partners of Sponsors' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link', { name: 'New section' })).toBeNull()
    expect(within(row('Inn')).queryByRole('link')).toBeNull()
  })
})
