import { i18n } from '@lingui/core'
import { type Member, type PendingInvitation } from '@opos/contract'
import { beforeAll, describe, expect, it } from 'vitest'
import { type TenantAccess } from '../../tenants'
import { invitationNotice, mayResend, mayWithdraw, opensEdition } from './invitation'

const member: Member = {
  id: 'm-1',
  account: { id: 'a-1', email: 'ann@x.test', firstName: 'Ann', lastName: 'Lee', publicName: null },
  role: 'org',
  settingsAccess: 'none',
  brandingAccess: 'none',
  shopConfigAccess: 'none',
  expiresAt: null,
  expired: false,
}

const format = (iso: string) => `the tenant's wall clock of ${iso}`

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

describe('invitationNotice', () => {
  it('names the confirmed account that joined at once', () => {
    expect(i18n._(invitationNotice({ outcome: 'added', member }, format))).toBe(
      'Added to the team: Ann Lee. They have been told by email.',
    )
  })

  it('names the address and the end of the link sent to anyone else', () => {
    const sent = {
      outcome: 'invited',
      email: 'new@x.test',
      validUntil: '2027-01-08T10:00:00Z',
    } as const

    expect(i18n._(invitationNotice(sent, format))).toBe(
      "An invitation has gone to new@x.test. Its link works once, until the tenant's wall clock of 2027-01-08T10:00:00Z.",
    )
  })
})

const none = {
  programAccess: 'none',
  websiteContentAccess: 'none',
  editionPageAccess: 'none',
  ticketsAccess: 'none',
} as const

const sent = (values: Partial<PendingInvitation> = {}): PendingInvitation => ({
  id: 'i-1',
  email: 'new@x.test',
  role: 'org',
  settingsAccess: 'none',
  brandingAccess: 'none',
  shopConfigAccess: 'none',
  expiresAt: null,
  editions: [],
  sentBy: { id: member.id, account: member.account },
  sentAt: '2026-01-01T00:00:00.000Z',
  validUntil: '2026-01-08T00:00:00.000Z',
  state: 'pending',
  ...values,
})

/** An org who writes the settings and reads the tickets of every edition, or a head. */
const actor = (values: Partial<TenantAccess> = {}) =>
  ({
    isHead: false,
    settings: 'write',
    branding: 'none',
    shop: 'read',
    edition: () => ({
      program: 'none',
      websiteContent: 'none',
      editionPage: 'none',
      tickets: 'read',
    }),
    ...values,
  }) as TenantAccess

const now = new Date('2026-01-02T00:00:00.000Z')

describe('mayWithdraw', () => {
  it('lets a writer withdraw any but the invitation of a head', () => {
    expect(mayWithdraw(actor(), sent({ brandingAccess: 'write' }))).toBe(true)
    expect(mayWithdraw(actor(), sent({ role: 'head' }))).toBe(false)
    expect(mayWithdraw(actor({ isHead: true }), sent({ role: 'head' }))).toBe(true)
    expect(mayWithdraw(actor({ settings: 'read' }), sent())).toBe(false)
  })
})

describe('mayResend', () => {
  const edition = (values: object) =>
    sent({ editions: [{ editionId: 'edition-1', ...none, ...values }] })

  it('asks of an org all that the invitation grants, on both levels', () => {
    expect(mayResend(actor(), sent({ settingsAccess: 'write' }), now)).toBe(true)
    expect(mayResend(actor(), sent({ shopConfigAccess: 'write' }), now)).toBe(false)
    expect(mayResend(actor(), sent({ brandingAccess: 'read' }), now)).toBe(false)
    expect(mayResend(actor(), edition({ ticketsAccess: 'read' }), now)).toBe(true)
    expect(mayResend(actor(), edition({ ticketsAccess: 'write' }), now)).toBe(false)
    expect(mayResend(actor(), edition({ programAccess: 'read' }), now)).toBe(false)
    expect(mayResend(actor(), edition({ websiteContentAccess: 'read' }), now)).toBe(false)
    expect(mayResend(actor(), edition({ editionPageAccess: 'read' }), now)).toBe(false)
    expect(mayResend(actor(), sent({ role: 'head' }), now)).toBe(false)
    expect(mayResend(actor({ settings: 'read' }), sent(), now)).toBe(false)
  })

  it('is open to a head, but for an access that has ended', () => {
    const head = actor({ isHead: true })
    expect(mayResend(head, sent({ role: 'head' }), now)).toBe(true)
    expect(mayResend(head, sent({ expiresAt: '2026-01-03T00:00:00.000Z' }), now)).toBe(true)
    expect(mayResend(head, sent({ expiresAt: '2026-01-01T00:00:00.000Z' }), now)).toBe(false)
  })
})

describe('opensEdition', () => {
  it('counts what the panel shows in the edition, and every edition of a head', () => {
    const tickets = sent({ editions: [{ editionId: 'edition-1', ...none, ticketsAccess: 'read' }] })
    expect(opensEdition(tickets, 'edition-1')).toBe(true)
    expect(opensEdition(tickets, 'edition-2')).toBe(false)
    const page = sent({
      editions: [{ editionId: 'edition-1', ...none, editionPageAccess: 'read' }],
    })
    expect(opensEdition(page, 'edition-1')).toBe(true)
    expect(opensEdition(sent({ role: 'head' }), 'edition-2')).toBe(true)
    // The programme is hidden in the panel and opens no edition by itself.
    const program = sent({ editions: [{ editionId: 'edition-1', ...none, programAccess: 'read' }] })
    expect(opensEdition(program, 'edition-1')).toBe(false)
  })
})
