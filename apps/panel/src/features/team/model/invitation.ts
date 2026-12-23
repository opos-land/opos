import { msg } from '@lingui/core/macro'
import { type InvitationOutcome, type PendingInvitation } from '@opos/contract'
import { atLeast, type TenantAccess } from '../../tenants'
import { memberName } from './member'

/**
 * What a sent invitation says (PRODUCT.md 5.3): who joined at once, or the address and the end of
 * the link; `format` gives the end in the tenant's time zone.
 */
export function invitationNotice(outcome: InvitationOutcome, format: (iso: string) => string) {
  if (outcome.outcome === 'added') {
    const name = memberName(outcome.member)
    return msg`Added to the team: ${name}. They have been told by email.`
  }
  const email = outcome.email
  const validUntil = format(outcome.validUntil)
  return msg`An invitation has gone to ${email}. Its link works once, until ${validUntil}.`
}

type Access = Pick<TenantAccess, 'isHead' | 'settings' | 'branding' | 'shop' | 'edition'>

/** Whether the panel offers to withdraw the invitation: at `settings=write`, a head's to a head. */
export const mayWithdraw = (
  access: Pick<Access, 'isHead' | 'settings'>,
  invitation: Pick<PendingInvitation, 'role'>,
) => atLeast(access.settings, 'write') && (invitation.role === 'org' || access.isHead)

/**
 * Whether the panel offers to send the invitation again: to whoever may withdraw it and holds all
 * it grants, while that access has not ended (PRODUCT.md 5.2). The API stays the authority, and
 * alone compares the end of the member's own access.
 */
export function mayResend(
  access: Access,
  invitation: Pick<
    PendingInvitation,
    'role' | 'settingsAccess' | 'brandingAccess' | 'shopConfigAccess' | 'expiresAt' | 'editions'
  >,
  now = new Date(),
) {
  if (!mayWithdraw(access, invitation)) return false
  if (invitation.expiresAt && new Date(invitation.expiresAt) <= now) return false
  if (access.isHead) return true
  return (
    atLeast(access.settings, invitation.settingsAccess) &&
    atLeast(access.branding, invitation.brandingAccess) &&
    atLeast(access.shop, invitation.shopConfigAccess) &&
    invitation.editions.every((granted) => {
      const own = access.edition(granted.editionId)
      return (
        atLeast(own.program, granted.programAccess) &&
        atLeast(own.websiteContent, granted.websiteContentAccess) &&
        atLeast(own.editionPage, granted.editionPageAccess) &&
        atLeast(own.tickets, granted.ticketsAccess)
      )
    })
  )
}

/** What the invitation grants in the edition, if anything. */
export const editionGrant = (invitation: Pick<PendingInvitation, 'editions'>, editionId: string) =>
  invitation.editions.find((granted) => granted.editionId === editionId)

/** Whether the invitation gives a permission the panel shows in the edition; a head has them all. */
export function opensEdition(
  invitation: Pick<PendingInvitation, 'role' | 'editions'>,
  editionId: string,
) {
  if (invitation.role === 'head') return true
  const granted = editionGrant(invitation, editionId)
  return (
    granted !== undefined &&
    (atLeast(granted.editionPageAccess, 'read') || atLeast(granted.ticketsAccess, 'read'))
  )
}
