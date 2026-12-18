import { Injectable } from '@nestjs/common'
import { editionMemberships, editions, tenantMemberships } from '@opos/db'
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm'
import { type TenantMembership, TenantContextService } from '../als/tenant-context.service'
import { currentTenantId } from '../database/current-tenant'
import { inOrder } from '../database/in-order'
import { type EditionAccess } from './permissions'
import { TENANT_WRITE_LOCK_TIMEOUT_MS, tenantWriteLockKey } from './tenant-write-lock'
import { tenantBusy } from './tenant-write-queue'
import { postgresCode } from '../filters/http-exception.filter'

/**
 * Reads the permissions of the request's account inside its tenant transaction; every query
 * filters on the transaction's tenant itself, besides RLS.
 */
@Injectable()
export class AccessRepository {
  constructor(private readonly context: TenantContextService) {}

  /**
   * The statements that wait for and take the write lock of the tenant in context until the
   * transaction ends, to be sent together: a read sent behind them sees every member change the
   * lock serialised. The bound is for this wait alone: the first keeps the transaction's own
   * lock_timeout in a setting of the transaction and the last puts it back, so neither waits for
   * an answer. `offset 0` keeps the subquery, so the old value is read before set_config replaces
   * it.
   */
  private writeLock() {
    const tx = this.context.tx()
    const tenantId = this.context.tenant().id
    return [
      tx.execute(sql`
        select set_config('app.lock_timeout_before', previous, true),
          set_config('lock_timeout', ${`${TENANT_WRITE_LOCK_TIMEOUT_MS}ms`}, true)
        from (select current_setting('lock_timeout') as previous offset 0) as current
      `),
      tx.execute(sql`select pg_advisory_xact_lock(${tenantWriteLockKey(tenantId)}::bigint)`),
      tx.execute(
        sql`select set_config('lock_timeout', current_setting('app.lock_timeout_before'), true)`,
      ),
    ] as const
  }

  /**
   * Waits for and takes the write lock of the tenant in context until the transaction ends; a
   * membership read after it sees every member change the lock serialised. A wait past the bound
   * answers `request.busy`.
   */
  async lockTenantWrites() {
    const tenantId = this.context.tenant().id
    await inOrder(...this.writeLock()).catch((error: unknown) => {
      throw postgresCode(error) === '55P03' ? tenantBusy(tenantId) : error
    })
  }

  /**
   * What a tenant transaction asks of its actor before its work, in one round trip: with `lock`
   * the tenant's write lock first, then the account's membership, then its access to the edition
   * when one is named. The statements are sent together and the server runs them in that order,
   * so the membership is read after the wait for the lock. The statements behind a failed one
   * fail with it and are not looked at.
   */
  async admission(
    accountId: string,
    { lock, editionId }: { lock: boolean; editionId?: string },
  ): Promise<{ membership: TenantMembership | null; editionAccess?: EditionAccess | null }> {
    const [, membership, editionAccess] = await inOrder(
      lock ? this.lockTenantWrites() : undefined,
      this.activeMembership(accountId),
      editionId === undefined ? undefined : this.editionAccessOf(accountId, editionId),
    )
    return { membership, editionAccess }
  }

  /**
   * The account's membership in the tenant of the transaction, skipping an expired one. Expiry
   * is measured when the read runs, not when the transaction began, since a write may first wait
   * for the tenant's write lock.
   */
  async activeMembership(accountId: string): Promise<TenantMembership | null> {
    const [row] = await this.context
      .tx()
      .select({
        id: tenantMemberships.id,
        role: tenantMemberships.role,
        settingsAccess: tenantMemberships.settingsAccess,
        brandingAccess: tenantMemberships.brandingAccess,
        shopConfigAccess: tenantMemberships.shopConfigAccess,
        expiresAt: tenantMemberships.expiresAt,
      })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.accountId, accountId),
          eq(tenantMemberships.tenantId, currentTenantId),
          or(
            isNull(tenantMemberships.expiresAt),
            gt(tenantMemberships.expiresAt, sql`statement_timestamp()`),
          ),
        ),
      )
    return row ?? null
  }

  /**
   * The edition-level permissions of a membership in one edition, in one query: `undefined` when
   * the edition does not exist in this tenant (another tenant's included), `null` when the
   * membership has no row for it.
   */
  async editionAccess(
    membershipId: string,
    editionId: string,
  ): Promise<EditionAccess | null | undefined> {
    const [row] = await this.context
      .tx()
      .select({
        membershipId: editionMemberships.id,
        programAccess: editionMemberships.programAccess,
        websiteContentAccess: editionMemberships.websiteContentAccess,
        editionPageAccess: editionMemberships.editionPageAccess,
        ticketsAccess: editionMemberships.ticketsAccess,
      })
      .from(editions)
      .leftJoin(
        editionMemberships,
        and(
          eq(editionMemberships.editionId, editions.id),
          eq(editionMemberships.tenantMembershipId, membershipId),
        ),
      )
      .where(and(eq(editions.id, editionId), eq(editions.tenantId, currentTenantId)))
    return row && accessOf(row)
  }

  /**
   * The same of the account's own membership, found by the account in the same statement, so
   * that it waits for no answer of the membership's read: `null` too when the account has no
   * membership that has not expired.
   */
  async editionAccessOf(
    accountId: string,
    editionId: string,
  ): Promise<EditionAccess | null | undefined> {
    const [row] = await this.context
      .tx()
      .select({
        membershipId: editionMemberships.id,
        programAccess: editionMemberships.programAccess,
        websiteContentAccess: editionMemberships.websiteContentAccess,
        editionPageAccess: editionMemberships.editionPageAccess,
        ticketsAccess: editionMemberships.ticketsAccess,
      })
      .from(editions)
      .leftJoin(
        tenantMemberships,
        and(
          eq(tenantMemberships.accountId, accountId),
          eq(tenantMemberships.tenantId, currentTenantId),
          or(
            isNull(tenantMemberships.expiresAt),
            gt(tenantMemberships.expiresAt, sql`statement_timestamp()`),
          ),
        ),
      )
      .leftJoin(
        editionMemberships,
        and(
          eq(editionMemberships.editionId, editions.id),
          eq(editionMemberships.tenantMembershipId, tenantMemberships.id),
        ),
      )
      .where(and(eq(editions.id, editionId), eq(editions.tenantId, currentTenantId)))
    return row && accessOf(row)
  }

  /** Every edition-level row of a membership, by edition id. */
  async editionRows(membershipId: string): Promise<Map<string, EditionAccess>> {
    const rows = await this.context
      .tx()
      .select({
        editionId: editionMemberships.editionId,
        programAccess: editionMemberships.programAccess,
        websiteContentAccess: editionMemberships.websiteContentAccess,
        editionPageAccess: editionMemberships.editionPageAccess,
        ticketsAccess: editionMemberships.ticketsAccess,
      })
      .from(editionMemberships)
      .where(
        and(
          eq(editionMemberships.tenantMembershipId, membershipId),
          eq(editionMemberships.tenantId, currentTenantId),
        ),
      )
    return new Map(rows.map(({ editionId, ...access }) => [editionId, access]))
  }
}

/** The edition-level permissions of a row a membership may have none of: `null` then. */
function accessOf(row: {
  membershipId: string | null
  programAccess: EditionAccess['programAccess'] | null
  websiteContentAccess: EditionAccess['websiteContentAccess'] | null
  editionPageAccess: EditionAccess['editionPageAccess'] | null
  ticketsAccess: EditionAccess['ticketsAccess'] | null
}): EditionAccess | null {
  const { membershipId, programAccess, websiteContentAccess, editionPageAccess, ticketsAccess } =
    row
  if (
    !membershipId ||
    !programAccess ||
    !websiteContentAccess ||
    !editionPageAccess ||
    !ticketsAccess
  ) {
    return null
  }
  return { programAccess, websiteContentAccess, editionPageAccess, ticketsAccess }
}
