import { Trans, useLingui } from '@lingui/react/macro'
import { type AdminStatistics, type TenantStatistics } from '@opos/contract'
import { formatDateTime, formatFileSize } from '@opos/i18n'
import { useQuery } from '@tanstack/react-query'
import { activeLocale } from '../../../shared/lib/i18n'
import { usePageTitle } from '../../../shared/lib/page-title'
import { browserTimeZone } from '../../../shared/lib/time-zone'
import {
  Badge,
  ChartSkeleton,
  ErrorMessage,
  LinkRow,
  PageHeader,
  PageSkeleton,
  RowLink,
  Section,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSkeleton,
  TilesSkeleton,
} from '../../../shared/ui'
import { statisticsOptions } from '../api/statistics'
import { NewAccountsChart } from '../components/new-accounts-chart'
import { Tile, Tiles } from '../components/tiles'
import { STAGE_LABELS } from '../model/stages'

/** Numbers as the interface language writes them. */
function useNumbers() {
  const { i18n } = useLingui()
  return {
    number: (value: number) => i18n.number(value),
    /** `part` of `whole` as a percentage, or null when there is nothing to take a share of. */
    share: (part: number, whole: number) =>
      whole === 0 ? null : i18n.number(part / whole, { style: 'percent' }),
  }
}

/** The days an edition takes, in the time zone of its convention. */
const days = (edition: { startsAt: string; endsAt: string }, timeZone: string) =>
  new Intl.DateTimeFormat(activeLocale(), { dateStyle: 'medium', timeZone }).formatRange(
    new Date(edition.startsAt),
    new Date(edition.endsAt),
  )

/**
 * `/statistics`: how the platform grows, how far each convention has come and what waits for an
 * admin (docs/specs/0035-platform-statistics.md). Read only.
 */
export function StatisticsPage() {
  const { t } = useLingui()
  usePageTitle(t`Statistics`)
  const { number } = useNumbers()
  const statistics = useQuery(statisticsOptions())
  const title = <Trans>Statistics</Trans>
  const description = (
    <Trans>
      The platform as it is now. A deleted account or convention is in no number, those of past
      months included. What the conventions sell is not counted.
    </Trans>
  )

  if (statistics.isPending) {
    return (
      <main className="py-6">
        <PageSkeleton title={title} description={description}>
          <div className="flex flex-col gap-6">
            <TilesSkeleton count={2} />
            <TilesSkeleton count={6} />
            <TilesSkeleton count={4} />
            <TilesSkeleton count={5} />
            <ChartSkeleton />
            <TableSkeleton columns={4} />
          </div>
        </PageSkeleton>
      </main>
    )
  }
  if (statistics.isError) {
    return (
      <section className="p-8">
        <ErrorMessage error={statistics.error} />
      </section>
    )
  }
  const { waiting, tenants, editions, accounts, months, tenantRows } = statistics.data

  return (
    <main className="py-6">
      <PageHeader title={title} description={description} />
      <Waiting waiting={waiting} />
      <Conventions tenants={tenants} />
      <Section title={<Trans>Editions</Trans>}>
        <Tiles>
          <Tile
            label={<Trans comment="Published editions that have not begun">Coming</Trans>}
            value={number(editions.coming)}
          />
          <Tile
            label={<Trans comment="Published editions taking place now">Under way</Trans>}
            value={number(editions.underWay)}
          />
          <Tile
            label={<Trans comment="Published editions that have ended">Past</Trans>}
            value={number(editions.past)}
          />
          <Tile
            label={<Trans comment="Editions that are not published">Not published</Trans>}
            value={number(editions.unpublished)}
          />
        </Tiles>
      </Section>
      <Accounts accounts={accounts} />
      <Section title={<Trans>New accounts by month</Trans>}>
        <NewAccountsChart months={months} />
      </Section>
      <Section title={<Trans>Every convention</Trans>}>
        {tenantRows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            <Trans>No convention has been created yet.</Trans>
          </p>
        ) : (
          <ConventionsTable rows={tenantRows} />
        )}
      </Section>
    </main>
  )
}

function Waiting({ waiting }: { waiting: AdminStatistics['waiting'] }) {
  const { number } = useNumbers()
  const oldest =
    waiting.oldestOpenReportAt &&
    formatDateTime(new Date(waiting.oldestOpenReportAt), activeLocale(), browserTimeZone(), {
      dateStyle: 'medium',
    })
  return (
    <Section title={<Trans>Waiting for an administrator</Trans>}>
      <Tiles>
        <Tile
          label={<Trans>Open profile reports</Trans>}
          value={number(waiting.openReports)}
          note={oldest && <Trans>The oldest is from {oldest}</Trans>}
          to="/profile-reports"
        />
        <Tile
          label={
            <Trans comment="Profiles taken down whose account asked for a review">
              Reviews requested
            </Trans>
          }
          value={number(waiting.reviewRequests)}
          to="/profiles"
        />
      </Tiles>
    </Section>
  )
}

/** The conventions, then how many of the active ones reached each stage, the furthest last. */
function Conventions({ tenants }: { tenants: AdminStatistics['tenants'] }) {
  const { number, share } = useNumbers()
  const ofActive = (reached: number) => {
    const percent = share(reached, tenants.active)
    return (
      percent && (
        <Trans comment="A share of the active conventions">{percent} of the active ones</Trans>
      )
    )
  }
  return (
    <Section title={<Trans>Conventions</Trans>}>
      <Tiles>
        <Tile
          label={<Trans context="a count of conventions">Active</Trans>}
          value={number(tenants.active)}
        />
        <Tile
          label={<Trans context="a count of conventions">Suspended</Trans>}
          value={number(tenants.suspended)}
        />
        <Tile label={<Trans>New in the last 30 days</Trans>} value={number(tenants.recent)} />
        <Tile
          label={<Trans comment="Conventions that have an edition">With an edition</Trans>}
          value={number(tenants.withEdition)}
          note={ofActive(tenants.withEdition)}
        />
        <Tile
          label={<Trans>With a published edition</Trans>}
          value={number(tenants.withPublishedEdition)}
          note={ofActive(tenants.withPublishedEdition)}
        />
        <Tile
          label={<Trans>With an open shop</Trans>}
          value={number(tenants.withOpenShop)}
          note={ofActive(tenants.withOpenShop)}
        />
      </Tiles>
    </Section>
  )
}

function Accounts({ accounts }: { accounts: AdminStatistics['accounts'] }) {
  const { number, share } = useNumbers()
  const ofConfirmed = (part: number) => {
    const percent = share(part, accounts.confirmed)
    return (
      percent && (
        <Trans comment="A share of the confirmed accounts">{percent} of the confirmed ones</Trans>
      )
    )
  }
  const before = number(accounts.recentBefore)
  return (
    <Section title={<Trans>Accounts</Trans>}>
      <Tiles>
        <Tile
          label={<Trans comment="Accounts with a confirmed email address">Confirmed</Trans>}
          value={number(accounts.confirmed)}
        />
        <Tile
          label={
            <Trans comment="Accounts whose email address is not confirmed">Not confirmed</Trans>
          }
          value={number(accounts.unconfirmed)}
        />
        <Tile
          label={<Trans>New in the last 30 days</Trans>}
          value={number(accounts.recent)}
          note={<Trans>{before} in the 30 days before</Trans>}
        />
        <Tile
          label={<Trans>With two-factor authentication</Trans>}
          value={number(accounts.twoFactor)}
          note={ofConfirmed(accounts.twoFactor)}
        />
        <Tile
          label={<Trans>With a published profile</Trans>}
          value={number(accounts.publishedProfiles)}
          note={ofConfirmed(accounts.publishedProfiles)}
        />
      </Tiles>
    </Section>
  )
}

/** In the order the API gives: the conventions with an edition under way or coming first. */
function ConventionsTable({ rows }: { rows: TenantStatistics[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>
            <Trans>Name</Trans>
          </TableHead>
          <TableHead>
            <Trans comment="How far a convention has come">Stage</Trans>
          </TableHead>
          <TableHead>
            <Trans>Nearest edition</Trans>
          </TableHead>
          <TableHead className="text-right">
            <Trans comment="The size of the files a convention keeps">Files</Trans>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <LinkRow key={row.id} to={`/conventions/${row.id}`}>
            <TableCell>
              <RowLink to={`/conventions/${row.id}`}>{row.name}</RowLink>
            </TableCell>
            <TableCell>
              <Stage row={row} />
            </TableCell>
            <TableCell>
              {row.nearestEdition ? (
                <div className="flex flex-wrap items-center gap-2">
                  {days(row.nearestEdition, row.timezone)}
                  {!row.nearestEdition.isPublished && (
                    <Badge variant="outline">
                      <Trans context="an edition">Not published</Trans>
                    </Badge>
                  )}
                </div>
              ) : (
                '—'
              )}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatFileSize(row.fileBytes, activeLocale())}
            </TableCell>
          </LinkRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Stage({ row }: { row: TenantStatistics }) {
  const { i18n } = useLingui()
  if (row.suspended) {
    return (
      <Badge variant="destructive">
        <Trans comment="The state of a convention the admin suspended">Suspended</Trans>
      </Badge>
    )
  }
  return (
    <Badge variant={row.stage === 'open-shop' ? 'default' : 'secondary'}>
      {i18n._(STAGE_LABELS[row.stage])}
    </Badge>
  )
}
