import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useShopOpen } from './use-shop-open'

const api = vi.hoisted(() => ({ offer: vi.fn<() => Promise<unknown>>() }))

vi.mock('../api/shop', () => ({
  offerOptions: (slug: string, editionSlug: string) => ({
    queryKey: ['offer', slug, editionSlug],
    queryFn: api.offer,
  }),
}))

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
)

const open = () => renderHook(() => useShopOpen('convention-a', '2027'), { wrapper }).result

beforeEach(() => {
  api.offer.mockReset()
})

describe('useShopOpen', () => {
  it('says a shop is open once its offer says so, and not before', async () => {
    let answer: (offer: unknown) => void = () => {}
    api.offer.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const result = open()

    expect(result.current).toBe(false)
    answer({ open: true })
    await waitFor(() => expect(result.current).toBe(true))
  })

  it('says a shop its organizers have not opened is not, and one whose offer cannot be read neither', async () => {
    api.offer.mockResolvedValue({ open: false })
    const closed = open()
    await waitFor(() => expect(api.offer).toHaveBeenCalled())
    expect(closed.current).toBe(false)

    api.offer.mockReset().mockRejectedValue(new Error('down'))
    const failed = open()
    await waitFor(() => expect(api.offer).toHaveBeenCalled())
    expect(failed.current).toBe(false)
  })
})
