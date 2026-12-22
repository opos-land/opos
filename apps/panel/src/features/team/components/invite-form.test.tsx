import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useEditions } from '../../editions'
import { InviteForm } from './invite-form'

const invite = vi.hoisted(() => vi.fn())

vi.mock('../../editions', () => ({ useEditions: vi.fn() }))
vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({
    access: { isHead: true },
    time: { format: String, fromInput: () => null },
  }),
)
vi.mock('../api/invitations', () => ({ invitationsKey: () => ['invitations'] }))
vi.mock('../api/members', () => ({
  inviteMemberOptions: () => ({ mutationFn: invite }),
  membersKey: () => ['members'],
}))

const spring = { id: 'edition-1', name: 'Spring edition' }

function setEditions(data: (typeof spring)[] | undefined) {
  vi.mocked(useEditions).mockReturnValue({ data } as unknown as ReturnType<typeof useEditions>)
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.mocked(useEditions).mockReset()
  invite.mockReset().mockResolvedValue({ outcome: 'invited', email: 'new@x.test', validUntil: '' })
})

afterEach(cleanup)

describe('InviteForm', () => {
  it('keeps what was typed when the editions arrive after it', async () => {
    const user = userEvent.setup()
    setEditions(undefined)
    const { rerender } = renderWithProviders(<InviteForm />)

    await user.type(screen.getByLabelText('Email'), 'new@x.test')
    setEditions([spring])
    rerender(<InviteForm />)

    expect(await screen.findByLabelText('Edition page in Spring edition')).toBeDefined()
    // The programme is hidden until it is rebuilt: an invitation grants none of it.
    expect(screen.queryByLabelText('Programme in Spring edition')).toBeNull()
    expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('new@x.test')
  })

  // docs/specs/0018-edition-partners.md, R1: the partners of an edition are granted with it.
  it('invites an org to the partners of an edition', async () => {
    const user = userEvent.setup()
    setEditions([spring])
    renderWithProviders(<InviteForm />)

    await user.type(screen.getByLabelText('Email'), 'new@x.test')
    await user.selectOptions(screen.getByLabelText('Edition page in Spring edition'), 'write')
    await user.click(screen.getByRole('button', { name: /invit/i }))

    await vi.waitFor(() => expect(invite).toHaveBeenCalled())
    expect((invite.mock.calls[0]?.[0] as { body: { editions: unknown[] } }).body.editions).toEqual([
      {
        editionId: 'edition-1',
        programAccess: 'none',
        editionPageAccess: 'write',
        ticketsAccess: 'none',
        websiteContentAccess: 'none',
      },
    ])
  })

  it('invites an org with the convention-level permissions it sets, the branding among them', async () => {
    const user = userEvent.setup()
    setEditions([])
    renderWithProviders(<InviteForm />)

    await user.type(screen.getByLabelText('Email'), 'new@x.test')
    await user.selectOptions(screen.getByLabelText('Branding'), 'write')
    await user.selectOptions(screen.getByLabelText('Settings'), 'read')
    await user.click(screen.getByRole('button', { name: /invit/i }))

    await vi.waitFor(() => expect(invite).toHaveBeenCalled())
    expect(invite.mock.calls[0]?.[0]).toEqual({
      body: {
        email: 'new@x.test',
        role: 'org',
        settingsAccess: 'read',
        brandingAccess: 'write',
        shopConfigAccess: 'none',
        expiresAt: null,
        editions: [],
      },
    })
  })

  // Refused, the address has an invitation this list may not hold yet.
  it.each([
    ['sent', () => invite],
    ['refused', () => invite.mockRejectedValue(new Error('pending'))],
  ])('has the list of invitations read anew once one is %s', async (_, answer) => {
    answer()
    const user = userEvent.setup()
    setEditions([])
    const { client } = renderWithProviders(<InviteForm />)
    client.setQueryData(['invitations'], [])

    await user.type(screen.getByLabelText('Email'), 'new@x.test')
    await user.click(screen.getByRole('button', { name: 'Invite' }))

    await vi.waitFor(() => expect(client.getQueryState(['invitations'])?.isInvalidated).toBe(true))
  })
})
