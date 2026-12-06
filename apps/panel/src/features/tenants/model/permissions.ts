import { type Membership } from '@opos/contract'
import { create } from 'zustand'

export type Level = 'none' | 'read' | 'write'

const rank: Record<Level, number> = { none: 0, read: 1, write: 2 }

/** A level passes a requirement with that level or a higher one. */
export const atLeast = (level: Level, required: Level) => rank[level] >= rank[required]

export interface EditionAccess {
  program: Level
  websiteContent: Level
  editionPage: Level
  tickets: Level
}

const NO_EDITION_ACCESS: EditionAccess = {
  program: 'none',
  websiteContent: 'none',
  editionPage: 'none',
  tickets: 'none',
}
const HEAD_EDITION_ACCESS: EditionAccess = {
  program: 'write',
  websiteContent: 'write',
  editionPage: 'write',
  tickets: 'write',
}

/**
 * What the member may do in one tenant, as the UI reads it: hide what is `none`, disable saving at
 * `read`. The API stays the authority; this only keeps the panel from offering what it refuses.
 */
export interface TenantAccess {
  isHead: boolean
  settings: Level
  branding: Level
  shop: Level
  edition(editionId: string): EditionAccess
  /** A head and a member who reads the settings see every edition; others only their own. */
  seesEdition(editionId: string): boolean
  /**
   * Whether the member can open a section of the convention settings: general, editions
   * and team at settings>=read, the branding at branding>=read, the shop at shop>=read.
   */
  seesConventionSettings: boolean
  /**
   * The section the convention settings open on for the member, as its path under `/settings`:
   * the general one for who reads the settings, else the branding, else the shop, null for who
   * opens none.
   */
  settingsEntry: '' | '/branding' | '/shop' | null
}

/** The member's access in the tenant of `membership`; a head passes every check, on both levels. */
export function tenantAccess(membership: Membership): TenantAccess {
  const isHead = membership.role === 'head'
  const settings: Level = isHead ? 'write' : membership.settingsAccess
  const branding: Level = isHead ? 'write' : membership.brandingAccess
  const shop: Level = isHead ? 'write' : membership.shopConfigAccess
  const settingsEntry = atLeast(settings, 'read')
    ? ''
    : atLeast(branding, 'read')
      ? '/branding'
      : atLeast(shop, 'read')
        ? '/shop'
        : null

  const edition = (editionId: string): EditionAccess => {
    if (isHead) return HEAD_EDITION_ACCESS
    const row = membership.editions.find((e) => e.editionId === editionId)
    return row
      ? {
          program: row.programAccess,
          websiteContent: row.websiteContentAccess,
          editionPage: row.editionPageAccess,
          tickets: row.ticketsAccess,
        }
      : NO_EDITION_ACCESS
  }

  return {
    isHead,
    settings,
    branding,
    shop,
    edition,
    // The programme is hidden in the panel until it is rebuilt: its level alone opens nothing.
    seesEdition: (editionId) =>
      atLeast(settings, 'read') ||
      ((e) => [e.websiteContent, e.editionPage, e.tickets])(edition(editionId)).some((level) =>
        atLeast(level, 'read'),
      ),
    seesConventionSettings: settingsEntry !== null,
    settingsEntry,
  }
}

interface PermissionState {
  /** `null` until GET /me/memberships has answered after sign-in. */
  memberships: Membership[] | null
}

/** The permission store, filled from GET /me/memberships after sign-in. */
export const usePermissionStore = create<PermissionState>(() => ({ memberships: null }))

export const setMemberships = (memberships: Membership[] | null) =>
  usePermissionStore.setState({ memberships })

/** The membership in the tenant with `slug`; undefined when the account is not in its team. */
export const membershipFor = (memberships: Membership[] | null, slug: string | undefined) =>
  memberships?.find((m) => m.tenant.slug === slug)
