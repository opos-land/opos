import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePreviewParts } from './use-preview-parts'

// The parts of an unpublished edition's page follow the permission of the edition's page
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, W2-W3).

const api = vi.hoisted(() => ({
  partners: vi.fn(() => Promise.resolve([{ name: 'Sponsors', partners: [] }])),
  questions: vi.fn(() => Promise.resolve([{ id: 'q-1', question: 'Where?', answer: 'Here.' }])),
  gettingThere: vi.fn(() => Promise.resolve({ travelOptions: [], spots: [] })),
}))

vi.mock('../api/preview', () => ({
  previewPartnersOptions: (slug: string, id: string) => ({
    queryKey: ['partners', slug, id],
    queryFn: api.partners,
  }),
  previewQuestionsOptions: (slug: string, id: string) => ({
    queryKey: ['questions', slug, id],
    queryFn: api.questions,
  }),
  previewGettingThereOptions: (slug: string, id: string) => ({
    queryKey: ['gettingThere', slug, id],
    queryFn: api.gettingThere,
  }),
}))

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
)

const edition = (page: boolean) => ({ id: 'e-2027', reads: { page, shop: true } })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('usePreviewParts', () => {
  it('reads the parts of the page for an org with edition page read access', async () => {
    const { result } = renderHook(
      () => usePreviewParts('convention-a', edition(true) as never, true),
      { wrapper },
    )

    await waitFor(() =>
      expect(result.current).toEqual({
        partners: [{ name: 'Sponsors', partners: [] }],
        questions: [{ id: 'q-1', question: 'Where?', answer: 'Here.' }],
        gettingThere: { travelOptions: [], spots: [] },
      }),
    )
  })

  it('reads nothing for an org without it, nor while the page needs no preview', () => {
    const without = renderHook(
      () => usePreviewParts('convention-a', edition(false) as never, true),
      {
        wrapper,
      },
    ).result
    const unneeded = renderHook(
      () => usePreviewParts('convention-a', edition(true) as never, false),
      {
        wrapper,
      },
    ).result
    const nobody = renderHook(() => usePreviewParts('convention-a', undefined, true), {
      wrapper,
    }).result

    for (const result of [without, unneeded, nobody]) {
      expect(result.current).toEqual({
        partners: undefined,
        questions: undefined,
        gettingThere: undefined,
      })
    }
    expect(api.partners).not.toHaveBeenCalled()
    expect(api.questions).not.toHaveBeenCalled()
    expect(api.gettingThere).not.toHaveBeenCalled()
  })
})
