import { type Level, type TenantMembership } from '../als/tenant-context.service'

// The permission model of PRODUCT.md 5.

export const rank: Record<Level, number> = { none: 0, read: 1, write: 2 }

export const tenantResources = {
  settings: 'settingsAccess',
  branding: 'brandingAccess',
  shop: 'shopConfigAccess',
} as const

export const editionResources = {
  program: 'programAccess',
  websiteContent: 'websiteContentAccess',
  editionPage: 'editionPageAccess',
  tickets: 'ticketsAccess',
} as const

export type TenantResource = keyof typeof tenantResources
export type EditionResource = keyof typeof editionResources

export type EditionAccess = Record<(typeof editionResources)[EditionResource], Level>

export type Requirement =
  | { kind: 'account'; resource?: undefined; level?: undefined }
  | { kind: 'tenant'; resource?: undefined; level?: undefined }
  | { kind: 'tenant'; resource: TenantResource; level: Level }
  | { kind: 'edition'; resource: EditionResource; level: Level; param: string }

export type Decision = 'allow' | 'forbidden'

/** A membership at all, or a tenant-level permission of at least `level`; a head passes. */
export function decideTenant(
  membership: TenantMembership | null,
  resource?: TenantResource,
  level: Level = 'read',
): Decision {
  if (!membership) return 'forbidden'
  if (membership.role === 'head' || !resource) return 'allow'
  return rank[membership[tenantResources[resource]]] >= rank[level] ? 'allow' : 'forbidden'
}

/**
 * Whether the edition opens to the membership, as the panel opens it: to a head, to settings read
 * access, or to read access to the website content, the edition page or the tickets of the
 * edition. The programme opens none (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md,
 * W1).
 */
export function seesEdition(
  membership: TenantMembership | null,
  editionAccess: EditionAccess | null,
): boolean {
  if (!membership) return false
  if (membership.role === 'head' || rank[membership.settingsAccess] >= rank.read) return true
  if (!editionAccess) return false
  return (['websiteContentAccess', 'editionPageAccess', 'ticketsAccess'] as const).some(
    (resource) => rank[editionAccess[resource]] >= rank.read,
  )
}

/** An edition-level permission of at least `level` in an edition of the tenant; a head passes. */
export function decideEdition(
  membership: TenantMembership | null,
  editionAccess: EditionAccess | null,
  resource: EditionResource,
  level: Level,
): Decision {
  if (!membership) return 'forbidden'
  if (membership.role === 'head') return 'allow'
  if (!editionAccess) return 'forbidden'
  return rank[editionAccess[editionResources[resource]]] >= rank[level] ? 'allow' : 'forbidden'
}
