import { type InviteMember } from '@opos/contract'
import { type InvitationGrant } from './anti-escalation'
import { type InvitationClaims } from './invitation-token'

/**
 * What an invitation request grants, with the defaults of an omitted field: an `org` with every
 * permission `none` and no expiry. A head holds every permission already, so a head invitation
 * carries no levels, no expiry and no edition rows.
 */
export function grantOf(body: InviteMember): InvitationGrant {
  if (body.role === 'head') {
    return {
      role: 'head',
      settingsAccess: 'none',
      brandingAccess: 'none',
      shopConfigAccess: 'none',
      expiresAt: null,
      editions: [],
    }
  }
  return {
    role: 'org',
    settingsAccess: body.settingsAccess ?? 'none',
    brandingAccess: body.brandingAccess ?? 'none',
    shopConfigAccess: body.shopConfigAccess ?? 'none',
    expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
    editions: body.editions ?? [],
  }
}

/** The grant a token sent before invitations were kept carries. */
export const grantFromClaims = ({
  role,
  tenantPermissions,
  editionPermissions,
  expiresAt,
}: InvitationClaims): InvitationGrant => ({
  role,
  ...tenantPermissions,
  expiresAt: expiresAt ? new Date(expiresAt) : null,
  editions: editionPermissions,
})
