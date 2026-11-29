import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '../../../shared/lib/session'
import type * as Conventions from '../../conventions'
import type * as Schedule from '../../schedule'
import { LandingPage } from './landing-page'

const api = vi.hoisted(() => ({
  schedule: vi.fn<() => Promise<unknown>>(),
  coming: [] as object[],
  directory: vi.fn<(props: { period: string; planned?: (edition: object) => number }) => void>(),
}))

// The list reads the API and has tests of its own: here it is only where the home page puts it.
vi.mock('../../conventions', async (original) => ({
  ...(await original<typeof Conventions>()),
  EditionDirectory: (props: { period: string; planned?: (edition: object) => number }) => {
    api.directory(props)
    return <div data-testid="edition-directory" data-period={props.period} />
  },
  useListedEditions: () => ({ editions: api.coming }),
  // The map has tests of its own.
  EditionsOnMap: ({ period }: { period: string }) => <div data-testid="map" data-period={period} />,
}))

vi.mock('../../schedule', async (original) => ({
  ...(await original<typeof Schedule>()),
  scheduleOptions: () => ({ queryKey: ['schedule'], queryFn: () => api.schedule() }),
}))

const account = {
  id: 'a',
  email: 'a@x.test',
  firstName: null,
  lastName: null,
  nickname: null,
  nameOrder: 'nickname-middle' as const,
  locale: null,
  theme: null,
  mfaEnabled: false,
}

const tenant = { slug: 'convention-a', name: 'Convention A', timezone: 'Europe/Warsaw' }

const item = (id: string, startsAt: string, endsAt: string) => ({
  id,
  title: `Item ${id}`,
  startsAt,
  endsAt,
  edition: { slug: '2027', name: 'Convention A 2027' },
  tenant,
})

const edition = {
  id: 'e',
  slug: '2027',
  name: 'Convention A 2027',
  startsAt: '2027-02-12T08:00:00.000Z',
  endsAt: '2027-02-14T17:00:00.000Z',
  venueCity: 'Poznań',
  tenant: { ...tenant, logo: null },
}

const view = (path = '/') =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <LandingPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

const plate = () => screen.getByRole('heading', { level: 1 }).closest('header')!

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-30T10:00:00.000Z') })
  useSession.setState({ status: 'ready', account: null })
  api.schedule.mockReset().mockResolvedValue([])
  api.directory.mockReset()
  api.coming = []
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('LandingPage', () => {
  it('tells a visitor what the platform is and offers registration and sign-in in its folder', () => {
    view()

    expect(
      within(plate()).getByRole('heading', { name: 'Fantasy conventions, in one place' }),
    ).toBeDefined()
    expect(
      within(plate()).getByRole('link', { name: 'Create an account' }).getAttribute('href'),
    ).toBe('/register')
    expect(within(plate()).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login',
    )
    expect(api.schedule).not.toHaveBeenCalled()
  })

  it('shows its content and keeps registration and sign-in when the API cannot be asked', () => {
    useSession.setState({ status: 'unavailable', account: null })
    view()

    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeTruthy()
    expect(within(plate()).getByRole('link', { name: 'Sign in' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('tells a visitor what an account gives, and no one who is signed in', async () => {
    view()

    expect(screen.getByRole('heading', { name: 'One account for every convention' })).toBeDefined()
    expect(screen.getAllByText('Your own schedule').length).toBeGreaterThan(0)

    cleanup()
    useSession.setState({ status: 'ready', account })
    view()
    await screen.findByRole('heading', { name: 'Your schedule is still empty' })
    expect(screen.queryByRole('heading', { name: 'One account for every convention' })).toBeNull()
    expect(screen.queryByText('Your own schedule')).toBeNull()
  })

  it('parts what an account gives with one line between the points in its folder, none above or below', () => {
    view()

    const list = within(plate()).getByText('Your own schedule').closest('dl')!
    expect(list.className).toContain('divide-y')
    for (const point of list.children) expect(point.className).not.toMatch(/border-[tb]\b/)
  })

  it('lists the coming editions below its folder, to anyone, and the past ones under their tab', () => {
    view()

    const tabs = within(plate()).getByRole('navigation', { name: 'Editions' })
    expect(within(tabs).getByRole('link', { name: 'Coming' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(within(tabs).getByRole('link', { name: 'Past' }).getAttribute('href')).toBe(
      '/?editions=past',
    )
    const directory = screen.getByTestId('edition-directory')
    expect(directory.getAttribute('data-period')).toBe('coming')
    expect(
      plate().compareDocumentPosition(directory) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // The map shows the same part, below the list.
    const map = screen.getByTestId('map')
    expect(map.getAttribute('data-period')).toBe('coming')
    expect(directory.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    cleanup()
    view('/?editions=past')
    expect(screen.getByTestId('edition-directory').getAttribute('data-period')).toBe('past')
    expect(within(plate()).getByRole('link', { name: 'Past' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(within(plate()).getByRole('link', { name: 'Coming' }).getAttribute('href')).toBe('/')
  })

  it('shows a signed-in account the next items of its schedule, each leading to its page', async () => {
    useSession.setState({ status: 'ready', account })
    api.coming = [edition]
    api.schedule.mockResolvedValue([
      item('d', '2027-02-13T15:00:00.000Z', '2027-02-13T16:00:00.000Z'),
      item('b', '2027-02-12T13:00:00.000Z', '2027-02-12T14:30:00.000Z'),
      item('a', '2027-02-12T09:00:00.000Z', '2027-02-12T10:00:00.000Z'),
      item('c', '2027-02-13T11:30:00.000Z', '2027-02-13T12:30:00.000Z'),
      item('gone', '2027-01-29T09:00:00.000Z', '2027-01-29T10:00:00.000Z'),
    ])
    view()

    await screen.findByRole('heading', { name: 'The next in your schedule' })
    const list = within(plate()).getByRole('list', { name: 'The next in your schedule' })
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/conventions/convention-a/2027/program/a',
      '/conventions/convention-a/2027/program/b',
      '/conventions/convention-a/2027/program/c',
    ])
    // In the convention's time zone, an hour ahead of UTC in February.
    expect(within(links[0]!).getByText('Fri, Feb 12, 10:00 – 11:00 AM')).toBeDefined()
    expect(within(links[0]!).getByText('Item a')).toBeDefined()
    expect(within(plate()).getByText('Convention A 2027 starts in 13 days.')).toBeDefined()
    expect(
      within(plate()).getByRole('link', { name: 'See the whole schedule' }).getAttribute('href'),
    ).toBe('/schedule')
    expect(screen.queryByRole('link', { name: 'Create an account' })).toBeNull()
  })

  it('says of an item under way that it is now, of a later one today, and until when the edition lasts', async () => {
    vi.setSystemTime(new Date('2027-02-13T12:00:00.000Z'))
    useSession.setState({ status: 'ready', account })
    api.coming = [edition]
    api.schedule.mockResolvedValue([
      item('running', '2027-02-13T11:30:00.000Z', '2027-02-13T12:30:00.000Z'),
      item('later', '2027-02-13T15:00:00.000Z', '2027-02-13T16:00:00.000Z'),
    ])
    view()

    await screen.findByRole('heading', { name: 'The next in your schedule' })
    expect(within(plate()).getByText('now, until 1:30 PM')).toBeDefined()
    expect(within(plate()).getByText('today, 4:00 – 5:00 PM')).toBeDefined()
    expect(within(plate()).getByText('Convention A 2027 is under way until Feb 14.')).toBeDefined()
  })

  it('tells an account with nothing liked that its schedule is empty, and one whose items all ended that nothing is ahead', async () => {
    useSession.setState({ status: 'ready', account })
    view()

    await screen.findByRole('heading', { name: 'Your schedule is still empty' })
    expect(screen.queryByRole('link', { name: 'See the whole schedule' })).toBeNull()

    cleanup()
    api.schedule.mockResolvedValue([
      item('gone', '2027-01-29T09:00:00.000Z', '2027-01-29T10:00:00.000Z'),
    ])
    view()
    await screen.findByRole('heading', { name: 'Nothing ahead in your schedule' })
    expect(screen.getByRole('link', { name: 'See the whole schedule' })).toBeDefined()
  })

  it('tells the list how many items of each edition the account liked', async () => {
    useSession.setState({ status: 'ready', account })
    api.schedule.mockResolvedValue([
      item('a', '2027-02-12T09:00:00.000Z', '2027-02-12T10:00:00.000Z'),
      item('b', '2027-02-12T13:00:00.000Z', '2027-02-12T14:30:00.000Z'),
    ])
    view()

    await screen.findByRole('heading', { name: 'The next in your schedule' })
    const { planned } = api.directory.mock.lastCall![0]
    expect(planned!(edition)).toBe(2)
    expect(planned!({ ...edition, slug: '2028' })).toBe(0)
  })

  it('waits for the answer before offering an account or naming a schedule', () => {
    useSession.setState({ status: 'loading', account: null })
    view()

    expect(screen.getByRole('heading', { name: 'Fantasy conventions, in one place' })).toBeDefined()
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Create an account' })).toBeNull()
    expect(screen.getByTestId('edition-directory')).toBeDefined()
  })
})
