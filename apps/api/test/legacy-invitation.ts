import { randomUUID } from 'node:crypto'
import { SignJWT } from 'jose'
import {
  INVITATION_AUDIENCE,
  INVITATION_TTL_SECONDS,
  type InvitationClaims,
} from '../src/modules/tenants/invitation-token'

/**
 * An invitation as the API signed it before it kept them (docs/specs/0034-pending-invitations.md,
 * I9): its token carries all it grants, and no row stands for it.
 */
export async function signInvitation(
  claims: InvitationClaims,
  key: Uint8Array,
  now = new Date(),
): Promise<{ token: string; validUntil: Date }> {
  const issuedAt = Math.floor(now.getTime() / 1000)
  const expiresAt = issuedAt + INVITATION_TTL_SECONDS
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setJti(randomUUID())
    .setAudience(INVITATION_AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAt)
    .sign(key)
  return { token, validUntil: new Date(expiresAt * 1000) }
}
