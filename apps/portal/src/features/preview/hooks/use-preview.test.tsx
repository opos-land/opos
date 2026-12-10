import { i18n } from '@lingui/core'
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWrapper } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session-store'
import { usePreviewEdition, usePreviewEditions } from './use-preview'

// Which editions of a convention the signed-in account sees before they are public
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, W1): asked only of a member of
// the convention's team, so that a visitor makes no request more than before.

const api = vi.hoisted(() => ({
  memberships: vi.fn<() => Promise<unknown>>(),
  editions: vi.fn<() => Promise<unknown>>(),
}))

vi.mock('../api/preview', () => ({
  membershipsOptions: () => ({ queryKey: ['memberships'], queryFn: api.memberships }),
  previewEditionsOptions: (slug: string) => ({
    queryKey: ['preview', slug],
    queryFn: api.editions,
  }),
}))

const account = { id: 'account-1', email: 'org@example.test' }

const membership = (slug: string, suspended = false) => ({
  tenant: { id: `t-${slug}`, slug, name: slug, suspended },
  role: 'org',
})

const hidden = {
  id: 'e-2027',
  slug: '2027',
  name: 'Convention A 2027',
  isPublished: false,
  reads: { page: true, shop: false },
}

const signIn = (status: 'loading' | 'ready' = 'ready', signedIn = true) =>
  useSession.setState({
    status,
    account: signedIn ? (account as ReturnType<typeof useSession.getState>['account']) : null,
  })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.memberships.mockReset()
  api.editions.mockReset()
})

afterEach(() => {
  useSession.setState({ status: 'loading', account: null })
})

describe('usePreviewEditions', () => {
  it('is not settled while the session is on its way', () => {
    signIn('loading', false)

    const { result } = renderHook(() => usePreviewEditions('convention-a'), {
      wrapper: createWrapper().wrapper,
    })

    expect(result.current).toEqual({ settled: false, editions: [] })
  })

  it('sees nothing for a visitor, and asks nothing', () => {
    signIn('ready', false)

    const { result } = renderHook(() => usePreviewEditions('convention-a'), {
      wrapper: createWrapper().wrapper,
    })

    expect(result.current).toEqual({ settled: true, editions: [] })
    expect(api.memberships).not.toHaveBeenCalled()
    expect(api.editions).not.toHaveBeenCalled()
  })

  it('sees nothing for an account outside the team, once its memberships are known', async () => {
    signIn()
    api.memberships.mockResolvedValue([membership('convention-b')])

    const { result } = renderHook(() => usePreviewEditions('convention-a'), {
      wrapper: createWrapper().wrapper,
    })

    expect(result.current.settled).toBe(false)
    await waitFor(() => expect(result.current).toEqual({ settled: true, editions: [] }))
    expect(api.editions).not.toHaveBeenCalled()
  })

  it('asks nothing of a convention that is suspended', async () => {
    signIn()
    api.memberships.mockResolvedValue([membership('convention-a', true)])

    const { result } = renderHook(() => usePreviewEditions('convention-a'), {
      wrapper: createWrapper().wrapper,
    })

    await waitFor(() => expect(result.current).toEqual({ settled: true, editions: [] }))
    expect(api.editions).not.toHaveBeenCalled()
  })

  it("sees what the convention's API answers for a member, once it answers", async () => {
    signIn()
    api.memberships.mockResolvedValue([membership('convention-a')])
    let answer: (editions: unknown) => void = () => {}
    api.editions.mockReturnValue(new Promise((resolve) => (answer = resolve)))

    const { result } = renderHook(() => usePreviewEditions('convention-a'), {
      wrapper: createWrapper().wrapper,
    })

    await waitFor(() => expect(api.editions).toHaveBeenCalled())
    expect(result.current.settled).toBe(false)
    answer([hidden])
    await waitFor(() => expect(result.current).toEqual({ settled: true, editions: [hidden] }))
  })

  it('settles as a visitor where the memberships or the editions cannot be read', async () => {
    signIn()
    api.memberships.mockRejectedValue(new Error('down'))

    const { result } = renderHook(() => usePreviewEditions('convention-a'), {
      wrapper: createWrapper().wrapper,
    })

    await waitFor(() => expect(result.current).toEqual({ settled: true, editions: [] }))
  })
})

describe('usePreviewEdition', () => {
  it('finds the edition by its slug among those the account sees', async () => {
    signIn()
    api.memberships.mockResolvedValue([membership('convention-a')])
    api.editions.mockResolvedValue([hidden])

    const seen = renderHook(() => usePreviewEdition('convention-a', '2027'), {
      wrapper: createWrapper().wrapper,
    }).result
    const unseen = renderHook(() => usePreviewEdition('convention-a', '2026'), {
      wrapper: createWrapper().wrapper,
    }).result

    await waitFor(() => expect(seen.current).toEqual({ settled: true, edition: hidden }))
    await waitFor(() => expect(unseen.current).toEqual({ settled: true, edition: undefined }))
  })
})
