import { Injectable } from '@nestjs/common'
import { type AdminStatistics } from '@opos/contract'
import {
  accountProfiles,
  accounts,
  editions,
  editionShops,
  profileReports,
  tenants,
  uploadedFiles,
} from '@opos/db'
import { and, asc, count, eq, gte, isNotNull, isNull, min, sql } from 'drizzle-orm'
import { AdminDbService } from './admin-db.service'
import {
  lastMonths,
  monthsUpTo,
  PLATFORM_TIME_ZONE,
  RECENT_DAYS,
  tenantStatistics,
} from './platform-statistics'

/**
 * The numbers of the platform (docs/specs/0035-platform-statistics.md), on the opos_admin role,
 * which reads across tenants past row security. It counts what a tenant has, never what it sells:
 * no order, ticket, price or payment, not as a total either, and no name of an edition. The role
 * holds no such column, and a new one is a decision of its own
 * (docs/adr/0204-let-the-admin-count-editions-shops-and-files-across-tenants-and-never-orders.md).
 */
@Injectable()
export class AdminStatisticsDb {
  constructor(private readonly admin: AdminDbService) {}

  /** Every number as it stands at `now`, read from one snapshot, so that they agree. */
  async statistics(now = new Date()): Promise<AdminStatistics> {
    const at = sql`${now.toISOString()}::timestamptz`
    const recent = sql`${accounts.createdAt} > ${at} - make_interval(days => ${RECENT_DAYS}::int)`
    const recentBefore = sql`${accounts.createdAt} > ${at} - make_interval(days => ${2 * RECENT_DAYS}::int)`
    const confirmed = isNotNull(accounts.emailConfirmedAt)
    const accountsWhere = (condition: ReturnType<typeof and>) =>
      sql<number>`count(*) filter (where ${condition})::int`
    const month = sql<string>`to_char(${accounts.createdAt} at time zone ${PLATFORM_TIME_ZONE}, 'YYYY-MM')`

    const [tenantRows, editionRows, files, [accountRow], months, [reports], [reviews]] =
      await this.admin.connection.transaction(
        (tx) =>
          Promise.all([
            tx
              .select({
                id: tenants.id,
                name: tenants.name,
                timezone: tenants.timezone,
                suspendedAt: tenants.suspendedAt,
                createdAt: tenants.createdAt,
              })
              .from(tenants)
              .orderBy(asc(tenants.name), asc(tenants.slug)),
            tx
              .select({
                tenantId: editions.tenantId,
                startsAt: editions.startsAt,
                endsAt: editions.endsAt,
                isPublished: editions.isPublished,
                shopOpen: sql<boolean>`${editionShops.openedAt} is not null`,
              })
              .from(editions)
              .leftJoin(
                editionShops,
                and(
                  eq(editionShops.tenantId, editions.tenantId),
                  eq(editionShops.editionId, editions.id),
                ),
              ),
            tx
              .select({
                tenantId: uploadedFiles.tenantId,
                bytes: sql<number>`sum(${uploadedFiles.size})`.mapWith(Number),
              })
              .from(uploadedFiles)
              .groupBy(uploadedFiles.tenantId),
            tx
              .select({
                confirmed: accountsWhere(confirmed),
                unconfirmed: accountsWhere(isNull(accounts.emailConfirmedAt)),
                twoFactor: accountsWhere(and(confirmed, isNotNull(accounts.mfaEnabledAt))),
                publishedProfiles: accountsWhere(
                  and(confirmed, isNotNull(accountProfiles.publishedAt)),
                ),
                recent: accountsWhere(and(confirmed, recent)),
                recentBefore: accountsWhere(and(confirmed, recentBefore, sql`not (${recent})`)),
              })
              .from(accounts)
              .leftJoin(accountProfiles, eq(accountProfiles.accountId, accounts.id)),
            tx
              .select({ month, accounts: count() })
              .from(accounts)
              .where(and(confirmed, gte(month, monthsUpTo(now)[0]!)))
              // By its place in the list: the time zone is a parameter, and one written twice is
              // two parameters, which the database does not take for the same expression.
              .groupBy(sql`1`),
            tx
              .select({ open: count(), oldest: min(profileReports.createdAt) })
              .from(profileReports)
              .where(isNull(profileReports.closedAt)),
            tx
              .select({ requests: count() })
              .from(accountProfiles)
              .where(
                and(
                  isNotNull(accountProfiles.takenDownAt),
                  isNotNull(accountProfiles.reviewRequestedAt),
                ),
              ),
          ]),
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      )

    return {
      waiting: {
        openReports: reports!.open,
        oldestOpenReportAt: reports!.oldest?.toISOString() ?? null,
        reviewRequests: reviews!.requests,
      },
      ...tenantStatistics({ tenants: tenantRows, editions: editionRows, files, now }),
      accounts: accountRow!,
      months: lastMonths(months, now),
    }
  }
}
