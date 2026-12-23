import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { type ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { InvitePage } from './invite-page'

const access = vi.hoisted<Partial<Levels>>(() => ({ settings: 'none', isHead: false }))

vi.mock('../../editions', () => ({ useEditions: () => ({ data: [] }) }))
vi.mock('../../tenants', async () => {
  const { NoPermissionView } = await import('../../../shared/ui')
  const { tenantsMock } = await import('../../../../test/tenant')
  return {
    ...tenantsMock({ access, time: { format: String, fromInput: () => null } }),
    RequireAccess: ({ allowed, children }: { allowed: boolean; children: ReactNode }) =>
      allowed ? children : <NoPermissionView />,
  }
})
vi.mock('../api/invitations', () => ({ invitationsKey: () => ['invitations'] }))
vi.mock('../api/members', () => ({
  inviteMemberOptions: () => ({ mutationFn: vi.fn() }),
  membersKey: () => ['members'],
}))

const view = () => renderWithProviders(<InvitePage />)

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('InvitePage', () => {
  it('is closed to a member who only reads the settings', () => {
    access.settings = 'read'
    view()

    expect(screen.getByRole('heading', { name: /permissions/i })).toBeDefined()
    expect(screen.queryByLabelText('Email')).toBeNull()
  })

  it('holds the invitation and the way back to the team', () => {
    access.settings = 'write'
    view()

    expect(screen.getByRole('heading', { name: 'Invite to the team', level: 1 })).toBeDefined()
    expect(screen.getByRole('region', { name: 'Invitation' })).toBeDefined()
    expect(screen.getByLabelText('Email')).toBeDefined()
    const back = screen.getByRole('link', { name: 'Back to the team' })
    expect(back.getAttribute('href')).toBe('/convention-a/settings/team')
    expect(document.title).toBe('Invite to the team · Convention A · OPOS panel')
  })
})
