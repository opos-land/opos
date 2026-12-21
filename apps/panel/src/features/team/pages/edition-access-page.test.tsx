import { i18n } from '@lingui/core'
import { type EditionMember, type Member, type PendingInvitation } from '@opos/contract'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { type SessionState, useSession } from '../../../shared/lib/session'
import { useEditionBySlug } from '../../editions'
import { EditionAccessPage } from './edition-access-page'

const members = vi.hoisted(() => vi.fn())
const editionMembers = vi.hoisted(() => vi.fn())
const putEditionMember = vi.hoisted(() => vi.fn())
const invited = vi.hoisted(() => vi.fn())

vi.mock('../../editions', () => ({ useEditionBySlug: vi.fn() }))
vi.mock('../../tenants', async () => {
  const { NoPermissionView } = await import('../../../shared/ui')
  const { tenantsMock } = await import('../../../../test/tenant')
  return {
    ...tenantsMock({ access: { settings: 'write' } }),
    RequireAccess: ({ allowed, children }: { allowed: boolean; children: ReactNode }) =>
      allowed ? children : <NoPermissionView />,
    membershipsKey: () => ['memberships'],
  }
})
vi.mock('../api/members', () => ({
  membersOptions: () => ({ queryKey: ['members'], queryFn: members }),
  editionMembersOptions: () => ({ queryKey: ['edition-members'], queryFn: editionMembers }),
  editionMembersKey: () => ['edition-members'],
  putEditionMemberOptions: () => ({ mutationFn: putEditionMember }),
  removeEditionMemberOptions: () => ({ mutationFn: vi.fn() }),
}))

vi.mock('../api/invitations', () => ({
  invitationsOptions: () => ({ queryKey: ['invitations'], queryFn: invited }),
  invitationsKey: () => ['invitations'],
}))

const none = { settingsAccess: 'none', brandingAccess: 'none', shopConfigAccess: 'none' } as const

const member = (
  id: string,
  role: Member['role'],
  firstName: string,
  lastName: string,
  publicName: string | null,
): Member => ({
  id: `m-${id}`,
  account: { id: `a-${id}`, email: `${id}@x.test`, firstName, lastName, publicName },
  role,
  ...none,
  expiresAt: null,
  expired: false,
})

const head = member('hanna', 'head', 'Hanna', 'Head', 'Hanna H.')
const named = member('tom', 'org', 'Tom', 'Baker', 'Mapmaker Tom')
const anonymous = member('ola', 'org', 'Ola', 'Nowak', null)

const access: EditionMember = {
  tenantMembershipId: named.id,
  account: named.account,
  programAccess: 'write',
  websiteContentAccess: 'none',
  editionPageAccess: 'none',
  ticketsAccess: 'read',
}

const view = () =>
  renderWithProviders(<EditionAccessPage />, {
    url: '/convention-a/editions/2027/access',
    path: '/:tenantSlug/editions/:editionSlug/access',
  })

const row = (name: RegExp) => screen.findByRole('row', { name })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  members.mockReset()
  members.mockResolvedValue([head, named, anonymous])
  editionMembers.mockReset()
  editionMembers.mockResolvedValue([access])
  invited.mockReset().mockResolvedValue([])
  putEditionMember.mockReset().mockResolvedValue(access)
  vi.mocked(useEditionBySlug).mockReturnValue({
    edition: { id: 'edition-1', name: 'Convention A 2027', slug: '2027' },
    isPending: false,
    isError: false,
    error: null,
  } as unknown as ReturnType<typeof useEditionBySlug>)
  useSession.setState({
    status: 'ready',
    account: { id: 'a-self' } as SessionState['account'],
  })
})

afterEach(cleanup)

describe('EditionAccessPage', () => {
  it("shows each organizer's public name beside the first and last name", async () => {
    view()

    const tom = await row(/Tom Baker/)
    expect(within(tom).getAllByRole('cell')[0]?.textContent).toBe('Mapmaker Tom')
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Member',
      'Public name',
      'Edition page',
      'Tickets',
      'Actions',
    ])
  })

  // docs/specs/0018-edition-partners.md, R1: the partners are set beside the other permissions.
  // The programme is hidden until it is rebuilt: its level is kept as it is.
  it("saves an organizer's partners with the rest of the edition access", async () => {
    const user = userEvent.setup()
    view()

    const tom = await row(/Tom Baker/)
    expect(within(tom).queryByLabelText('Programme of Tom Baker')).toBeNull()
    await user.selectOptions(within(tom).getByLabelText('Edition page of Tom Baker'), 'write')
    await user.click(within(tom).getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(putEditionMember).toHaveBeenCalled())
    expect(putEditionMember.mock.calls[0]?.[0]).toEqual({
      params: { editionId: 'edition-1', tenantMembershipId: named.id },
      body: {
        programAccess: 'write',
        editionPageAccess: 'write',
        ticketsAccess: 'read',
        websiteContentAccess: 'none',
      },
    })
    // The invitations the member sent may no longer work, or work again.
    await vi.waitFor(() => expect(invited).toHaveBeenCalledTimes(2))
  })

  it('shows an organizer with no public name as Anon', async () => {
    view()

    expect(within(await row(/Ola Nowak/)).getAllByRole('cell')[0]?.textContent).toBe('Anon')
  })

  it("shows a head organizer's public name beside the first and last name", async () => {
    view()

    const item = (await screen.findByText(/Hanna Head/)).closest('li')
    expect(item?.textContent).toContain('Public name: Hanna H.')
  })
})

describe('the invitations to an edition', () => {
  const noEdition = {
    programAccess: 'none',
    websiteContentAccess: 'none',
    editionPageAccess: 'none',
    ticketsAccess: 'none',
  } as const
  const sent = (email: string, values: Partial<PendingInvitation>): PendingInvitation => ({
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

  it('show those that open this edition, with the access here and a way to the team', async () => {
    invited.mockResolvedValue([
      sent('gate@x.test', {
        editions: [{ editionId: 'edition-1', ...noEdition, ticketsAccess: 'write' }],
      }),
      sent('chief@x.test', { role: 'head', state: 'expired' }),
      sent('elsewhere@x.test', {
        editions: [{ editionId: 'edition-2', ...noEdition, ticketsAccess: 'write' }],
      }),
      sent('nothing@x.test', { editions: [{ editionId: 'edition-1', ...noEdition }] }),
    ])
    view()

    const section = await screen.findByRole('region', { name: 'Invited' })
    const rows = within(section).getAllByRole('row').slice(1)
    expect(rows.map((element) => within(element).getByRole('rowheader').textContent)).toEqual([
      'gate@x.test',
      'chief@x.test',
    ])
    expect(
      within(rows[0]!)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['No access', 'Write', 'at 2099-01-08T00:00:00.000Z'])
    expect(
      within(rows[1]!)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['Full access', 'Full access', 'at 2099-01-08T00:00:00.000Zexpired'])
    expect(within(section).queryAllByRole('button')).toEqual([])
    expect(within(section).getByRole('link', { name: 'the team page' }).getAttribute('href')).toBe(
      '/convention-a/settings/team',
    )
  })

  it('are not shown while none opens it', async () => {
    view()
    await row(/Tom Baker/)
    await vi.waitFor(() => expect(invited).toHaveBeenCalled())

    expect(screen.queryByRole('region', { name: 'Invited' })).toBeNull()
  })

  it('say that they could not be read', async () => {
    invited.mockRejectedValue(new Error('down'))
    view()

    const section = await screen.findByRole('region', { name: 'Invited' })
    expect(within(section).getByRole('alert')).toBeDefined()
  })
})
