import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type AdminTenant } from '@opos/contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ConventionsPage } from './conventions-page'

vi.mock('../api/conventions', () => ({
  conventionsOptions: () => ({ queryKey: ['admin', 'tenants'] }),
}))

const convention = (override: Partial<AdminTenant>): AdminTenant => ({
  id: '00000000-0000-4000-8000-00000000000a',
  slug: 'convention-a',
  name: 'Convention A',
  defaultLocale: 'pl',
  timezone: 'Europe/Warsaw',
  suspendedAt: null,
  createdAt: '2026-03-01T10:00:00.000Z',
  ...override,
})

function renderPage(conventions: AdminTenant[]) {
  const client = new QueryClient()
  // AdminGate has the answer before the page renders.
  client.setQueryData(['admin', 'tenants'], conventions)
  return render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<ConventionsPage />} />
            <Route path="/conventions/:conventionId" element={<p>the page of the convention</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nProvider>,
  )
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('ConventionsPage', () => {
  it('lists every convention with its web address and whether it is suspended', () => {
    renderPage([
      convention({}),
      convention({
        id: '00000000-0000-4000-8000-00000000000b',
        slug: 'convention-b',
        name: 'Convention B',
        suspendedAt: '2026-04-01T08:00:00.000Z',
      }),
    ])

    expect(screen.getByRole('heading', { level: 1, name: 'Conventions' })).toBeTruthy()
    // The list is an index card, its tab saying what it holds.
    const sheet = screen.getByRole('region', { name: 'Every convention' })
    const [, first, second] = within(sheet).getAllByRole('row')
    expect(within(first!).getByText('Convention A')).toBeTruthy()
    expect(within(first!).getByText('convention-a')).toBeTruthy()
    expect(within(first!).getByText('Active')).toBeTruthy()
    expect(within(second!).getByText('convention-b')).toBeTruthy()
    expect(within(second!).getByText('Suspended')).toBeTruthy()
  })

  // A tenant's dates read in the tenant's time zone, never the browser's
  // (docs/ARCHITECTURE.md, Localization): half past three in the morning, UTC, is still the day
  // before in Los Angeles.
  it('says when each was created, in the time zone of the convention', () => {
    renderPage([
      convention({ timezone: 'America/Los_Angeles', createdAt: '2026-03-01T03:30:00.000Z' }),
    ])

    const [, row] = screen.getAllByRole('row')
    expect(within(row!).getByText('Feb 28, 2026, 7:30 PM')).toBeTruthy()
    expect(within(row!).queryByText('2026-03-01T03:30:00.000Z')).toBeNull()
  })

  it('leads to each convention and to a new one', () => {
    renderPage([convention({})])

    expect(screen.getByRole('link', { name: 'Convention A' }).getAttribute('href')).toBe(
      '/conventions/00000000-0000-4000-8000-00000000000a',
    )
    expect(screen.getByRole('link', { name: 'New convention' }).getAttribute('href')).toBe(
      '/conventions/new',
    )
  })

  it('opens the page of a convention from anywhere in its row', async () => {
    renderPage([convention({})])

    fireEvent.click(screen.getByText('convention-a'))

    expect(await screen.findByText('the page of the convention')).toBeDefined()
  })

  it('says that there is none yet instead of an empty table', () => {
    renderPage([])

    expect(screen.getByText('No convention has been created yet.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('names itself in the browser tab', () => {
    renderPage([])

    expect(document.title).toBe('Conventions · OPOS administration')
  })
})
