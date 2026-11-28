import { Trans, useLingui } from '@lingui/react/macro'
import { toZonedWallTime } from '@opos/i18n'
import { useQuery } from '@tanstack/react-query'
import { useParams, useSearchParams } from 'react-router'
import { isNotFound } from '../../../shared/lib/errors'
import { usePageTitle } from '../../../shared/lib/page-title'
import {
  ErrorMessage,
  LoadingView,
  NotFoundView,
  Page,
  plateLinkClass,
  PrefetchLink,
} from '../../../shared/ui'
import { prefetchEdition } from '../api/prefetch'
import { conventionOptions, editionOptions, programItemsOptions } from '../api/conventions'
import { ProgramDayTabs } from '../components/program-day-tabs'
import { ProgramList } from '../components/program-list'
import { useConventionTime } from '../hooks/use-convention-time'
import { openDay, programDays } from '../model/program-days'

/**
 * The programme of one published edition, past or coming, a day at a time: its days are tabs,
 * and it opens on today while the edition runs. The address keeps the day that is open.
 */
export function EditionProgramPage() {
  const { t } = useLingui()
  const { tenantSlug = '', editionSlug = '' } = useParams()
  const [search] = useSearchParams()
  const convention = useQuery(conventionOptions(tenantSlug))
  const edition = useQuery(editionOptions(tenantSlug, editionSlug))
  usePageTitle(t`Programme`, edition.data?.name ?? convention.data?.name)
  const items = useQuery({
    ...programItemsOptions(tenantSlug, editionSlug),
    enabled: Boolean(edition.data),
  })
  const timeZone = convention.data?.timezone ?? 'UTC'
  const time = useConventionTime(timeZone)
  const editionPath = `/conventions/${tenantSlug}/${editionSlug}`

  if (convention.isError || edition.isError) {
    const failed = convention.error ?? edition.error
    return isNotFound(failed) ? <NotFoundView /> : <ErrorMessage error={failed} />
  }
  if (convention.isPending || edition.isPending) return <LoadingView />

  const editionName = edition.data.name
  const days = programDays(items.data ?? [], timeZone)
  const today = toZonedWallTime(new Date(), timeZone).slice(0, 10)
  const open = days.find(
    ({ day }) =>
      day ===
      openDay(
        days.map((each) => each.day),
        search.get('day'),
        today,
      ),
  )
  return (
    <Page
      title={<Trans>Programme</Trans>}
      back={
        <PrefetchLink
          to={editionPath}
          prefetch={(client) => prefetchEdition(client, tenantSlug, editionSlug)}
          className={plateLinkClass}
        >
          <Trans>Back to {editionName}</Trans>
        </PrefetchLink>
      }
      tabs={
        days.length > 0 && (
          <ProgramDayTabs
            days={days.map(({ day }) => day)}
            open={open?.day}
            today={today}
            timeZone={timeZone}
          />
        )
      }
    >
      {items.isPending ? (
        <LoadingView />
      ) : items.isError ? (
        <ErrorMessage error={items.error} />
      ) : (
        <>
          {open && (
            <h2 className="font-semibold first-letter:uppercase">
              {time.day(open.items[0]!.startsAt)}
            </h2>
          )}
          <ProgramList
            items={open?.items ?? []}
            timeZone={timeZone}
            editionPath={editionPath}
            tenantSlug={tenantSlug}
            editionSlug={editionSlug}
            editionId={edition.data.id}
            ended={new Date(edition.data.endsAt) <= new Date()}
          />
        </>
      )}
    </Page>
  )
}
