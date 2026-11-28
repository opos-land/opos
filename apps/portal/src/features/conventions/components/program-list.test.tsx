import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { ORPCError } from '@orpc/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProgramList } from './program-list'

const api = vi.hoisted(() => {
  const session: { status: string; account: object | null } = { status: 'ready', account: {} }
  return { like: vi.fn(), unlike: vi.fn(), liked: vi.fn(), session, prefetchProgramItem: vi.fn() }
})

vi.mock('../api/prefetch', () => ({ prefetchProgramItem: api.prefetchProgramItem }))

vi.mock('../../../shared/lib/session', () => ({
  useSession: (select: (state: typeof api.session) => unknown) => select(api.session),
}))
vi.mock('../../schedule', () => ({
  scheduleOptions: () => ({ queryKey: ['schedule'], queryFn: api.liked }),
}))
vi.mock('../api/conventions', () => ({
  likeOptions: () => ({ mutationFn: api.like }),
  unlikeOptions: () => ({ mutationFn: api.unlike }),
  publicKey: () => ['public'],
}))

const item = (id: string, startsAt: string, likeCount = 0) => ({
  id,
  title: `Item ${id}`,
  description: null,
  startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + 90 * 60_000).toISOString(),
  speakers: [],
  likeCount,
})

const items = [
  item('one', '2027-06-01T08:00:00.000Z', 3),
  item('two', '2027-06-01T09:00:00.000Z'),
  item('three', '2027-06-01T10:00:00.000Z'),
]

const view = (props: { ended?: boolean; dated?: boolean } = {}) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/conventions/a/2027/program']}>
          <ProgramList
            items={items}
            timeZone="Europe/Warsaw"
            editionPath="/conventions/a/2027"
            tenantSlug="a"
            editionSlug="2027"
            editionId="edition-1"
            ended={props.ended ?? false}
            dated={props.dated}
          />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

/** The row of the list that holds the item of this title. */
const row = (title: string) => screen.getByRole('link', { name: title }).closest('li')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  api.session.status = 'ready'
  api.session.account = {}
  api.like.mockReset().mockResolvedValue(undefined)
  api.unlike.mockReset().mockResolvedValue(undefined)
  api.liked.mockReset().mockResolvedValue([])
})

afterEach(cleanup)

describe('ProgramList', () => {
  it("asks ahead for what an item's page reads once its link is about to be followed", () => {
    view()

    fireEvent.focus(screen.getByRole('link', { name: 'Item two' }))
    expect(api.prefetchProgramItem).toHaveBeenCalledExactlyOnceWith(
      expect.any(QueryClient),
      'a',
      '2027',
      'two',
    )
  })

  it('names the day on the tab too, for a list that holds items of several days', () => {
    view({ dated: true })

    const tab = within(row('Item one')).getByText(/^Tue, Jun 1, 10:00\s–\s11:30\sAM$/)
    expect(tab.className).toContain('index-tab')
  })

  it("shows each item with its hours in the convention's zone, its page and its likes", () => {
    view()

    const one = within(row('Item one'))
    // The hours are what the item is filed under: they stand on the tab of its card.
    const hours = one.getByText(/^10:00\s–\s11:30\sAM$/)
    expect(hours.className).toContain('index-tab')
    expect(hours.nextElementSibling!.contains(one.getByRole('link', { name: 'Item one' }))).toBe(
      true,
    )
    expect(one.getByRole('link', { name: 'Item one' }).getAttribute('href')).toBe(
      '/conventions/a/2027/program/one',
    )
    expect(one.getByText('3 likes')).toBeDefined()
  })

  it('likes an item from the list', async () => {
    const user = userEvent.setup()
    view()

    await user.click(await within(row('Item two')).findByRole('button', { name: 'Like' }))

    expect(api.like.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-1', programItemId: 'two' },
    })
  })

  it('takes a like away from the list', async () => {
    const user = userEvent.setup()
    api.liked.mockResolvedValue([{ id: 'two' }])
    view()

    await user.click(
      await within(row('Item two')).findByRole('button', { name: 'Remove the like' }),
    )

    expect(api.unlike.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-1', programItemId: 'two' },
    })
    expect(within(row('Item one')).getByRole('button', { name: 'Like' })).toBeDefined()
  })

  it('sets the items the account likes apart from the rest', async () => {
    api.liked.mockResolvedValue([{ id: 'one' }, { id: 'three' }])
    view()

    await within(row('Item one')).findByRole('button', { name: 'Remove the like' })
    expect(
      ['Item one', 'Item two', 'Item three'].map((title) => row(title).hasAttribute('data-liked')),
    ).toEqual([true, false, true])
  })

  it('sends a signed-out visitor to sign in, and back to the programme', () => {
    api.session.account = null
    view()

    const link = within(row('Item one')).getByRole('link', { name: 'Sign in to like this item' })
    expect(link.getAttribute('href')).toBe(
      `/login?redirect=${encodeURIComponent('/conventions/a/2027/program')}`,
    )
    expect(api.liked).not.toHaveBeenCalled()
  })

  it('leads a session waiting for its code to the code screen, not to sign-in', () => {
    api.session.status = 'mfa-required'
    api.session.account = null
    view()

    const link = within(row('Item one')).getByRole('link', {
      name: 'Finish signing in to like this item',
    })
    expect(link.getAttribute('href')).toBe(
      `/auth/mfa?redirect=${encodeURIComponent('/conventions/a/2027/program')}`,
    )
  })

  it('offers no new like once the edition has ended, and still lets a like go', async () => {
    api.liked.mockResolvedValue([{ id: 'two' }])
    view({ ended: true })

    expect(
      await within(row('Item two')).findByRole('button', { name: 'Remove the like' }),
    ).toBeDefined()
    expect(within(row('Item one')).queryByRole('button')).toBeNull()
  })

  it('asks a signed-out visitor nothing once the edition has ended', () => {
    api.session.account = null
    view({ ended: true })

    expect(screen.queryByRole('link', { name: 'Sign in to like this item' })).toBeNull()
  })

  it('says once that the likes could not be read, and keeps the programme', async () => {
    api.liked.mockRejectedValue(new ORPCError('server.error', { status: 500 }))
    view()

    expect(await screen.findAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Item one' })).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Like' })).toBeNull()
  })

  it('says when there is no programme yet', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider i18n={i18n}>
          <MemoryRouter>
            <ProgramList
              items={[]}
              timeZone="Europe/Warsaw"
              editionPath="/conventions/a/2027"
              tenantSlug="a"
              editionSlug="2027"
              editionId="edition-1"
              ended={false}
            />
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>,
    )

    expect(screen.getByText('There is no programme yet.')).toBeDefined()
  })
})
