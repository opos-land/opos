import { Injectable } from '@nestjs/common'
import {
  acceptedInvitations,
  accounts,
  editionMemberships,
  editions,
  invitationEditions,
  invitations,
  tenantMemberships,
  tenants,
} from '@opos/db'
import { and, desc, eq, inArray, isNotNull, lte, type SQL } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { currentTenantId } from '../../common/database/current-tenant'
import { isUuid } from '../../common/uuid'
import { type InvitationGrant } from './anti-escalation'

/** An invitation sent and not yet accepted (docs/specs/0034-pending-invitations.md). */
export interface KeptInvitation {
  id: string
  email: string
  grant: InvitationGrant
  /** The membership that sent it. */
  sentBy: string
  sentAt: Date
  validUntil: Date
}

/**
 * Invitations inside the tenant transaction. Every query on `tenants`, `tenant_memberships`,
 * `editions`, `accepted_invitations`, `invitations` and `invitation_editions` filters on the
 * transaction's tenant itself, besides RLS.
 */
@Injectable()
export class InvitationsRepository {
  constructor(private readonly context: TenantContextService) {}

  /** The tenant in context, for a transaction opened with withTenant from a verified token. */
  async tenant() {
    const [row] = await this.context
      .tx()
      .select({
        id: tenants.id,
        slug: tenants.slug,
        name: tenants.name,
        defaultLocale: tenants.defaultLocale,
      })
      .from(tenants)
      .where(eq(tenants.id, currentTenantId))
    return row
  }

  /**
   * The account that uses `email`, only once that address is confirmed: an unconfirmed account
   * counts as none. `email` is lowercase, like `accounts.email`.
   */
  async confirmedAccount(email: string) {
    const [row] = await this.context
      .tx()
      .select({ id: accounts.id, email: accounts.email, locale: accounts.locale })
      .from(accounts)
      .where(and(eq(accounts.email, email), isNotNull(accounts.emailConfirmedAt)))
    return row
  }

  /** Whether the account holds a membership in the tenant, an expired one included. */
  async isMember(accountId: string) {
    const rows = await this.context
      .tx()
      .select({ id: tenantMemberships.id })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.accountId, accountId),
          eq(tenantMemberships.tenantId, currentTenantId),
        ),
      )
    return rows.length > 0
  }

  /**
   * The ids among `ids` that are editions of the tenant, locked against a delete until the
   * transaction ends, as EditionsRepository.lock does: the edition rows of the new membership are
   * then written without a foreign key violation. A delete committed while this waits leaves no
   * row, so that edition counts as missing.
   */
  async existingEditions(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set()
    const rows = await this.context
      .tx()
      .select({ id: editions.id })
      .from(editions)
      .where(and(inArray(editions.id, ids), eq(editions.tenantId, currentTenantId)))
      .for('key share')
    return new Set(rows.map((row) => row.id))
  }

  /** The invitations `where` names, the newest first, each with what it grants. */
  private async kept(where?: SQL): Promise<KeptInvitation[]> {
    const tx = this.context.tx()
    const rows = await tx
      .select()
      .from(invitations)
      .where(and(eq(invitations.tenantId, currentTenantId), where))
      .orderBy(desc(invitations.createdAt), desc(invitations.id))
    if (rows.length === 0) return []
    const grants = await tx
      .select()
      .from(invitationEditions)
      .where(
        and(
          eq(invitationEditions.tenantId, currentTenantId),
          inArray(
            invitationEditions.invitationId,
            rows.map((row) => row.id),
          ),
        ),
      )
    const byInvitation = Map.groupBy(grants, (grant) => grant.invitationId)
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      grant: {
        role: row.role,
        settingsAccess: row.settingsAccess,
        brandingAccess: row.brandingAccess,
        shopConfigAccess: row.shopConfigAccess,
        expiresAt: row.expiresAt,
        editions: (byInvitation.get(row.id) ?? []).map((grant) => ({
          editionId: grant.editionId,
          programAccess: grant.programAccess,
          websiteContentAccess: grant.websiteContentAccess,
          editionPageAccess: grant.editionPageAccess,
          ticketsAccess: grant.ticketsAccess,
        })),
      },
      sentBy: row.sentByMembershipId,
      sentAt: row.createdAt,
      validUntil: row.validUntil,
    }))
  }

  /** The invitations of the tenant not yet accepted, expired ones included, the newest first. */
  list(): Promise<KeptInvitation[]> {
    return this.kept()
  }

  /** The invitation with this id; none for an id that is not a uuid. */
  async pending(id: string): Promise<KeptInvitation | undefined> {
    if (!isUuid(id)) return undefined
    return (await this.kept(eq(invitations.id, id)))[0]
  }

  /** The one invitation of an address, given in lowercase. */
  async pendingFor(email: string): Promise<KeptInvitation | undefined> {
    return (await this.kept(eq(invitations.email, email)))[0]
  }

  /**
   * Keeps an invitation and returns its id. A second one of the address violates
   * invitations_tenant_email_unique. `tenantId` is the tenant of the transaction; WITH CHECK
   * refuses any other.
   */
  async add(
    tenantId: string,
    {
      email,
      grant: { editions: grants, ...access },
      sentBy,
      validUntil,
    }: Pick<KeptInvitation, 'email' | 'grant' | 'sentBy' | 'validUntil'>,
  ): Promise<string> {
    const tx = this.context.tx()
    const [row] = await tx
      .insert(invitations)
      .values({ tenantId, email, ...access, sentByMembershipId: sentBy, validUntil })
      .returning({ id: invitations.id })
    const invitationId = row!.id
    if (grants.length > 0) {
      await tx
        .insert(invitationEditions)
        .values(grants.map((grant) => ({ tenantId, invitationId, ...grant })))
    }
    return invitationId
  }

  /**
   * Deletes an invitation; false when it is gone. The delete waits for a concurrent one, so of an
   * acceptance, a withdrawal and a sending again at the same moment one alone goes on.
   */
  async remove(id: string): Promise<boolean> {
    const gone = await this.context
      .tx()
      .delete(invitations)
      .where(and(eq(invitations.id, id), eq(invitations.tenantId, currentTenantId)))
      .returning({ id: invitations.id })
    return gone.length > 0
  }

  /** Deletes the invitation of an address, given in lowercase, if there is one. */
  async removeFor(email: string): Promise<string[]> {
    const gone = await this.context
      .tx()
      .delete(invitations)
      .where(and(eq(invitations.email, email), eq(invitations.tenantId, currentTenantId)))
      .returning({ id: invitations.id })
    return gone.map(({ id }) => id)
  }

  /** Deletes those of `ids` that expired by `before`, and returns how many. */
  async clear(ids: string[], before: Date): Promise<number> {
    const gone = await this.context
      .tx()
      .delete(invitations)
      .where(
        and(
          inArray(invitations.id, ids),
          eq(invitations.tenantId, currentTenantId),
          lte(invitations.validUntil, before),
        ),
      )
      .returning({ id: invitations.id })
    return gone.length
  }

  /** Whether the invitation with this token id has been accepted in the tenant. */
  async isAccepted(jti: string) {
    const rows = await this.context
      .tx()
      .select({ id: acceptedInvitations.id })
      .from(acceptedInvitations)
      .where(
        and(eq(acceptedInvitations.jti, jti), eq(acceptedInvitations.tenantId, currentTenantId)),
      )
    return rows.length > 0
  }

  /** Records the acceptance; a second one violates accepted_invitations_tenant_jti_unique. */
  async recordAcceptance(tenantId: string, jti: string) {
    await this.context.tx().insert(acceptedInvitations).values({ tenantId, jti })
  }

  /**
   * Creates the membership and its edition rows. A head takes no levels, no expiry and no edition
   * rows. A second membership of the account violates tenant_memberships_account_tenant_unique.
   * `tenantId` is the tenant of the transaction; WITH CHECK refuses any other.
   */
  async addMember(tenantId: string, accountId: string, grant: InvitationGrant): Promise<string> {
    const tx = this.context.tx()
    const head = grant.role === 'head'
    const [row] = await tx
      .insert(tenantMemberships)
      .values({
        accountId,
        tenantId,
        role: grant.role,
        settingsAccess: head ? 'none' : grant.settingsAccess,
        brandingAccess: head ? 'none' : grant.brandingAccess,
        shopConfigAccess: head ? 'none' : grant.shopConfigAccess,
        expiresAt: head ? null : grant.expiresAt,
      })
      .returning({ id: tenantMemberships.id })
    const membershipId = row!.id
    if (!head && grant.editions.length > 0) {
      await tx.insert(editionMemberships).values(
        grant.editions.map(({ editionId, ...access }) => ({
          tenantId,
          tenantMembershipId: membershipId,
          editionId,
          ...access,
        })),
      )
    }
    return membershipId
  }
}
