import { i18n } from '@lingui/core'
import { QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { type ReactNode, StrictMode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWrapper } from '../../../../test/render'
import { PictureSource, usePictureUrls } from './use-picture-urls'

// The pictures of an unpublished edition are its orgs' alone: the page reads them with the session
// through the routes of the panel, and shows the browser's own copy of each
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, P4).

const api = vi.hoisted(() => ({ file: vi.fn<(key: string) => Promise<{ body: Blob }>>() }))

vi.mock('../api/preview', () => ({
  pictureOptions: {
    merchandise: (slug: string, editionId: string, file: { fileId: string; variant: string }) => {
      const key = `${slug}/${editionId}/merchandise/${file.fileId}/${file.variant}`
      return { queryKey: [key], queryFn: () => api.file(key) }
    },
  },
}))

const files = [
  { fileId: 'f-1', variant: 'small' },
  { fileId: 'f-2', variant: 'large' },
]
const publicUrl = (file: { fileId: string; variant: string }) =>
  `/public/${file.fileId}/${file.variant}`

function wrapper(source?: { tenantSlug: string; editionId: string }, client?: QueryClient) {
  const { wrapper: Providers } = createWrapper({ client })
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <StrictMode>
        <Providers>
          {source ? <PictureSource value={source}>{children}</PictureSource> : children}
        </Providers>
      </StrictMode>
    )
  }
}

/** The copies the browser was told to give back. */
const revoke = vi.fn<(url: string) => void>()

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.file.mockReset().mockImplementation((key) => Promise.resolve({ body: new Blob([key]) }))
  let made = 0
  URL.createObjectURL = vi.fn(() => `blob:picture-${++made}`)
  URL.revokeObjectURL = revoke.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('usePictureUrls', () => {
  it('names the public URLs of a published edition, and reads nothing', () => {
    const { result } = renderHook(() => usePictureUrls('merchandise', files, publicUrl), {
      wrapper: wrapper(),
    })

    expect(result.current).toEqual(['/public/f-1/small', '/public/f-2/large'])
    expect(api.file).not.toHaveBeenCalled()
  })

  it("reads an unpublished edition's pictures with the session, and shows the browser's copies", async () => {
    const { result } = renderHook(() => usePictureUrls('merchandise', files, publicUrl), {
      wrapper: wrapper({ tenantSlug: 'convention-a', editionId: 'e-2027' }),
    })

    expect(result.current).toEqual([undefined, undefined])
    await waitFor(() => expect(result.current.every((url) => url?.startsWith('blob:'))).toBe(true))
    expect(api.file.mock.calls.map(([key]) => key)).toEqual([
      'convention-a/e-2027/merchandise/f-1/small',
      'convention-a/e-2027/merchandise/f-2/large',
    ])
  })

  // The portal renders in StrictMode, which mounts every effect twice: a copy the page shows is
  // never one given back, also for bytes the query client held already.
  it('shows no copy it gave back, for bytes read before too', async () => {
    const source = { tenantSlug: 'convention-a', editionId: 'e-2027' }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const first = renderHook(() => usePictureUrls('merchandise', files, publicUrl), {
      wrapper: wrapper(source, client),
    })
    await waitFor(() => expect(first.result.current.every(Boolean)).toBe(true))
    first.unmount()

    const again = renderHook(() => usePictureUrls('merchandise', files, publicUrl), {
      wrapper: wrapper(source, client),
    })

    await waitFor(() => expect(again.result.current.every(Boolean)).toBe(true))
    const revoked = revoke.mock.calls.map(([url]) => url)
    for (const shown of again.result.current) expect(revoked).not.toContain(shown)
  })

  it('gives the copies back once the page no longer shows them', async () => {
    const { result, unmount } = renderHook(() => usePictureUrls('merchandise', files, publicUrl), {
      wrapper: wrapper({ tenantSlug: 'convention-a', editionId: 'e-2027' }),
    })
    await waitFor(() => expect(result.current.every(Boolean)).toBe(true))

    const shown = result.current
    unmount()

    await waitFor(() => expect(revoke.mock.calls.map(([url]) => url)).toEqual(shown))
  })
})
