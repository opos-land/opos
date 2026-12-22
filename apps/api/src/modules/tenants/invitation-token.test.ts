import { randomUUID } from 'node:crypto'
import { invitationToken } from '@opos/contract'
import { SignJWT } from 'jose'
import { describe, expect, it } from 'vitest'
import { signInvitation } from '../../../test/legacy-invitation'
import {
  INVITATION_TTL_SECONDS,
  type InvitationClaims,
  invitationKey,
  invitationValidity,
  signInvitationLink,
  verifyInvitation,
} from './invitation-token'

const key = invitationKey('i'.repeat(32))
const claims: InvitationClaims = {
  tenantId: randomUUID(),
  email: 'invitee@example.test',
  role: 'org',
  tenantPermissions: { settingsAccess: 'read', brandingAccess: 'none', shopConfigAccess: 'none' },
  editionPermissions: [
    {
      editionId: randomUUID(),
      programAccess: 'write',
      websiteContentAccess: 'none',
      editionPageAccess: 'none',
      ticketsAccess: 'none',
    },
  ],
  expiresAt: null,
  invitedBy: randomUUID(),
}

const code = async (promise: Promise<unknown>) => {
  try {
    await promise
    return 'valid'
  } catch (error) {
    return (error as { code: string }).code
  }
}

describe('the token of a kept invitation', () => {
  const sent = { id: randomUUID(), tenantId: randomUUID() }

  it('names the invitation and its tenant, and nothing it grants', async () => {
    const validUntil = new Date(Date.now() + 3600_500)
    const token = await signInvitationLink({ ...sent, validUntil }, key)

    const verified = await verifyInvitation(token, key)

    expect(verified).toMatchObject({ tenantId: sent.tenantId, jti: sent.id })
    expect(verified.claims).toBeUndefined()
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as object
    expect(Object.keys(payload).sort()).toEqual(['aud', 'exp', 'iat', 'jti', 'tenantId'])
    // Never before the end the row holds, which decides.
    expect(verified.validUntil.getTime()).toBeGreaterThanOrEqual(validUntil.getTime())
    expect(invitationToken.safeParse(token).success).toBe(true)
  })

  it('expires, and is refused under another secret', async () => {
    const past = await signInvitationLink({ ...sent, validUntil: new Date(Date.now() - 5000) }, key)
    expect(await code(verifyInvitation(past, key))).toBe('invitation.expired')

    const foreign = await signInvitationLink(
      { ...sent, validUntil: new Date(Date.now() + 3600_000) },
      invitationKey('o'.repeat(32)),
    )
    expect(await code(verifyInvitation(foreign, key))).toBe('invitation.invalid')
  })
})

describe('invitationValidity', () => {
  const now = new Date('2026-10-24T12:00:00Z')

  it('is 7 days, or the end of the access it grants when that is sooner', () => {
    const week = new Date('2026-10-31T12:00:00Z')
    const sooner = new Date('2026-10-26T00:00:00Z')

    expect(invitationValidity(null, now)).toEqual(week)
    expect(invitationValidity(new Date('2027-01-01T00:00:00Z'), now)).toEqual(week)
    expect(invitationValidity(sooner, now)).toEqual(sooner)
  })
})

describe('a token sent before invitations were kept', () => {
  it('carry the claims, an id of their own and a validity of 7 days', async () => {
    const now = new Date('2026-10-24T12:00:00Z')
    const { token, validUntil } = await signInvitation(claims, key, now)

    const verified = await verifyInvitation(token, key, now)

    expect(verified.claims).toEqual(claims)
    expect(verified.jti).toMatch(/^[0-9a-f-]{36}$/)
    expect(validUntil.getTime() - now.getTime()).toBe(INVITATION_TTL_SECONDS * 1000)
    expect(verified.validUntil).toEqual(validUntil)
    expect(INVITATION_TTL_SECONDS).toBe(7 * 24 * 3600)
  })

  it('give each invitation another id', async () => {
    const [one, other] = await Promise.all([
      signInvitation(claims, key),
      signInvitation(claims, key),
    ])

    const [a, b] = await Promise.all([
      verifyInvitation(one.token, key),
      verifyInvitation(other.token, key),
    ])
    expect(a.jti).not.toBe(b.jti)
  })

  it('expire after their validity', async () => {
    const now = new Date('2026-10-24T12:00:00Z')
    const { token } = await signInvitation(claims, key, now)
    const later = new Date(now.getTime() + (INVITATION_TTL_SECONDS + 1) * 1000)

    expect(await code(verifyInvitation(token, key, later))).toBe('invitation.expired')
  })

  it('refuse a token signed with another secret, even an expired one', async () => {
    const { token } = await signInvitation(claims, invitationKey('o'.repeat(32)), new Date(0))

    expect(await code(verifyInvitation(token, key))).toBe('invitation.invalid')
  })

  it('refuse a token for another audience, without an id, or without the claims', async () => {
    const sign = (jwt: SignJWT) => jwt.setProtectedHeader({ alg: 'HS256' }).sign(key)
    const valid = () => new SignJWT(claims).setExpirationTime('1h')

    for (const token of [
      await sign(valid().setJti(randomUUID()).setAudience('authenticated')),
      await sign(valid().setAudience('opos:invitation')),
      await sign(
        new SignJWT({ tenantId: claims.tenantId, email: claims.email })
          .setJti(randomUUID())
          .setAudience('opos:invitation')
          .setExpirationTime('1h'),
      ),
      // A link of a kept invitation, but for the tenant that keeps it.
      ...(await Promise.all(
        [{}, { tenantId: 'x' }].map((named) =>
          sign(
            new SignJWT(named)
              .setJti(randomUUID())
              .setAudience('opos:invitation')
              .setExpirationTime('1h'),
          ),
        ),
      )),
      'not-a-token',
    ]) {
      expect(await code(verifyInvitation(token, key))).toBe('invitation.invalid')
    }
  })

  it('refuse a token without an expiry or with another algorithm', async () => {
    const noExpiry = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256' })
      .setJti(randomUUID())
      .setAudience('opos:invitation')
      .sign(key)
    const hs512 = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS512' })
      .setJti(randomUUID())
      .setAudience('opos:invitation')
      .setExpirationTime('1h')
      .sign(new Uint8Array(64).fill(1))

    expect(await code(verifyInvitation(noExpiry, key))).toBe('invitation.invalid')
    expect(await code(verifyInvitation(hs512, key))).toBe('invitation.invalid')
  })

  // An invitation sent before the partners were a permission still opens, granting none of them.
  it("read a grant sent before the permission of the edition's page as granting none of it", async () => {
    const before = {
      ...claims,
      editionPermissions: claims.editionPermissions.map(
        ({ editionPageAccess: _, ...grant }) => grant,
      ),
    }
    const token = await new SignJWT(before)
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setJti(randomUUID())
      .setAudience('opos:invitation')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(key)

    const { claims: read } = await verifyInvitation(token, key)

    expect(read!.editionPermissions).toEqual(claims.editionPermissions)
  })
})
