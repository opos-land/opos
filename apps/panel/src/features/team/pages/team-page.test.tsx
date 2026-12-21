import { i18n } from '@lingui/core'
import { type Member, type PendingInvitation } from '@opos/contract'
import { cleanup, screen, within } from '@testing-library/react'
import { type ReactNode } from 'react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type Levels } from '../../../../test/tenant'
import { type SessionState, useSession } from '../../../shared/lib/session'
import { TeamPage } from './team-page'

const list = vi.hoisted(() => vi.fn())
const invited = vi.hoisted(() => vi.fn())
const resend = vi.hoisted(() => vi.fn())
const withdraw = vi.hoisted(() => vi.fn())
const access = vi.hoisted<Partial<Levels>>(() => ({ settings: 'none', isHead: false }))

vi.mock('../../tenants', async () => {
  const { NoPermissionView } = await import('../../../shared/ui')
  const { tenantsMock } = await import('../../../../test/tenant')
  return {
    ...tenantsMock({ access, time: { format: () => '1 Jan 2026' } }),
    RequireAccess: ({ allowed, children }: { allowed: boolean; children: ReactNode }) =>
      allowed ? children : <NoPermissionView />,
  }
})
vi.mock('../api/members', () => ({
  membersOptions: () => ({ queryKey: ['members'], queryFn: list }),
}))
vi.mock('../api/invitations', () => ({
  invitationsOptions: () => ({ queryKey: ['invitations'], queryFn: invited }),
  invitationsKey: () => ['invitations'],
  resendInvitationOptions: () => ({ mutationFn: resend }),
  withdrawInvitationOptions: () => ({ mutationFn: withdraw }),
}))

const account = (
  id: string,
  email: string,
  firstName: string,
  lastName: string,
  publicName: string | null,
) => ({
  id,
  email,
  firstName,
  lastName,
  publicName,
})
const none = { settingsAccess: 'none', brandingAccess: 'none', shopConfigAccess: 'none' } as const

const head: Member = {
  id: 'm-head',
  account: account('a-head', 'hanna@x.test', 'Hanna', 'Head', 'Hanna H.'),
  role: 'head',
  ...none,
  expiresAt: null,
  expired: false,
}
const self: Member = {
  id: 'm-self',
  account: account('a-self', 'sam@x.test', 'Sam', 'Self', null),
  role: 'org',
  ...none,
  settingsAccess: 'write',
  expiresAt: null,
  expired: false,
}
const org: Member = {
  id: 'm-org',
  account: account('a-org', 'tom@x.test', 'Tom', 'Baker', 'Mapmaker Tom'),
  role: 'org',
  ...none,
  settingsAccess: 'read',
  expiresAt: '2026-01-01T00:00:00.000Z',
  expired: true,
}

const sent = (email: string, values: Partial<PendingInvitation> = {}): PendingInvitation => ({
  id: `i-${email}`,
  email,
  role: 'org',
  ...none,
  expiresAt: null,
  editions: [],
  sentBy: { id: head.id, account: head.account },
  sentAt: '2026-01-01T00:00:00.000Z',
  validUntil: '2099-01-08T00:00:00.000Z',
  state: 'pending',
  ...values,
})

const view = () =>
  renderWithProviders(
    <Routes>
      <Route path="/convention-a/settings/team" element={<TeamPage />} />
      <Route path="/convention-a/settings/team/:membershipId" element={<p>The member page</p>} />
    </Routes>,
    { url: '/convention-a/settings/team' },
  )

const NO_PERMISSION = /permissions/i
const row = (name: RegExp) => screen.findByRole('row', { name })
const cells = (element: HTMLElement) =>
  within(element)
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  list.mockReset()
  list.mockResolvedValue([head, self, org])
  invited.mockReset().mockResolvedValue([])
  resend.mockReset().mockResolvedValue(undefined)
  withdraw.mockReset().mockResolvedValue(undefined)
  access.branding = 'none'
  access.isHead = false
  useSession.setState({
    status: 'ready',
    account: { id: 'a-self' } as SessionState['account'],
  })
})

afterEach(cleanup)

describe('TeamPage', () => {
  it('shows no team and asks nothing of the API without settings access', () => {
    access.settings = 'none'
    view()

    expect(screen.getByRole('heading', { name: NO_PERMISSION })).toBeDefined()
    expect(list).not.toHaveBeenCalled()
    expect(invited).not.toHaveBeenCalled()
  })

  it('shows a reader the team as a table, with nothing to change', async () => {
    access.settings = 'read'
    view()

    expect(cells(await row(/Tom Baker/))).toEqual([
      'Mapmaker Tom',
      'Organizer',
      'Read',
      'No access',
      'No access',
      '1 Jan 2026expired',
    ])
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Member',
      'Public name',
      'Role',
      'Settings',
      'Branding',
      'Shop',
      'Access until',
    ])
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    expect(document.title).toBe('Team · Convention A · OPOS panel')
  })

  it('gives a head every permission and no end date', async () => {
    access.settings = 'read'
    view()

    expect(cells(await row(/Hanna Head/))).toEqual([
      'Hanna H.',
      'Head organizer',
      'Full access',
      'Full access',
      'Full access',
      'No end date',
    ])
  })

  it('shows a member with no public name as Anon', async () => {
    access.settings = 'read'
    view()

    expect(cells(await row(/Sam Self/))[0]).toBe('Anon')
  })

  it('marks the own membership', async () => {
    access.settings = 'read'
    view()

    expect(within(await row(/Sam Self/)).getByText('(you)')).toBeDefined()
  })

  it('links a writer to the members it may change and to the invitation', async () => {
    access.settings = 'write'
    view()

    const link = await screen.findByRole('link', { name: 'Tom Baker' })
    expect(link.getAttribute('href')).toBe('/convention-a/settings/team/m-org')
    expect(screen.queryByRole('link', { name: 'Hanna Head' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Sam Self' })).toBeNull()
    const invite = screen.getByRole('link', { name: 'Invite to the team' })
    expect(invite.getAttribute('href')).toBe('/convention-a/settings/team/invite')
  })

  it("opens the member's page from anywhere in its row", async () => {
    const user = userEvent.setup()
    access.settings = 'write'
    view()

    await user.click(within(await row(/Tom Baker/)).getByText('Organizer'))

    expect(await screen.findByText('The member page')).toBeDefined()
  })

  it('leaves inert the rows it offers no change to', async () => {
    const user = userEvent.setup()
    access.settings = 'write'
    view()

    await user.click(within(await row(/Sam Self/)).getByText('Organizer'))
    await user.click(within(await row(/Hanna Head/)).getByText('Head organizer'))

    expect(screen.queryByText('The member page')).toBeNull()
    expect(screen.getByRole('table')).toBeDefined()
  })

  it('links a head to another head', async () => {
    access.settings = 'write'
    access.isHead = true
    view()

    const link = await screen.findByRole('link', { name: 'Hanna Head' })
    expect(link.getAttribute('href')).toBe('/convention-a/settings/team/m-head')
  })
})

describe('the invitations of the team', () => {
  const invitations = () => screen.findByRole('region', { name: 'Invitations' })
  const buttons = (element: HTMLElement) =>
    within(element)
      .queryAllByRole('button')
      .map((button) => button.textContent)

  it('are not shown while there is none', async () => {
    access.settings = 'write'
    view()
    await row(/Tom Baker/)
    await vi.waitFor(() => expect(invited).toHaveBeenCalled())

    expect(screen.queryByRole('region', { name: 'Invitations' })).toBeNull()
  })

  it('show a reader who was invited, with what access, by whom and until when', async () => {
    access.settings = 'read'
    invited.mockResolvedValue([
      sent('new@x.test', { settingsAccess: 'read' }),
      sent('chief@x.test', { role: 'head' }),
    ])
    view()

    const section = await invitations()
    expect(cells(within(section).getByRole('row', { name: /new@x.test/ }))).toEqual([
      'Organizer',
      'Read',
      'No access',
      'No access',
      '1 Jan 2026',
    ])
    expect(cells(within(section).getByRole('row', { name: /chief@x.test/ }))).toEqual([
      'Head organizer',
      'Full access',
      'Full access',
      'Full access',
      '1 Jan 2026',
    ])
    expect(within(section).getAllByText('Sent by: Hanna Head')).toHaveLength(2)
    expect(buttons(section)).toEqual([])
  })

  it('tell the one that expired and the one whose sender may no longer send it', async () => {
    access.settings = 'read'
    invited.mockResolvedValue([
      sent('late@x.test', { state: 'expired' }),
      sent('orphan@x.test', { state: 'sender-not-allowed' }),
    ])
    view()

    expect(within(await row(/late@x.test/)).getByText('expired')).toBeDefined()
    const orphan = await row(/orphan@x.test/)
    expect(within(orphan).getByText('not working')).toBeDefined()
    expect(
      within(orphan).getByText('Whoever sent this invitation can no longer grant this access.'),
    ).toBeDefined()
  })

  it('offer a writer only what the API would let through', async () => {
    access.settings = 'write'
    invited.mockResolvedValue([
      sent('mine@x.test'),
      sent('above@x.test', { brandingAccess: 'read' }),
      sent('chief@x.test', { role: 'head' }),
      sent('ended@x.test', { state: 'expired', expiresAt: '2020-01-01T00:00:00.000Z' }),
    ])
    view()

    expect(buttons(await row(/mine@x.test/))).toEqual(['Send again', 'Withdraw'])
    expect(buttons(await row(/above@x.test/))).toEqual(['Withdraw'])
    expect(buttons(await row(/chief@x.test/))).toEqual([])
    expect(buttons(await row(/ended@x.test/))).toEqual(['Withdraw'])
  })

  it('are sent again at a press, and read anew', async () => {
    access.settings = 'write'
    invited.mockResolvedValue([sent('new@x.test')])
    const user = userEvent.setup()
    view()

    await user.click(within(await row(/new@x.test/)).getByRole('button', { name: 'Send again' }))

    await vi.waitFor(() => expect(invited).toHaveBeenCalledTimes(2))
    expect(resend.mock.calls[0]![0]).toEqual({ params: { invitationId: 'i-new@x.test' } })
  })

  it('are withdrawn only once the modal is confirmed', async () => {
    access.settings = 'write'
    invited.mockResolvedValueOnce([sent('new@x.test')])
    const user = userEvent.setup()
    view()

    await user.click(within(await row(/new@x.test/)).getByRole('button', { name: 'Withdraw' }))
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Withdraw the invitation for new@x.test?',
    })
    expect(withdraw).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Withdraw' }))

    await vi.waitFor(() => expect(screen.queryByRole('region', { name: 'Invitations' })).toBeNull())
    expect(withdraw.mock.calls[0]![0]).toEqual({ params: { invitationId: 'i-new@x.test' } })
  })

  it.each([
    ['sent again', resend, ['Send again']],
    ['withdrawn', withdraw, ['Withdraw', 'Withdraw']],
  ] as const)('are read anew when one is refused to be %s', async (_, write, presses) => {
    access.settings = 'write'
    invited.mockResolvedValue([sent('new@x.test')])
    write.mockRejectedValue(new Error('gone'))
    const user = userEvent.setup()
    view()

    const [first, confirm] = presses
    await user.click(within(await row(/new@x.test/)).getByRole('button', { name: first }))
    if (confirm) {
      const dialog = await screen.findByRole('alertdialog')
      await user.click(within(dialog).getByRole('button', { name: confirm }))
    }

    await vi.waitFor(() => expect(invited).toHaveBeenCalledTimes(2))
  })

  it('say that they could not be read', async () => {
    access.settings = 'read'
    invited.mockRejectedValue(new Error('down'))
    view()

    expect(within(await invitations()).getByRole('alert')).toBeDefined()
    expect(await row(/Tom Baker/)).toBeDefined()
  })
})
