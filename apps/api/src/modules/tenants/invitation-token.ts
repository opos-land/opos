import { editionGrantSchema, level, timestamp } from '@opos/contract'
import { errors, type JWTPayload, jwtVerify, SignJWT } from 'jose'
import { z } from 'zod'
import { ApiError } from '../../common/errors/api-error'

/** An invitation link works for 7 days. */
export const INVITATION_TTL_SECONDS = 7 * 24 * 3600

// Keeps an invitation apart from any other token signed with the same algorithm.
export const INVITATION_AUDIENCE = 'opos:invitation'

/**
 * What an invitation grants, as its token carried it before the API kept invitations
 * (docs/specs/0034-pending-invitations.md, I9). To be removed with everything that reads it once
 * the last such link has ended, 7 days after the release that brought the invitations' table.
 */
export const invitationClaimsSchema = z.object({
  tenantId: z.uuid(),
  email: z.string().min(1),
  role: z.enum(['head', 'org']),
  tenantPermissions: z.object({
    settingsAccess: level,
    brandingAccess: level,
    shopConfigAccess: level,
  }),
  // An invitation signed before partners were a permission grants none of them.
  editionPermissions: z.array(
    editionGrantSchema.extend({ editionPageAccess: level.default('none') }),
  ),
  /** The expiry of the membership the invitation creates; `null` for none. */
  expiresAt: timestamp.nullable(),
  /** The membership that sent the invitation; it must still be able to send it at acceptance. */
  invitedBy: z.uuid(),
})

export type InvitationClaims = z.infer<typeof invitationClaimsSchema>

export interface VerifiedInvitation {
  tenantId: string
  /** The invitation's id, which is its token's own: an invitation is accepted once. */
  jti: string
  /** What the token grants, of one sent before the API kept invitations; a kept one's row says. */
  claims?: InvitationClaims
  validUntil: Date
}

const linkClaimsSchema = z.object({ tenantId: z.uuid() })

export const invitationKey = (secret: string) => new TextEncoder().encode(secret)

/** Until when an invitation sent `now` is valid: 7 days, or the end of what it grants if sooner. */
export const invitationValidity = (accessEnds: Date | null, now = new Date()): Date => {
  const week = new Date(now.getTime() + INVITATION_TTL_SECONDS * 1000)
  return accessEnds && accessEnds < week ? accessEnds : week
}

/**
 * The token of a kept invitation's link, signed with INVITE_SECRET (HS256): it names the invitation
 * and its tenant alone. Its expiry is the invitation's, rounded up to a second, and the row decides.
 */
export const signInvitationLink = (
  { id, tenantId, validUntil }: { id: string; tenantId: string; validUntil: Date },
  key: Uint8Array,
): Promise<string> =>
  new SignJWT({ tenantId })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setJti(id)
    .setAudience(INVITATION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(Math.ceil(validUntil.getTime() / 1000))
    .sign(key)

const invalid = () => new ApiError(400, 'invitation.invalid', 'Not an invitation token')

export const invitationExpired = () =>
  new ApiError(410, 'invitation.expired', 'The invitation has expired')

/**
 * The invitation a token carries: 400 `invitation.invalid` for anything the API did not sign as an
 * invitation, 410 `invitation.expired` for one past its validity.
 */
export async function verifyInvitation(
  token: string,
  key: Uint8Array,
  now = new Date(),
): Promise<VerifiedInvitation> {
  let payload: JWTPayload
  try {
    ;({ payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      audience: INVITATION_AUDIENCE,
      requiredClaims: ['exp', 'jti'],
      currentDate: now,
    }))
  } catch (error) {
    // jose checks the signature before the claims, so only a genuine invitation reports expiry.
    if (error instanceof errors.JWTExpired) throw invitationExpired()
    throw invalid()
  }
  const jti = z.uuid().safeParse(payload.jti)
  if (!jti.success) throw invalid()
  const verified = { jti: jti.data, validUntil: new Date(payload.exp! * 1000) }
  // Only a token sent before invitations were kept names an address.
  if ('email' in payload) {
    const claims = invitationClaimsSchema.safeParse(payload)
    if (!claims.success) throw invalid()
    return { ...verified, tenantId: claims.data.tenantId, claims: claims.data }
  }
  const link = linkClaimsSchema.safeParse(payload)
  if (!link.success) throw invalid()
  return { ...verified, tenantId: link.data.tenantId }
}
