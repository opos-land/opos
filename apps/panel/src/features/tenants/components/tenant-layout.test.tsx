import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type Membership } from '@opos/contract'
import { ORPCError } from '@orpc/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider, TooltipProvider } from '../../../shared/ui'
import { setMemberships } from '../model/permissions'
import { TenantLayout } from './tenant-layout'

const load = vi.fn<() => Promise<unknown>>()

vi.mock('../api/tenants', () => ({
  tenantOptions: () => ({
    queryKey: ['tenant', 'convention-a', 'current'],
    queryFn: () => load(),
    retry: false,
  }),
  editionListOptions: () => ({
    queryKey: ['tenant', 'convention-a', 'editions'],
    queryFn: () => [],
  }),
  membershipsKey: () => ['account', 'me', 'memberships'],
}))
// The account menu of the frame has tests of its own.
vi.mock('../../account', () => ({ NavUser: () => null }))

const membership = (suspended: boolean): Membership => ({
  tenant: { id: 'tenant-a', slug: 'convention-a', name: 'Convention A', suspended },
  role: 'head',
  settingsAccess: 'none',
  brandingAccess: 'none',
  shopConfigAccess: 'none',
  expiresAt: null,
  editions: [],
})

const tenant = {
  id: 'tenant-a',
  slug: 'convention-a',
  name: 'Convention A',
  defaultLocale: 'pl',
  timezone: 'Europe/Warsaw',
}

const view = () =>
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/convention-a/settings']}>
          <TooltipProvider>
            <SidebarProvider>
              <Routes>
                <Route path="/:tenantSlug" element={<TenantLayout />}>
                  <Route path="settings" element={<p>the settings of the convention</p>} />
                </Route>
              </Routes>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  load.mockReset()
})

afterEach(() => {
  cleanup()
  setMemberships(null)
})

describe('TenantLayout', () => {
  it('waits in the frame, with a skeleton for the page, while the tenant is read', () => {
    setMemberships([membership(false)])
    load.mockReturnValue(new Promise(() => {}))
    view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.getByRole('button', { name: 'Toggle Sidebar' })).toBeDefined()
  })

  it('pictures the menu of the area silently while the tenant is read, as the area frame does', () => {
    setMemberships([membership(false)])
    load.mockReturnValue(new Promise(() => {}))
    view()

    // Five items of the menu stand hidden beside the switcher's own.
    const hidden = screen
      .getAllByRole('listitem', { hidden: true })
      .filter((item) => item.closest('[aria-hidden=true]'))
    expect(hidden).toHaveLength(5)
    // The label row above them is a block in the hidden picture: no role reaches it.
    const menu = hidden[0]!.closest('[data-slot=skeleton-menu]')!
    expect(menu.querySelector('[data-sidebar=group-label] [data-slot=skeleton]')).not.toBeNull()
    // The page's wait is the one status: the menu's picture adds none.
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('draws no menu beside the screen that says the member has no permissions', async () => {
    setMemberships([])
    view()

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(
      screen
        .queryAllByRole('listitem', { hidden: true })
        .filter((item) => item.closest('[aria-hidden=true]')),
    ).toHaveLength(0)
  })

  it('opens the pages of a convention the member is in', async () => {
    setMemberships([membership(false)])
    load.mockResolvedValue(tenant)
    view()

    expect(await screen.findByText('the settings of the convention')).toBeDefined()
  })

  // Suspended by the admin (docs/PRODUCT.md, Business model): its organizers see that and nothing
  // of the convention, and the API is not even asked.
  it('shows only that a suspended convention is suspended, asking the API nothing', async () => {
    setMemberships([membership(true)])
    view()

    expect(
      await screen.findByRole('heading', { name: 'This convention is suspended' }),
    ).toBeDefined()
    // The heading says that it is suspended; the text below it does not say so again.
    expect(screen.getByText('Contact the OPOS administrators to learn more.')).toBeDefined()
    expect(screen.queryByText('the settings of the convention')).toBeNull()
    expect(load).not.toHaveBeenCalled()
    expect(document.title).toBe('This convention is suspended · OPOS panel')
  })

  it('shows the same when the convention was suspended since the memberships were read', async () => {
    setMemberships([membership(false)])
    load.mockRejectedValue(new ORPCError('tenant.suspended', { status: 403 }))
    view()

    expect(
      await screen.findByRole('heading', { name: 'This convention is suspended' }),
    ).toBeDefined()
    expect(screen.queryByText('the settings of the convention')).toBeNull()
  })

  it('still answers an account outside the team with "no permissions"', async () => {
    setMemberships([])
    view()

    expect(await screen.findByRole('heading', { name: 'No permissions' })).toBeDefined()
    expect(load).not.toHaveBeenCalled()
  })
})
