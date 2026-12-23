import { i18n } from '@lingui/core'
import { type AdminStatistics, type TenantStatistics } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { StatisticsPage } from './statistics-page'

const readStatistics = vi.hoisted(() => vi.fn())
vi.mock('../api/statistics', () => ({
  statisticsOptions: () => ({ queryKey: ['admin', 'statistics'], queryFn: readStatistics }),
}))

// The oldest report is told in the time zone of the browser: the tests set one of their own.
vi.mock('../../../shared/lib/time-zone', () => ({ browserTimeZone: () => 'UTC' }))

const row = (override: Partial<TenantStatistics> = {}): TenantStatistics => ({
  id: '00000000-0000-4000-8000-00000000000a',
  name: 'Convention A',
  timezone: 'Europe/Warsaw',
  suspended: false,
  stage: 'open-shop',
  nearestEdition: {
    startsAt: '2027-06-01T08:00:00.000Z',
    endsAt: '2027-06-03T18:00:00.000Z',
    isPublished: true,
  },
  fileBytes: 5 * 1024 * 1024,
  ...override,
})

const months = Array.from({ length: 12 }, (_, index) => ({
  month: new Date(Date.UTC(2026, 3 + index, 1)).toISOString().slice(0, 7),
  accounts: index === 11 ? 7 : 0,
}))

const statistics = (override: Partial<AdminStatistics> = {}): AdminStatistics => ({
  waiting: { openReports: 2, oldestOpenReportAt: '2027-03-01T10:00:00.000Z', reviewRequests: 1 },
  tenants: {
    active: 8,
    suspended: 3,
    recent: 4,
    withEdition: 6,
    withPublishedEdition: 5,
    withOpenShop: 2,
  },
  editions: { coming: 11, underWay: 12, past: 13, unpublished: 14 },
  accounts: {
    confirmed: 1200,
    unconfirmed: 31,
    twoFactor: 300,
    publishedProfiles: 60,
    recent: 41,
    recentBefore: 25,
  },
  months,
  tenantRows: [row()],
  ...override,
})

const empty: AdminStatistics = {
  waiting: { openReports: 0, oldestOpenReportAt: null, reviewRequests: 0 },
  tenants: {
    active: 0,
    suspended: 0,
    recent: 0,
    withEdition: 0,
    withPublishedEdition: 0,
    withOpenShop: 0,
  },
  editions: { coming: 0, underWay: 0, past: 0, unpublished: 0 },
  accounts: {
    confirmed: 0,
    unconfirmed: 0,
    twoFactor: 0,
    publishedProfiles: 0,
    recent: 0,
    recentBefore: 0,
  },
  months: months.map(({ month }) => ({ month, accounts: 0 })),
  tenantRows: [],
}

const renderPage = () =>
  renderWithProviders(
    <Routes>
      <Route path="/statistics" element={<StatisticsPage />} />
      <Route path="/conventions/:conventionId" element={<p>the page of the convention</p>} />
      <Route path="/profile-reports" element={<p>the reports of profiles</p>} />
    </Routes>,
    { url: '/statistics' },
  )

/** The number a tile shows, with what stands under it, found by the tile's label in its section. */
async function tile(section: string, label: string) {
  await screen.findAllByRole('term')
  const region = screen.getByRole('region', { name: section })
  const term = within(region)
    .getAllByRole('term')
    .find((node) => node.textContent === label)
  if (!term) throw new Error(`No tile ${label} in ${section}`)
  return within(term.parentElement!)
    .getAllByRole('definition')
    .map((node) => node.textContent)
}

/** jsdom lays nothing out, and a chart whose box has no size draws nothing. */
function sizeTheChart() {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(224)
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  readStatistics.mockReset()
  readStatistics.mockResolvedValue(statistics())
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

describe('StatisticsPage', () => {
  it('says what waits for an admin, and leads to each list', async () => {
    renderPage()

    expect(await tile('Waiting for an administrator', 'Open profile reports')).toEqual([
      '2',
      'The oldest is from Mar 1, 2027',
    ])
    expect(await tile('Waiting for an administrator', 'Reviews requested')).toEqual(['1'])
    expect(screen.getByRole('link', { name: 'Reviews requested' }).getAttribute('href')).toBe(
      '/profiles',
    )
    await userEvent.click(screen.getByRole('link', { name: 'Open profile reports' }))
    expect(await screen.findByText('the reports of profiles')).toBeTruthy()
  })

  it('counts the conventions, and how many of the active ones reached each stage', async () => {
    renderPage()

    expect(await tile('Conventions', 'Active')).toEqual(['8'])
    expect(await tile('Conventions', 'Suspended')).toEqual(['3'])
    expect(await tile('Conventions', 'New in the last 30 days')).toEqual(['4'])
    expect(await tile('Conventions', 'With an edition')).toEqual(['6', '75% of the active ones'])
    expect(await tile('Conventions', 'With a published edition')).toEqual([
      '5',
      '63% of the active ones',
    ])
    expect(await tile('Conventions', 'With an open shop')).toEqual(['2', '25% of the active ones'])
  })

  it('counts the editions by when they take place', async () => {
    renderPage()

    expect(await tile('Editions', 'Coming')).toEqual(['11'])
    expect(await tile('Editions', 'Under way')).toEqual(['12'])
    expect(await tile('Editions', 'Past')).toEqual(['13'])
    expect(await tile('Editions', 'Not published')).toEqual(['14'])
  })

  it('counts the accounts, the new ones against the 30 days before', async () => {
    renderPage()

    expect(await tile('Accounts', 'Confirmed')).toEqual(['1,200'])
    expect(await tile('Accounts', 'Not confirmed')).toEqual(['31'])
    expect(await tile('Accounts', 'With two-factor authentication')).toEqual([
      '300',
      '25% of the confirmed ones',
    ])
    expect(await tile('Accounts', 'With a published profile')).toEqual([
      '60',
      '5% of the confirmed ones',
    ])
    expect(await tile('Accounts', 'New in the last 30 days')).toEqual([
      '41',
      '25 in the 30 days before',
    ])
  })

  // The chart draws nothing in jsdom, which gives it no size: the table under it says the same.
  it('tells the new accounts of each month in a table too', async () => {
    renderPage()

    const table = await screen.findByRole('table', { name: 'New accounts of each month' })
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(13)
    expect(rows[1]!.textContent).toBe('April 20260')
    expect(rows[12]!.textContent).toBe('March 20277')
  })

  it('names the months under the chart in the language the admin changes to', async () => {
    sizeTheChart()
    const { container } = renderPage()
    await screen.findByRole('table', { name: 'New accounts of each month' })
    const lastMonth = () =>
      [...container.querySelectorAll('.recharts-xAxis-tick-labels text')].at(-1)?.textContent
    expect(lastMonth()).toBe('Mar')

    act(() => i18n.loadAndActivate({ locale: 'pl', messages: {} }))

    expect(lastMonth()).toBe('mar')
  })

  // The chart is hidden from a screen reader, which the table serves: a stop in it would say nothing.
  it('names the month under the pointer in full, with its new accounts', async () => {
    sizeTheChart()
    const { container } = renderPage()
    await screen.findByRole('table', { name: 'New accounts of each month' })

    fireEvent.mouseMove(container.querySelector('.recharts-wrapper')!, {
      clientX: 850,
      clientY: 100,
    })

    const tooltip = await waitFor(() => {
      const shown = container.querySelector('.recharts-tooltip-wrapper')
      expect(shown?.textContent).not.toBe('')
      return shown
    })
    expect(tooltip?.textContent).toBe('March 2027New accounts: 7')
    // The band behind the bar has no outline: recharts' own is white on the dark card.
    expect(container.querySelector('.recharts-tooltip-cursor')?.getAttribute('stroke')).toBe('none')
  })

  it('leaves nothing in the hidden chart for the keyboard to stop at', async () => {
    sizeTheChart()
    const { container } = renderPage()
    await screen.findByRole('table', { name: 'New accounts of each month' })

    expect(container.querySelectorAll('[aria-hidden] svg.recharts-surface')).toHaveLength(1)
    expect(container.querySelectorAll('[aria-hidden] [tabindex="0"]')).toHaveLength(0)
  })

  it('lists every convention with its stage, its nearest edition and its files, in the order given', async () => {
    readStatistics.mockResolvedValue(
      statistics({
        tenantRows: [
          row({ name: 'Convention Z' }),
          row({
            id: '00000000-0000-4000-8000-00000000000b',
            name: 'Convention B',
            // Half past three in the morning, UTC, is still the day before in Los Angeles.
            timezone: 'America/Los_Angeles',
            stage: 'published',
            nearestEdition: {
              startsAt: '2027-07-10T03:30:00.000Z',
              endsAt: '2027-07-12T03:30:00.000Z',
              isPublished: false,
            },
          }),
          row({
            id: '00000000-0000-4000-8000-00000000000c',
            name: 'Convention C',
            suspended: true,
            stage: 'no-edition',
            nearestEdition: null,
            fileBytes: 0,
          }),
        ],
      }),
    )
    renderPage()

    await screen.findByRole('link', { name: 'Convention Z' })
    const region = screen.getByRole('region', { name: 'Every convention' })
    const table = within(region).getByRole('table')
    const cells = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((line) =>
        within(line)
          .getAllByRole('cell')
          .map((cell) => cell.textContent?.replace(/\s/g, ' ')),
      )
    expect(cells).toEqual([
      ['Convention Z', 'Shop open', 'Jun 1 – 3, 2027', '5 MB'],
      ['Convention B', 'Edition published', 'Jul 9 – 11, 2027Not published', '5 MB'],
      ['Convention C', 'Suspended', '—', '0 bytes'],
    ])
  })

  it('names the stage of a convention that stands still', async () => {
    readStatistics.mockResolvedValue(
      statistics({
        tenantRows: [
          row({ stage: 'no-edition', nearestEdition: null }),
          row({ id: '00000000-0000-4000-8000-00000000000b', stage: 'edition' }),
        ],
      }),
    )
    renderPage()

    expect(await screen.findByText('No edition')).toBeTruthy()
    expect(screen.getByText('Edition not published')).toBeTruthy()
  })

  it('opens the page of a convention from anywhere in its row', async () => {
    renderPage()

    await userEvent.click(await screen.findByText('Shop open'))

    expect(await screen.findByText('the page of the convention')).toBeTruthy()
  })

  it('stands with nothing to count: no share of none, no oldest report, no empty table', async () => {
    readStatistics.mockResolvedValue(empty)
    renderPage()

    expect(await tile('Waiting for an administrator', 'Open profile reports')).toEqual(['0'])
    expect(await tile('Conventions', 'With an edition')).toEqual(['0'])
    expect(await tile('Accounts', 'With a published profile')).toEqual(['0'])
    expect(screen.getByText('No convention has been created yet.')).toBeTruthy()
    const conventions = screen.getByRole('region', { name: 'Every convention' })
    expect(within(conventions).queryByRole('table')).toBeNull()
  })

  it('says what is in no number: what was deleted, and what the conventions sell', async () => {
    renderPage()

    expect(await screen.findByText(/A deleted account or convention is in no number/)).toBeTruthy()
    expect(screen.getByText(/What the conventions sell is not counted/)).toBeTruthy()
  })

  it('shows a wait first, under its own title', () => {
    readStatistics.mockReturnValue(new Promise(() => {}))
    renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Statistics' })).toBeTruthy()
    expect(screen.getByRole('status')).toBeTruthy()
    expect(document.title).toBe('Statistics · OPOS administration')
  })

  it('draws every section under its own title while it waits, and announces one wait', () => {
    readStatistics.mockReturnValue(new Promise(() => {}))
    renderPage()

    expect(screen.getAllByRole('heading', { level: 2 }).map((title) => title.textContent)).toEqual([
      'Waiting for an administrator',
      'Conventions',
      'Editions',
      'Accounts',
      'New accounts by month',
      'Every convention',
    ])
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('keeps the numbers it has when reading them again fails, and says that it did', async () => {
    const { client } = renderPage()
    expect(await tile('Conventions', 'Active')).toEqual(['8'])

    readStatistics.mockRejectedValue(new ORPCError('server.unavailable', { status: 503 }))
    await act(() => client.refetchQueries())

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(await tile('Conventions', 'Active')).toEqual(['8'])
  })

  it('says so when the numbers cannot be read', async () => {
    readStatistics.mockRejectedValue(new ORPCError('server.unavailable', { status: 503 }))
    renderPage()

    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})
