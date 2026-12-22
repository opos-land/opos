import { Inject, Injectable } from '@nestjs/common'
import {
  type AcceptedInvitation,
  type InvitationOutcome,
  type InvitationPreview,
  type InviteMember,
  type PendingInvitation,
} from '@opos/contract'
import { invitationEmail, joinedTeamEmail } from '@opos/i18n/emails'
import {
  TenantContextService,
  type TenantMembership,
} from '../../common/als/tenant-context.service'
import { ApiError, notFound } from '../../common/errors/api-error'
import { postgresConstraint } from '../../common/filters/http-exception.filter'
import { AccessRepository } from '../../common/permissions/access.repository'
import { type EditionAccess } from '../../common/permissions/permissions'
import { RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { ENV, type Env } from '../../config/env'
import { AccountsRepository } from '../accounts/accounts.repository'
import { AuthAdminClient } from '../auth/auth-admin.client'
import { MailService } from '../mail/mail.service'
import { recipientLocale } from '../mail/recipient-locale'
import { assertMayInvite, assertMayManage, type InvitationGrant } from './anti-escalation'
import { grantFromClaims, grantOf } from './invitation-grant'
import {
  invitationExpired,
  invitationKey,
  invitationValidity,
  signInvitationLink,
  type VerifiedInvitation,
  verifyInvitation,
} from './invitation-token'
import { InvitationsRepository, type KeptInvitation } from './invitations.repository'
import { currentActor, lockActor } from './member-lock'
import { MembersRepository } from './members.repository'

const memberExists = () =>
  new ApiError(409, 'member.exists', 'The account already holds a membership in this tenant')

const used = () => new ApiError(409, 'invitation.used', 'The invitation has been accepted already')

const revoked = () =>
  new ApiError(410, 'invitation.revoked', 'The invitation was withdrawn or may not be granted')

const alreadyPending = () =>
  new ApiError(409, 'invitation.pending', 'The address holds a pending invitation already')

// The invitee's own answer: member.exists is written for the one who sends the invitation.
const alreadyMember = () =>
  new ApiError(409, 'invitation.already-member', 'The account is already in the team')

const emailMismatch = () =>
  new ApiError(
    403,
    'invitation.email-mismatch',
    "The invitation names another email than the account's confirmed one",
  )

/** Whether a check of what the sender may do refused, rather than failed. */
const isRefusal = (error: unknown) => error instanceof ApiError && error.getStatus() === 403

/** Nothing for a refusal of such a check; any other error is thrown on. */
const orRefused = (error: unknown): undefined => {
  if (!isRefusal(error)) throw error
}

/** What an invitation offers its invitee: of a kept one its row, of an older link its token. */
interface Offer {
  email: string
  grant: InvitationGrant
  /** The membership that sent it. */
  sentBy: string
  validUntil: Date
}

/** Past its own end, or past the end of the access it grants, an invitation offers nothing. */
const assertStillValid = ({ validUntil, grant }: Offer) => {
  const now = new Date()
  if (validUntil <= now || (grant.expiresAt && grant.expiresAt <= now)) throw invitationExpired()
}

/** Organizer invitations. */
@Injectable()
export class InvitationsService {
  private readonly key: Uint8Array
  private readonly panelUrl: string

  constructor(
    @Inject(ENV) env: Env,
    private readonly context: TenantContextService,
    private readonly members: MembersRepository,
    private readonly invitations: InvitationsRepository,
    private readonly access: AccessRepository,
    private readonly accounts: AccountsRepository,
    private readonly mail: MailService,
    private readonly admin: AuthAdminClient,
    private readonly rateLimiter: RouteRateLimiter,
  ) {
    this.key = invitationKey(env.INVITE_SECRET)
    this.panelUrl = env.PANEL_URL.replace(/\/$/, '')
  }

  /**
   * `POST /tenants/current/members`, inside the tenant transaction. A known account with a
   * confirmed email joins at once and gets a notification, unless that would end an invitation
   * the actor may not withdraw; any other address gets the link to accept, once: while its
   * invitation is pending another is refused, and one that no longer stands is replaced. Both
   * emails go out after the commit.
   */
  async invite(body: InviteMember): Promise<InvitationOutcome> {
    const tenant = this.context.tenant()
    await this.rateLimiter.consume('invitations', `tenant:${tenant.id}`)
    const membershipId = this.context.membership()!.id
    await lockActor(this.members, membershipId)
    const grant = grantOf(body)
    const existing = await this.invitations.existingEditions(grant.editions.map((e) => e.editionId))
    if (grant.editions.some(({ editionId }) => !existing.has(editionId))) throw notFound('edition')
    // The wait for those editions may outlast the actor's access: the checks read it after them.
    const actor = await currentActor(this.members, membershipId)
    assertMayInvite(actor, await this.editionsOf(actor), grant)

    const email = body.email.toLowerCase()
    const account = await this.invitations.confirmedAccount(email)
    if (account) {
      if (await this.invitations.isMember(account.id)) throw memberExists()
      const pending = await this.standing(await this.invitations.pendingFor(email))
      if (pending?.role === 'head' && actor.role !== 'head') throw alreadyPending()
      // Before the membership, the order of an acceptance: the two would block each other otherwise.
      await this.invitations.removeFor(email)
      const id = await this.invitations.addMember(tenant.id, account.id, grant)
      // After the commit, so the call that may read the sign-up locale holds no transaction.
      this.context.afterCommit(async () =>
        this.mail.sendLinkEmail({
          to: account.email,
          locale: await this.admin.noticeLocale(account),
          content: joinedTeamEmail(tenant.name),
          link: `${this.panelUrl}/${tenant.slug}`,
        }),
      )
      return { outcome: 'added', member: (await this.members.find(id))! }
    }

    const earlier = await this.invitations.pendingFor(email)
    if (earlier) {
      if (await this.standing(earlier)) throw alreadyPending()
      await this.invitations.remove(earlier.id)
    }
    const { validUntil } = await this.send(email, grant, actor)
    return { outcome: 'invited', email, validUntil: validUntil.toISOString() }
  }

  /** The invitation while its link works: not one expired, or that its sender may no longer send. */
  private async standing(invitation?: KeptInvitation): Promise<PendingInvitation | undefined> {
    const [found] = invitation ? await this.described([invitation]) : []
    return found?.state === 'pending' ? found : undefined
  }

  /** `GET /tenants/current/invitations`: those not yet accepted, the newest first. */
  async list(): Promise<PendingInvitation[]> {
    return this.described(await this.invitations.list())
  }

  /**
   * `POST /tenants/current/invitations/:id/resend`: the same access under a new link, sent by the
   * actor, who must be able to send it now. A new row takes the place of the old one, whose link
   * ends.
   */
  async resend(id: string): Promise<PendingInvitation> {
    const tenant = this.context.tenant()
    await this.rateLimiter.consume('invitations', `tenant:${tenant.id}`)
    const actor = await lockActor(this.members, this.context.membership()!.id)
    const invitation = await this.invitations.pending(id)
    if (!invitation) throw notFound('invitation')
    const { email, grant } = invitation
    assertMayInvite(actor, await this.editionsOf(actor), grant)
    // Accepted since it was read.
    if (!(await this.invitations.remove(id))) throw notFound('invitation')
    // After the removal, whose wait may outlast that access; the refusal rolls it back.
    if (grant.expiresAt && grant.expiresAt <= new Date()) throw invitationExpired()
    const sent = await this.send(email, grant, actor)
    // The actor's membership is locked, so the invitation they just sent has its sender.
    return (await this.described([(await this.invitations.pending(sent.id))!]))[0]!
  }

  /**
   * `DELETE /tenants/current/invitations/:id`: its link stops working. It grants nothing, so an org
   * withdraws whatever another sent, but for the invitation of a head.
   */
  async withdraw(id: string): Promise<void> {
    const actor = await lockActor(this.members, this.context.membership()!.id)
    const invitation = await this.invitations.pending(id)
    if (!invitation) throw notFound('invitation')
    assertMayManage(actor, { id: invitation.id, role: invitation.grant.role })
    if (!(await this.invitations.remove(id))) throw notFound('invitation')
  }

  /** Keeps an invitation and sends its link after the commit. */
  private async send(email: string, grant: InvitationGrant, actor: TenantMembership) {
    const tenant = this.context.tenant()
    const validUntil = invitationValidity(grant.expiresAt)
    const id = await this.invitations.add(tenant.id, {
      email,
      grant,
      sentBy: actor.id,
      validUntil,
    })
    const token = await signInvitationLink({ id, tenantId: tenant.id, validUntil }, this.key)
    this.context.afterCommit(() =>
      this.mail.sendLinkEmail({
        to: email,
        locale: recipientLocale({ tenant: tenant.defaultLocale }),
        content: invitationEmail(tenant.name),
        link: `${this.panelUrl}/invitation#token=${encodeURIComponent(token)}`,
      }),
    )
    return { id, validUntil }
  }

  /** What the member holds in each edition; a head needs no rows. */
  private editionsOf(actor: TenantMembership): Promise<Map<string, EditionAccess>> {
    return actor.role === 'head'
      ? Promise.resolve(new Map<string, EditionAccess>())
      : this.access.editionRows(actor.id)
  }

  /**
   * The invitations as the team reads them, each with its sender and where it stands. A sender
   * removed since the invitations were read has taken theirs along: those are left out.
   */
  private async described(kept: KeptInvitation[]): Promise<PendingInvitation[]> {
    const senders = new Map<string, Awaited<ReturnType<InvitationsService['sender']>>>()
    for (const { sentBy } of kept) {
      if (!senders.has(sentBy)) senders.set(sentBy, await this.sender(sentBy))
    }
    const now = new Date()
    return kept.flatMap(({ id, email, grant, sentBy, sentAt, validUntil }) => {
      const sender = senders.get(sentBy)
      if (!sender) return []
      return {
        id,
        email,
        ...grant,
        expiresAt: grant.expiresAt?.toISOString() ?? null,
        sentBy: { id: sentBy, account: sender.account },
        sentAt: sentAt.toISOString(),
        validUntil: validUntil.toISOString(),
        state:
          validUntil <= now ? 'expired' : sender.maySend(grant) ? 'pending' : 'sender-not-allowed',
      }
    })
  }

  /** The account of a sender still in the team, and whether they could send `grant` now. */
  private async sender(membershipId: string) {
    const member = await this.members.find(membershipId)
    if (!member) return undefined
    const actor = await currentActor(this.members, membershipId).catch(orRefused)
    const editions = actor && (await this.editionsOf(actor))
    const maySend = (grant: InvitationGrant) => {
      if (!actor || !editions) return false
      try {
        assertMayInvite(actor, editions, grant)
        return true
      } catch (error) {
        return orRefused(error) ?? false
      }
    }
    return { account: member.account, maySend }
  }

  /**
   * What an invitation still grants, inside withTenant: the edition rows of editions that exist,
   * and only while the membership that sent it could send it now — it exists, has not expired,
   * holds settings=write and passes assertMayInvite on its current rows. Otherwise 410
   * `invitation.revoked`: removing or demoting the sender withdraws what they sent. Acceptance
   * locks the sender's membership, so a demotion committed meanwhile is seen.
   */
  private async standingGrant(
    { grant, sentBy }: Offer,
    { lock }: { lock: boolean },
  ): Promise<{ grant: InvitationGrant; inviter: Awaited<ReturnType<typeof currentActor>> }> {
    try {
      await (lock ? lockActor : currentActor)(this.members, sentBy)
      const existing = await this.invitations.existingEditions(
        grant.editions.map((e) => e.editionId),
      )
      // The wait for those editions may outlast the sender's access: the checks read it after them.
      const inviter = await currentActor(this.members, sentBy)
      const standing = {
        ...grant,
        editions: grant.editions.filter(({ editionId }) => existing.has(editionId)),
      }
      assertMayInvite(inviter, await this.editionsOf(inviter), standing)
      return { grant: standing, inviter }
    } catch (error) {
      if (isRefusal(error)) throw revoked()
      throw error
    }
  }

  /** `POST /invitations/preview`: what the invitation page shows before anyone signs in. */
  async preview(token: string): Promise<InvitationPreview> {
    await this.rateLimiter.consume('invitationPreview', `ip:${this.context.clientAddress()}`)
    const verified = await verifyInvitation(token, this.key)
    return this.context.withTenant(verified.tenantId, async () => {
      const tenant = await this.invitations.tenant()
      if (!tenant) throw notFound('tenant')
      const offer = await this.offer(verified)
      assertStillValid(offer)
      await this.standingGrant(offer, { lock: false })
      return {
        tenant: { name: tenant.name },
        email: offer.email,
        validUntil: offer.validUntil.toISOString(),
      }
    })
  }

  /**
   * What the link offers: 409 `invitation.used` once it was accepted, 409
   * `invitation.already-member` for an `accountId` that joined another way, and 410
   * `invitation.revoked` for a kept invitation withdrawn, sent again or cleared.
   */
  private async offer(
    { claims, jti, validUntil }: VerifiedInvitation,
    accountId?: string,
  ): Promise<Offer> {
    if (claims) {
      if (await this.invitations.isAccepted(jti)) throw used()
      const { email, invitedBy: sentBy } = claims
      return { email, grant: grantFromClaims(claims), sentBy, validUntil }
    }
    return (await this.invitations.pending(jti)) ?? this.gone(jti, accountId)
  }

  /** Why no row stands for a kept invitation's link. */
  private async gone(jti: string, accountId?: string): Promise<never> {
    if (await this.invitations.isAccepted(jti)) throw used()
    if (accountId && (await this.invitations.isMember(accountId))) throw alreadyMember()
    throw revoked()
  }

  /**
   * `POST /invitations/accept`: the signed-in account joins the team, once its confirmed email is
   * the invited one. An edition deleted since the invitation went out is skipped.
   */
  async accept(token: string): Promise<AcceptedInvitation> {
    const verified = await verifyInvitation(token, this.key)
    const { jti, claims } = verified
    const confirmedEmail = await this.accounts.confirmedEmail()
    const accountId = this.context.account().id
    return this.context.withTenant(verified.tenantId, async () => {
      const tenant = await this.invitations.tenant()
      if (!tenant) throw notFound('tenant')
      const offer = await this.offer(verified, accountId)
      if (confirmedEmail !== offer.email) throw emailMismatch()
      assertStillValid(offer)
      if (await this.invitations.isMember(accountId)) throw alreadyMember()
      const { grant, inviter } = await this.standingGrant(offer, { lock: true })
      // The waits in standingGrant may outlast what the invitation grants.
      assertStillValid(offer)
      // After the sender's membership, the order in which the removal of a member locks them too.
      if (claims) {
        // Only a head ends a head's invitation that stands, as when an org adds its address.
        const checked = await this.invitations.pendingFor(offer.email)
        if ((await this.standing(checked))?.role === 'head' && inviter.role !== 'head') {
          throw revoked()
        }
        const removed = await this.invitations.removeFor(offer.email)
        // One sent since that read went unchecked: the refusal rolls its removal back.
        if (inviter.role !== 'head' && removed.some((id) => id !== checked?.id)) throw revoked()
      } else if (!(await this.invitations.remove(jti))) return this.gone(jti, accountId)
      // The wait for the removal may outlast it too; a refusal now rolls the removal back.
      assertStillValid(offer)
      await this.invitations.recordAcceptance(tenant.id, jti)
      try {
        await this.invitations.addMember(tenant.id, accountId, grant)
      } catch (error) {
        // Another invitation the account accepted at the same time won the unique constraint.
        if (postgresConstraint(error) === 'tenant_memberships_account_tenant_unique') {
          throw alreadyMember()
        }
        throw error
      }
      return { tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name } }
    })
  }
}
