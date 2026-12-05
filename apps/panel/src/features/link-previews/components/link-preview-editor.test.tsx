import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type LinkPreview } from '@opos/contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LinkPreviewEditor } from './link-preview-editor'

const read = vi.hoisted(() => vi.fn())
const set = vi.hoisted(() => vi.fn())
const putImage = vi.hoisted(() => vi.fn())
const removeImage = vi.hoisted(() => vi.fn())

vi.mock('../../tenants', () => ({
  useCurrentTenant: () => ({
    tenant: {
      slug: 'convention-a',
      name: 'Konwent A',
      defaultLocale: 'pl',
      timezone: 'Europe/Warsaw',
    },
    api: { linkPreviews: { key: () => ['link-previews'] } },
  }),
}))
vi.mock('../api/link-previews', () => ({
  linkPreviewRoutes: () => ({
    query: { queryKey: ['link-preview'], queryFn: read },
    set,
    putImage,
    removeImage,
  }),
  linkPreviewFileOptions: () => ({ queryKey: ['file'] }),
  linkPreviewsKey: () => ['link-previews'],
}))
vi.mock('../../catalog', () => ({
  CatalogImage: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
  ImagePicker: ({ label }: { label: string }) => <p>{label}</p>,
}))

const FILE = '11111111-1111-4111-8111-111111111111'

const edition = {
  id: 'e1',
  slug: '2027',
  name: 'Konwent A 2027',
  startsAt: '2027-03-11T23:30:00.000Z',
  endsAt: '2027-03-14T17:00:00.000Z',
  isActive: true,
  isPublished: false,
  venueName: 'Hala',
  venueAddress: null,
  venueCity: 'Poznań',
  venueLatitude: null,
  venueLongitude: null,
  venueNote: null,
}

const preview = (changes: Partial<LinkPreview> = {}): LinkPreview => ({
  description: null,
  image: null,
  fallback: { description: null, image: null },
  ...changes,
})

const view = (canWrite = true, page: 'edition' | 'shop' = 'shop') =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <LinkPreviewEditor page={page} edition={edition} canWrite={canWrite} />
      </I18nProvider>
    </QueryClientProvider>,
  )

const card = async () => within(await screen.findByRole('figure'))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  read.mockReset().mockResolvedValue(preview())
  set.mockReset().mockResolvedValue(preview())
  putImage.mockReset().mockResolvedValue(preview())
  removeImage.mockReset().mockResolvedValue(undefined)
})

afterEach(cleanup)

// docs/specs/0024-link-previews.md, N2 and N3.
describe('LinkPreviewEditor', () => {
  it("shows the link as the head writes it, in the convention's language", async () => {
    read.mockResolvedValue(
      preview({
        fallback: { description: 'Trzy dni gier', image: { fileId: FILE, from: 'edition' } },
      }),
    )
    view()

    const shown = await card()
    expect(await shown.findByText('Sklep · Konwent A 2027')).toBeDefined()
    expect(
      screen.getByText(
        'Messaging apps and social networks each show a link their own way, from the same picture, title and description.',
      ),
    ).toBeDefined()
    expect(shown.getByText('Trzy dni gier')).toBeDefined()
    expect(shown.getByRole('img', { name: 'Picture of the link preview' })).toBeDefined()
  })

  it('shows the description as it is typed, and what stands in its place once it is cleared', async () => {
    read.mockResolvedValue(
      preview({
        description: 'Bilety już są',
        fallback: { description: 'Trzy dni gier', image: null },
      }),
    )
    view()
    const shown = await card()
    expect(await shown.findByText('Bilety już są')).toBeDefined()

    const field = screen.getByLabelText('Description')
    fireEvent.change(field, { target: { value: 'Koszulki też' } })
    expect(shown.getByText('Koszulki też')).toBeDefined()
    fireEvent.change(field, { target: { value: '' } })
    expect(shown.getByText('Trzy dni gier')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Save the description' }))
    await vi.waitFor(() => expect(set).toHaveBeenCalled())
    expect(set.mock.calls[0]![0]).toBeNull()
  })

  it('saves a description trimmed', async () => {
    view()
    fireEvent.change(await screen.findByLabelText('Description'), {
      target: { value: '  Trzy dni gier ' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save the description' }))

    await vi.waitFor(() => expect(set).toHaveBeenCalled())
    expect(set.mock.calls[0]![0]).toBe('Trzy dni gier')
  })

  it('shows a member who reads it the preview, with nothing to change it', async () => {
    read.mockResolvedValue(preview({ image: { fileId: FILE } }))
    view(false)

    expect(await card()).toBeDefined()
    expect(screen.getByLabelText<HTMLInputElement>('Description').disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Save the description' })).toBeNull()
    expect(screen.queryByText('Preview picture')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Remove the picture' })).toBeNull()
  })

  it('removes the picture once its modal is confirmed', async () => {
    read.mockResolvedValue(preview({ image: { fileId: FILE } }))
    view(true, 'edition')

    fireEvent.click(await screen.findByRole('button', { name: 'Remove the picture' }))
    const modal = await screen.findByRole('alertdialog')
    expect(within(modal).getByText('Remove the picture of the link preview?')).toBeDefined()
    expect(removeImage).not.toHaveBeenCalled()
    fireEvent.click(within(modal).getByRole('button', { name: 'Remove the picture' }))

    await vi.waitFor(() => expect(removeImage).toHaveBeenCalled())
  })
})
