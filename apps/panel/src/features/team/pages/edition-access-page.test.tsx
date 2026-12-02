import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type EditionMember, type Member } from '@opos/contract'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type SessionState, useSession } from '../../../shared/lib/session'
import { useEditionBySlug } from '../../editions'
import { EditionAccessPage } from './edition-access-page'

const members = vi.hoisted(() => vi.fn())
const editionMembers = vi.hoisted(() => vi.fn())
const putEditionMember = vi.hoisted(() => vi.fn())

vi.mock('../../editions', () => ({ useEditionBySlug: vi.fn() }))
vi.mock('../../tenants', async () => {
  const { NoPermissionView } = await import('../../../shared/ui')
  const levels = ['none', 'read', 'write']
  return {
    atLeast: (held: string, needed: string) => levels.indexOf(held) >= levels.indexOf(needed),
    RequireAccess: ({ allowed, children }: { allowed: boolean; children: ReactNode }) =>
      allowed ? children : <NoPermissionView />,
    membershipsKey: () => ['memberships'],
    useCurrentTenant: () => ({
      tenant: { slug: 'convention-a', name: 'Convention A' },
      access: { settings: 'write', isHead: false },
      api: {},
    }),
  }
})
vi.mock('../api/members', () => ({
  membersOptions: () => ({ queryKey: ['members'], queryFn: members }),
  editionMembersOptions: () => ({ queryKey: ['edition-members'], queryFn: editionMembers }),
  editionMembersKey: () => ['edition-members'],
  putEditionMemberOptions: () => ({ mutationFn: putEditionMember }),
  removeEditionMemberOptions: () => ({ mutationFn: vi.fn() }),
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
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/convention-a/editions/2027/access']}>
          <Routes>
            <Route
              path="/:tenantSlug/editions/:editionSlug/access"
              element={<EditionAccessPage />}
            />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )

const row = (name: RegExp) => screen.findByRole('row', { name })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  members.mockReset()
  members.mockResolvedValue([head, named, anonymous])
  editionMembers.mockReset()
  editionMembers.mockResolvedValue([access])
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
