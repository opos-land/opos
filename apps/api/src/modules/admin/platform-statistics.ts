import { type AdminStatistics, type TenantStage, type TenantStatistics } from '@opos/contract'
import { toZonedWallTime } from '@opos/i18n'

// How the numbers of the platform's statistics come from the rows the database answers
// (docs/specs/0035-platform-statistics.md, S4-S10).

/** The time zone the months of the platform turn in: a number of no tenant has none of its own. */
export const PLATFORM_TIME_ZONE = 'Europe/Warsaw'

const DAY = 24 * 60 * 60 * 1000

/** How long a tenant or an account counts as new. */
export const RECENT_DAYS = 30

/**
 * The moment `days` times 24 hours before `now`: the tenants and the accounts are counted by the
 * same one, which no change of the clocks and no time zone of a database session moves.
 */
export const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY)

/** How many months the new accounts are told for, the current one included. */
export const MONTHS = 12

export interface CountedTenant {
  id: string
  name: string
  timezone: string
  suspendedAt: Date | null
  createdAt: Date
}

export interface CountedEdition {
  tenantId: string
  startsAt: Date
  endsAt: Date
  isPublished: boolean
  shopOpen: boolean
}

function stageOf(editions: readonly CountedEdition[]): TenantStage {
  if (editions.length === 0) return 'no-edition'
  const published = editions.filter((edition) => edition.isPublished)
  if (published.length === 0) return 'edition'
  return published.some((edition) => edition.shopOpen) ? 'open-shop' : 'published'
}

const isAhead = (edition: CountedEdition | undefined, now: Date) =>
  edition !== undefined && edition.endsAt > now

const publishedFirst = (a: CountedEdition, b: CountedEdition) =>
  Number(b.isPublished) - Number(a.isPublished)

/**
 * The one under way or coming that starts first; without one, the last that ended. Of two at once
 * the published one, so that the answer never depends on the order the rows were read in.
 */
function nearestOf(editions: readonly CountedEdition[], now: Date): CountedEdition | undefined {
  const ahead = editions.filter((edition) => isAhead(edition, now))
  return ahead.length > 0
    ? ahead.toSorted(
        (a, b) =>
          a.startsAt.getTime() - b.startsAt.getTime() ||
          publishedFirst(a, b) ||
          a.endsAt.getTime() - b.endsAt.getTime(),
      )[0]
    : editions.toSorted(
        (a, b) =>
          b.endsAt.getTime() - a.endsAt.getTime() ||
          publishedFirst(a, b) ||
          b.startsAt.getTime() - a.startsAt.getTime(),
      )[0]
}

/**
 * The counts of the tenants and of their editions, and a row a tenant. The tenants come in by
 * name; those with an edition under way or coming go first, by its start, and the others keep
 * their order.
 */
export function tenantStatistics({
  tenants,
  editions,
  files,
  now,
}: {
  tenants: readonly CountedTenant[]
  editions: readonly CountedEdition[]
  files: readonly { tenantId: string; bytes: number }[]
  now: Date
}): Pick<AdminStatistics, 'tenants' | 'editions' | 'tenantRows'> {
  const editionsOf = Map.groupBy(editions, (edition) => edition.tenantId)
  const bytesOf = new Map(files.map(({ tenantId, bytes }) => [tenantId, bytes]))
  const since = daysBefore(now, RECENT_DAYS)

  const counted = tenants.map((tenant) => {
    const own = editionsOf.get(tenant.id) ?? []
    const nearest = nearestOf(own, now)
    const row: TenantStatistics = {
      id: tenant.id,
      name: tenant.name,
      timezone: tenant.timezone,
      suspended: tenant.suspendedAt !== null,
      stage: stageOf(own),
      nearestEdition: nearest
        ? {
            startsAt: nearest.startsAt.toISOString(),
            endsAt: nearest.endsAt.toISOString(),
            isPublished: nearest.isPublished,
          }
        : null,
      fileBytes: bytesOf.get(tenant.id) ?? 0,
    }
    return { row, own, nearest }
  })

  const ahead = counted
    .filter(({ nearest }) => isAhead(nearest, now))
    .toSorted((a, b) => a.nearest!.startsAt.getTime() - b.nearest!.startsAt.getTime())
  const others = counted.filter(({ nearest }) => !isAhead(nearest, now))

  const active = counted.filter(({ row }) => !row.suspended)
  const reached = (...stages: TenantStage[]) =>
    active.filter(({ row }) => stages.includes(row.stage)).length
  const held = active.flatMap(({ own }) => own)
  const published = held.filter((edition) => edition.isPublished)

  return {
    tenants: {
      active: active.length,
      suspended: counted.length - active.length,
      recent: tenants.filter((tenant) => tenant.createdAt > since).length,
      withEdition: reached('edition', 'published', 'open-shop'),
      withPublishedEdition: reached('published', 'open-shop'),
      withOpenShop: reached('open-shop'),
    },
    editions: {
      coming: published.filter(({ startsAt }) => startsAt > now).length,
      underWay: published.filter(({ startsAt, endsAt }) => startsAt <= now && endsAt > now).length,
      past: published.filter(({ endsAt }) => endsAt <= now).length,
      unpublished: held.length - published.length,
    },
    tenantRows: [...ahead, ...others].map(({ row }) => row),
  }
}

/** The last twelve months of Polish time, oldest first, as `YYYY-MM`. */
export function monthsUpTo(now: Date): string[] {
  const [year, month] = toZonedWallTime(now, PLATFORM_TIME_ZONE).split('-').map(Number) as [
    number,
    number,
  ]
  return Array.from({ length: MONTHS }, (_, index) =>
    new Date(Date.UTC(year, month - MONTHS + index, 1)).toISOString().slice(0, 7),
  )
}

/** The accounts of each of the last twelve months, a month nobody was counted in at zero. */
export function lastMonths(
  counted: readonly { month: string; accounts: number }[],
  now: Date,
): AdminStatistics['months'] {
  const accountsOf = new Map(counted.map(({ month, accounts }) => [month, accounts]))
  return monthsUpTo(now).map((month) => ({ month, accounts: accountsOf.get(month) ?? 0 }))
}
