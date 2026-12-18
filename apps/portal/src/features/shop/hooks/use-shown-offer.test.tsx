import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { QueryClient } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWrapper } from '../../../../test/render'
import type * as preview from '../../preview'
import { useShownOffer } from './use-shown-offer'

// The offer a page shows: the shop's, as anyone reads it, or for an org with tickets read access
// the catalog of a shop that is not open yet, or of an unpublished edition's
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, S1-S5).

const api = vi.hoisted(() => ({
  offer: vi.fn<() => Promise<unknown>>(),
  preview: vi.fn<(at?: string) => Promise<unknown>>(),
  seen: { settled: true, edition: undefined as object | undefined },
}))

vi.mock('../api/shop', () => ({
  offerOptions: (slug: string, editionSlug: string) => ({
    queryKey: ['offer', slug, editionSlug],
    queryFn: api.offer,
  }),
}))
vi.mock('../../preview', async (original) => {
  const actual = await original<typeof preview>()
  return {
    usePreviewEdition: () => api.seen,
    // The key is the real one: the offer kept between two moments, and never between two
    // editions, rests on what it holds.
    previewOfferOptions: (slug: string, editionId: string, at?: string) => ({
      queryKey: actual.previewOfferOptions(slug, editionId, at).queryKey,
      queryFn: () => api.preview(at),
    }),
  }
})

const notFound = () => new ORPCError('request.not-found', { status: 404 })
const suspended = () => new ORPCError('tenant.suspended', { status: 403 })
const open = { open: true, ticketTypes: [{ name: 'Weekend' }] }
const closed = { open: false, ticketTypes: [] }
const catalog = { open: false, ticketTypes: [{ name: 'Weekend' }] }
const org = (shop: boolean, isPublished = true) => ({
  id: 'e-2027',
  slug: '2027',
  isPublished,
  reads: { page: true, shop },
})

const shown = (at?: string | null, wrapper = createWrapper().wrapper) =>
  renderHook(() => useShownOffer('convention-a', '2027', at), { wrapper }).result

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.offer.mockReset()
  api.preview.mockReset().mockResolvedValue(catalog)
  api.seen = { settled: true, edition: undefined }
})

afterEach(cleanup)

describe('useShownOffer', () => {
  it('is the open shop for everyone, an org included, and reads no preview', async () => {
    api.offer.mockResolvedValue(open)
    api.seen = { settled: true, edition: org(true) }

    const result = shown()

    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', offer: open, preview: false }),
    )
    expect(api.preview).not.toHaveBeenCalled()
  })

  it('is the closed shop for a visitor and for an org without tickets read access', async () => {
    api.offer.mockResolvedValue(closed)
    const visitor = shown()
    await waitFor(() =>
      expect(visitor.current).toEqual({ status: 'ready', offer: closed, preview: false }),
    )

    api.seen = { settled: true, edition: org(false) }
    const without = shown()
    await waitFor(() =>
      expect(without.current).toEqual({ status: 'ready', offer: closed, preview: false }),
    )
    expect(api.preview).not.toHaveBeenCalled()
  })

  it('is the catalog of a closed shop for an org with tickets read access', async () => {
    api.offer.mockResolvedValue(closed)
    api.seen = { settled: true, edition: org(true) }

    const result = shown()

    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', offer: catalog, preview: true }),
    )
  })

  // docs/adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md
  it('is the catalog at the moment asked for, and at the one the API chooses without', async () => {
    api.offer.mockResolvedValue(closed)
    api.seen = { settled: true, edition: org(true) }

    const asked = shown('2027-03-01T00:00:00.000Z')
    await waitFor(() => expect(asked.current.status).toBe('ready'))
    const chosen = shown(null)
    await waitFor(() => expect(chosen.current.status).toBe('ready'))

    expect(api.preview.mock.calls).toEqual([['2027-03-01T00:00:00.000Z'], [undefined]])
  })

  it('keeps the catalog shown while the one at another moment is read', async () => {
    api.offer.mockResolvedValue(closed)
    api.seen = { settled: true, edition: org(true) }
    const { result, rerender } = renderHook(
      ({ at }: { at?: string }) => useShownOffer('convention-a', '2027', at),
      { wrapper: createWrapper().wrapper, initialProps: {} },
    )
    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', offer: catalog, preview: true }),
    )

    api.preview.mockReturnValue(new Promise(() => {}))
    rerender({ at: '2027-03-01T00:00:00.000Z' })

    await waitFor(() => expect(api.preview).toHaveBeenCalledTimes(2))
    expect(result.current).toEqual({ status: 'ready', offer: catalog, preview: true })
  })

  it("never shows another edition's catalog while the edition's own is read", async () => {
    api.offer.mockResolvedValue(closed)
    api.seen = { settled: true, edition: org(true) }
    const { result, rerender } = renderHook(
      ({ edition }: { edition: string }) => useShownOffer('convention-a', edition),
      { wrapper: createWrapper().wrapper, initialProps: { edition: '2027' } },
    )
    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', offer: catalog, preview: true }),
    )

    api.preview.mockReturnValue(new Promise(() => {}))
    api.seen = { settled: true, edition: { ...org(true), id: 'e-2026', slug: '2026' } }
    rerender({ edition: '2026' })

    await waitFor(() => expect(api.preview).toHaveBeenCalledTimes(2))
    expect(result.current).toEqual({ status: 'pending' })
  })

  it('is the shop of an unpublished edition for such an org, and not found for anyone else', async () => {
    api.offer.mockRejectedValue(notFound())
    api.preview.mockResolvedValue(open)
    api.seen = { settled: true, edition: org(true, false) }
    const seen = shown()
    await waitFor(() =>
      expect(seen.current).toEqual({ status: 'ready', offer: open, preview: true }),
    )

    api.seen = { settled: true, edition: undefined }
    const unseen = shown()
    await waitFor(() => expect(unseen.current).toEqual({ status: 'not-found' }))
  })

  // A preview read before the org's permission was taken away is not shown from the cache once
  // the API refuses it: it names the seller (docs/specs/0029-seller-details-on-the-shops-pages.md).
  it.each([
    ['refused', () => new ORPCError('permission.denied', { status: 403 })],
    ['not found', notFound],
    ['refused for a suspended convention', suspended],
  ])('leaves the shop as anyone sees it once the preview is %s', async (_, refusal) => {
    api.offer.mockResolvedValue(closed)
    api.preview.mockResolvedValue({ ...catalog, seller: { name: 'Seller Ltd' } })
    api.seen = { settled: true, edition: org(true) }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const result = shown(undefined, createWrapper({ client }).wrapper)
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', preview: true }))

    api.preview.mockRejectedValue(refusal())
    await act(() => client.refetchQueries())

    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', offer: closed, preview: false }),
    )
  })

  // A refusal holds for the edition's preview, not for the moment it was refused at.
  it('shows no refused preview while the one at another moment is read', async () => {
    api.offer.mockResolvedValue(closed)
    api.preview.mockResolvedValue({ ...catalog, seller: { name: 'Seller Ltd' } })
    api.seen = { settled: true, edition: org(true) }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result, rerender } = renderHook(
      ({ at }: { at?: string }) => useShownOffer('convention-a', '2027', at),
      {
        wrapper: createWrapper({ client }).wrapper,
        initialProps: {},
      },
    )
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', preview: true }))
    api.preview.mockRejectedValue(suspended())
    await act(() => client.refetchQueries())

    api.preview.mockReturnValue(new Promise(() => {}))
    rerender({ at: '2027-05-01T10:00:00.000Z' })

    expect(result.current).toEqual({ status: 'ready', offer: closed, preview: false })
  })

  // A refusal and the read before it may share a millisecond: their order is what counts.
  it('shows no refused preview read in the same millisecond as the refusal', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-01T10:00:00.000Z'))
    try {
      api.offer.mockResolvedValue(closed)
      api.preview.mockResolvedValue({ ...catalog, seller: { name: 'Seller Ltd' } })
      api.seen = { settled: true, edition: org(true) }
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const { result, rerender } = renderHook(
        ({ at }: { at?: string }) => useShownOffer('convention-a', '2027', at),
        { wrapper: createWrapper({ client }).wrapper, initialProps: {} },
      )
      await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', preview: true }))
      api.preview.mockRejectedValue(new ORPCError('permission.denied', { status: 403 }))
      await act(() => client.refetchQueries())

      api.preview.mockReturnValue(new Promise(() => {}))
      rerender({ at: '2027-05-01T10:00:00.000Z' })

      expect(result.current).toEqual({ status: 'ready', offer: closed, preview: false })
    } finally {
      vi.mocked(Date.now).mockRestore()
    }
  })

  it('keeps a refused preview hidden when reading it again then fails for another reason', async () => {
    api.offer.mockResolvedValue(closed)
    api.preview.mockResolvedValue({ ...catalog, seller: { name: 'Seller Ltd' } })
    api.seen = { settled: true, edition: org(true) }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const result = shown(undefined, createWrapper({ client }).wrapper)
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', preview: true }))
    api.preview.mockRejectedValue(new ORPCError('permission.denied', { status: 403 }))
    await act(() => client.refetchQueries())

    api.preview.mockRejectedValue(new ORPCError('server.unavailable', { status: 503 }))
    await act(() => client.refetchQueries())

    expect(result.current).toEqual({ status: 'ready', offer: closed, preview: false })
  })

  it('shows the preview again once the API reads it again', async () => {
    api.offer.mockResolvedValue(closed)
    api.seen = { settled: true, edition: org(true) }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const result = shown(undefined, createWrapper({ client }).wrapper)
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', preview: true }))
    api.preview.mockRejectedValue(new ORPCError('permission.denied', { status: 403 }))
    await act(() => client.refetchQueries())

    api.preview.mockResolvedValue(catalog)
    await act(() => client.refetchQueries())

    expect(result.current).toEqual({ status: 'ready', offer: catalog, preview: true })
  })

  it('shows no preview read at another moment before the edition was refused', async () => {
    api.offer.mockResolvedValue(closed)
    api.preview.mockResolvedValue({ ...catalog, seller: { name: 'Seller Ltd' } })
    api.seen = { settled: true, edition: org(true) }
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    })
    const { result, rerender } = renderHook(
      ({ at }: { at?: string }) => useShownOffer('convention-a', '2027', at),
      { wrapper: createWrapper({ client }).wrapper, initialProps: {} },
    )
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', preview: true }))
    rerender({ at: '2027-05-01T10:00:00.000Z' })
    await waitFor(() => expect(api.preview).toHaveBeenCalledWith('2027-05-01T10:00:00.000Z'))
    api.preview.mockRejectedValue(new ORPCError('permission.denied', { status: 403 }))
    await act(() => client.refetchQueries({ type: 'active' }))
    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', offer: closed, preview: false }),
    )

    rerender({})

    expect(result.current).toEqual({ status: 'ready', offer: closed, preview: false })
  })

  it('keeps the preview shown when reading it again fails for another reason', async () => {
    api.offer.mockResolvedValue(closed)
    api.seen = { settled: true, edition: org(true) }
    const { wrapper, client } = createWrapper()
    const result = shown(undefined, wrapper)
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', preview: true }))

    api.preview.mockRejectedValue(new ORPCError('server.unavailable', { status: 503 }))
    await act(() => client.refetchQueries())
    // TanStack Query tells the hook of the failure on a timer: the test lets it run before it checks.
    await act(() => new Promise<void>((done) => setTimeout(done, 0)))

    expect(api.preview).toHaveBeenCalledTimes(2)
    expect(result.current).toEqual({ status: 'ready', offer: catalog, preview: true })
  })

  // No one reads the shop of an unpublished edition: the public route can only answer 404.
  it('asks no public shop of an edition its orgs see unpublished', async () => {
    api.offer.mockRejectedValue(notFound())
    api.seen = { settled: true, edition: org(true, false) }
    const seen = shown()
    await waitFor(() =>
      expect(seen.current).toEqual({ status: 'ready', offer: catalog, preview: true }),
    )

    api.seen = { settled: true, edition: org(false, false) }
    const without = shown()
    await waitFor(() => expect(without.current).toEqual({ status: 'not-found' }))
    expect(api.offer).not.toHaveBeenCalled()
  })

  // A page and its tickets read the offer together; the tickets mount once the page shows the
  // preview. Asking a shop not there again for each new reader put the page back to pending,
  // which took the tickets away and brought them back, without end.
  it('asks a shop not there once, however many readers it has', async () => {
    api.offer.mockRejectedValue(notFound())
    api.seen = { settled: true, edition: org(true) }
    const { wrapper } = createWrapper()
    const page = shown(undefined, wrapper)
    await waitFor(() =>
      expect(page.current).toEqual({ status: 'ready', offer: catalog, preview: true }),
    )

    const tickets = shown(undefined, wrapper)

    await waitFor(() =>
      expect(tickets.current).toEqual({ status: 'ready', offer: catalog, preview: true }),
    )
    expect(api.offer).toHaveBeenCalledTimes(1)
  })

  it('waits for the account before it says a shop is closed or not there', async () => {
    api.offer.mockResolvedValue(closed)
    api.seen = { settled: false, edition: undefined }
    const closedShop = shown()
    await waitFor(() => expect(api.offer).toHaveBeenCalled())
    expect(closedShop.current).toEqual({ status: 'pending' })

    api.offer.mockReset().mockRejectedValue(notFound())
    const unknown = shown()
    await waitFor(() => expect(api.offer).toHaveBeenCalled())
    expect(unknown.current).toEqual({ status: 'pending' })
  })

  // An org whose tickets permission was taken away since its editions were read is answered 403.
  it('is what anyone sees of a closed shop where its preview cannot be read', async () => {
    api.offer.mockResolvedValue(closed)
    api.preview.mockRejectedValue(new ORPCError('permission.denied', { status: 403 }))
    api.seen = { settled: true, edition: org(true) }

    const result = shown()

    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', offer: closed, preview: false }),
    )
  })

  // A failure may pass, so a page opened again after one asks once more.
  it('asks again for a shop that failed, once a new reader mounts', async () => {
    const down = new ORPCError('internal', { status: 500 })
    api.offer.mockRejectedValue(down)
    const { wrapper } = createWrapper()
    const first = shown(undefined, wrapper)
    await waitFor(() => expect(first.current).toEqual({ status: 'error', error: down }))

    api.offer.mockResolvedValue(open)
    const again = shown(undefined, wrapper)

    await waitFor(() =>
      expect(again.current).toEqual({ status: 'ready', offer: open, preview: false }),
    )
    expect(api.offer).toHaveBeenCalledTimes(2)
  })

  it('tells an error that is no "not found"', async () => {
    const down = new ORPCError('internal', { status: 500 })
    api.offer.mockRejectedValue(down)

    const result = shown()

    await waitFor(() => expect(result.current).toEqual({ status: 'error', error: down }))
  })
})
