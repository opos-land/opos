import { type Membership } from '@opos/contract'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  atLeast,
  membershipFor,
  setMemberships,
  tenantAccess,
  usePermissionStore,
} from './permissions'

const EDITION_2026 = '00000000-0000-4000-8000-000000002026'
const EDITION_2025 = '00000000-0000-4000-8000-000000002025'

const membership = (overrides: Partial<Membership> = {}): Membership => ({
  tenant: {
    id: '00000000-0000-4000-8000-00000000000a',
    slug: 'convention-a',
    name: 'Convention A',
    suspended: false,
  },
  role: 'org',
  settingsAccess: 'none',
  brandingAccess: 'none',
  shopConfigAccess: 'none',
  expiresAt: null,
  editions: [],
  ...overrides,
})

describe('atLeast', () => {
  it('ranks none < read < write', () => {
    expect(atLeast('write', 'read')).toBe(true)
    expect(atLeast('read', 'read')).toBe(true)
    expect(atLeast('read', 'write')).toBe(false)
    expect(atLeast('none', 'read')).toBe(false)
    expect(atLeast('none', 'none')).toBe(true)
  })
})

describe('tenantAccess', () => {
  it('lets a head do everything on both levels, whatever the row holds', () => {
    const access = tenantAccess(membership({ role: 'head' }))

    expect(access.isHead).toBe(true)
    expect(access.settings).toBe('write')
    expect(access.shop).toBe('write')
    expect(access.edition(EDITION_2026)).toEqual({
      program: 'write',
      websiteContent: 'write',
      editionPage: 'write',
      tickets: 'write',
    })
    expect(access.seesEdition(EDITION_2025)).toBe(true)
  })

  it('opens the convention settings to a head and to an org who reads the settings', () => {
    expect(tenantAccess(membership({ role: 'head' })).seesConventionSettings).toBe(true)
    expect(tenantAccess(membership({ settingsAccess: 'read' })).seesConventionSettings).toBe(true)
  })

  it('opens the convention settings on their general section to who reads the settings', () => {
    expect(tenantAccess(membership({ role: 'head' })).settingsEntry).toBe('')
    expect(tenantAccess(membership({ settingsAccess: 'read' })).settingsEntry).toBe('')
    expect(
      tenantAccess(membership({ settingsAccess: 'read', brandingAccess: 'write' })).settingsEntry,
    ).toBe('')
  })

  it('opens the convention settings on the branding to an org who holds the branding alone', () => {
    const access = tenantAccess(membership({ brandingAccess: 'read' }))

    expect(access.branding).toBe('read')
    expect(access.settings).toBe('none')
    expect(access.seesConventionSettings).toBe(true)
    expect(access.settingsEntry).toBe('/branding')
  })

  it('gives a head the branding, whatever the row holds', () => {
    expect(tenantAccess(membership({ role: 'head' })).branding).toBe('write')
  })

  it('keeps the convention settings closed to an org with edition-level permissions only', () => {
    const access = tenantAccess(
      membership({
        editions: [
          {
            editionId: EDITION_2026,
            editionSlug: '2026',
            programAccess: 'write',
            websiteContentAccess: 'none',
            editionPageAccess: 'none',
            ticketsAccess: 'write',
          },
        ],
      }),
    )

    expect(access.seesConventionSettings).toBe(false)
    expect(access.settingsEntry).toBeNull()
  })

  it('opens the convention settings on the shop to an org who holds the shop alone', () => {
    const access = tenantAccess(membership({ shopConfigAccess: 'read' }))

    expect(access.shop).toBe('read')
    expect(access.seesConventionSettings).toBe(true)
    expect(access.settingsEntry).toBe('/shop')
  })

  it('opens them on the branding to an org who holds the branding and the shop', () => {
    const access = tenantAccess(membership({ brandingAccess: 'read', shopConfigAccess: 'write' }))

    expect(access.settingsEntry).toBe('/branding')
  })

  it("reads an org's tenant-level permissions from its membership", () => {
    const access = tenantAccess(membership({ settingsAccess: 'read', shopConfigAccess: 'write' }))

    expect(access.isHead).toBe(false)
    expect(access.settings).toBe('read')
    expect(access.shop).toBe('write')
  })

  it('never turns tenant-level permissions into edition-level access', () => {
    const access = tenantAccess(membership({ settingsAccess: 'write' }))

    expect(access.edition(EDITION_2026).program).toBe('none')
    expect(access.seesEdition(EDITION_2026)).toBe(true)
  })

  it('shows an org without settings only the editions it has access to', () => {
    const access = tenantAccess(
      membership({
        editions: [
          {
            editionId: EDITION_2026,
            editionSlug: '2026',
            programAccess: 'none',
            websiteContentAccess: 'none',
            editionPageAccess: 'none',
            ticketsAccess: 'write',
          },
        ],
      }),
    )

    expect(access.edition(EDITION_2026).tickets).toBe('write')
    expect(access.seesEdition(EDITION_2026)).toBe(true)
    expect(access.seesEdition(EDITION_2025)).toBe(false)
  })

  // The programme is hidden in the panel until it is rebuilt: its level alone opens nothing.
  it('hides an edition whose row grants the programme alone', () => {
    const access = tenantAccess(
      membership({
        editions: [
          {
            editionId: EDITION_2026,
            editionSlug: '2026',
            programAccess: 'write',
            websiteContentAccess: 'none',
            editionPageAccess: 'none',
            ticketsAccess: 'none',
          },
        ],
      }),
    )

    expect(access.seesEdition(EDITION_2026)).toBe(false)
  })

  // docs/specs/0018-edition-partners.md, N1: an org who holds the partners alone sees the edition.
  it('shows an org the edition whose partners it holds, and no more of it', () => {
    const access = tenantAccess(
      membership({
        editions: [
          {
            editionId: EDITION_2026,
            editionSlug: '2026',
            programAccess: 'none',
            websiteContentAccess: 'none',
            editionPageAccess: 'read',
            ticketsAccess: 'none',
          },
        ],
      }),
    )

    expect(access.edition(EDITION_2026)).toEqual({
      program: 'none',
      websiteContent: 'none',
      editionPage: 'read',
      tickets: 'none',
    })
    expect(access.seesEdition(EDITION_2026)).toBe(true)
  })

  it('hides an edition whose row grants nothing', () => {
    const access = tenantAccess(
      membership({
        editions: [
          {
            editionId: EDITION_2026,
            editionSlug: '2026',
            programAccess: 'none',
            websiteContentAccess: 'none',
            editionPageAccess: 'none',
            ticketsAccess: 'none',
          },
        ],
      }),
    )

    expect(access.seesEdition(EDITION_2026)).toBe(false)
  })
})

describe('the permission store', () => {
  beforeEach(() => setMemberships(null))

  it('is empty until the memberships arrive', () => {
    expect(usePermissionStore.getState().memberships).toBeNull()
    expect(membershipFor(usePermissionStore.getState().memberships, 'convention-a')).toBeUndefined()
  })

  it('finds the membership by the tenant slug', () => {
    setMemberships([
      membership(),
      membership({ tenant: { id: 'b', slug: 'convention-b', name: 'B', suspended: false } }),
    ])
    const { memberships } = usePermissionStore.getState()

    expect(membershipFor(memberships, 'convention-b')?.tenant.name).toBe('B')
    expect(membershipFor(memberships, 'convention-c')).toBeUndefined()
  })
})
