import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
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
  renderWithProviders(
    <MembershipsGate>
      <p>the pages</p>
    </MembershipsGate>,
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
    view()

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByText('the pages')).toBeNull()

    expect(await screen.findByText('the pages')).toBeDefined()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
