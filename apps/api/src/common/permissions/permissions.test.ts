import { describe, expect, it } from 'vitest'
import { type TenantMembership } from '../als/tenant-context.service'
import { decideEdition, decideTenant, type EditionAccess, seesEdition } from './permissions'

const membership = (overrides: Partial<TenantMembership> = {}): TenantMembership => ({
  id: 'm',
  role: 'org',
  settingsAccess: 'none',
  brandingAccess: 'none',
  shopConfigAccess: 'none',
  expiresAt: null,
  ...overrides,
})

const edition = (overrides: Partial<EditionAccess> = {}): EditionAccess => ({
  programAccess: 'none',
  websiteContentAccess: 'none',
  editionPageAccess: 'none',
  ticketsAccess: 'none',
  ...overrides,
})

describe('decideTenant', () => {
  it('needs a membership', () => {
    expect(decideTenant(null)).toBe('forbidden')
    expect(decideTenant(membership())).toBe('allow')
  })

  it.each([
    ['none', 'read', 'forbidden'],
    ['read', 'read', 'allow'],
    ['read', 'write', 'forbidden'],
    ['write', 'write', 'allow'],
    ['write', 'read', 'allow'],
  ] as const)('settings=%s against %s -> %s', (held, required, decision) => {
    expect(decideTenant(membership({ settingsAccess: held }), 'settings', required)).toBe(decision)
  })

  it('lets a head through everything', () => {
    expect(decideTenant(membership({ role: 'head' }), 'shop', 'write')).toBe('allow')
  })
})

describe('decideEdition', () => {
  it('needs an edition membership unless the account is a head', () => {
    expect(decideEdition(membership(), null, 'program', 'read')).toBe('forbidden')
    expect(decideEdition(membership({ role: 'head' }), null, 'program', 'write')).toBe('allow')
    expect(decideEdition(null, edition({ programAccess: 'write' }), 'program', 'read')).toBe(
      'forbidden',
    )
  })

  it('ignores tenant-level permissions', () => {
    expect(
      decideEdition(membership({ settingsAccess: 'write' }), edition(), 'program', 'read'),
    ).toBe('forbidden')
  })

  it.each([
    ['read', 'read', 'allow'],
    ['read', 'write', 'forbidden'],
    ['write', 'write', 'allow'],
  ] as const)('tickets=%s against %s -> %s', (held, required, decision) => {
    expect(decideEdition(membership(), edition({ ticketsAccess: held }), 'tickets', required)).toBe(
      decision,
    )
  })
  // docs/specs/0018-edition-partners.md, R1-R2: the edition's page, which no other permission grants.
  it.each([
    ['none', 'read', 'forbidden'],
    ['read', 'read', 'allow'],
    ['read', 'write', 'forbidden'],
    ['write', 'write', 'allow'],
  ] as const)('editionPage=%s against %s -> %s', (held, required, decision) => {
    expect(
      decideEdition(membership(), edition({ editionPageAccess: held }), 'editionPage', required),
    ).toBe(decision)
  })

  it("grants the edition's page by no other permission, nor any other by it", () => {
    const everyOther = edition({
      programAccess: 'write',
      websiteContentAccess: 'write',
      ticketsAccess: 'write',
    })
    expect(decideEdition(membership(), everyOther, 'editionPage', 'read')).toBe('forbidden')
    const page = edition({ editionPageAccess: 'write' })
    for (const resource of ['program', 'websiteContent', 'tickets'] as const) {
      expect(decideEdition(membership(), page, resource, 'read')).toBe('forbidden')
    }
  })
})

// docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, W1: the edition opens to whoever
// the panel opens it to.
describe('seesEdition', () => {
  it('needs a membership, and lets a head see every edition', () => {
    expect(seesEdition(null, edition({ ticketsAccess: 'write' }))).toBe(false)
    expect(seesEdition(membership({ role: 'head' }), null)).toBe(true)
  })

  it.each(['read', 'write'] as const)('opens every edition to settings=%s', (level) => {
    expect(seesEdition(membership({ settingsAccess: level }), null)).toBe(true)
  })

  it.each([
    ['websiteContentAccess', 'read'],
    ['editionPageAccess', 'read'],
    ['ticketsAccess', 'read'],
    ['ticketsAccess', 'write'],
  ] as const)('opens the edition to %s=%s in it', (resource, level) => {
    expect(seesEdition(membership(), edition({ [resource]: level }))).toBe(true)
  })

  it('opens none by the programme, by branding or by the shop, nor with no row of the edition', () => {
    expect(seesEdition(membership(), edition({ programAccess: 'write' }))).toBe(false)
    expect(
      seesEdition(membership({ brandingAccess: 'write', shopConfigAccess: 'write' }), edition()),
    ).toBe(false)
    expect(seesEdition(membership(), null)).toBe(false)
  })
})
