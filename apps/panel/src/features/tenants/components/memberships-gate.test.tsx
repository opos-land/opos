import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setMemberships } from '../model/permissions'
import { MembershipsGate } from './memberships-gate'

const load = vi.fn<() => Promise<unknown>>()

vi.mock('../api/tenants', () => ({
  membershipsOptions: () => ({
    queryKey: ['account', 'me', 'memberships'],
    queryFn: () => load(),
    retry: false,
  }),
}))

const view = () =>
  render(
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MembershipsGate>
          <p>the pages</p>
        </MembershipsGate>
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

describe('MembershipsGate', () => {
  it("shows the frame's skeleton while the memberships are read, then the children", async () => {
    load.mockResolvedValue([])
    const { container } = view()

    expect(container.querySelector('[data-slot=skeleton-sidebar]')).not.toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByText('the pages')).toBeNull()

    expect(await screen.findByText('the pages')).toBeDefined()
    expect(container.querySelector('[data-slot=skeleton-sidebar]')).toBeNull()
  })
})
