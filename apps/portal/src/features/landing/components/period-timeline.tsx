import { Trans, useLingui } from '@lingui/react/macro'
import { type EditionListPeriod } from '@opos/contract'
import { cn } from 'cn'
import { PageTab, PageTabs } from '../../../shared/ui'
import { ArchiveIcon, UpcomingIcon } from '../../../shared/ui'

/** A pill of the timeline: a fixed width, so the two stand as the ends of one line. */
const pill = 'w-40'

/**
 * The heading of the home page's editions and the two parts they come in, as a timeline: the past
 * at its left end, the coming at its right, the heading between them. The line runs from the past
 * to the coming, in the first color on the side of the part that is open. A phone stacks the
 * heading over the pills and draws no line.
 */
export function PeriodTimeline({ period }: { period: EditionListPeriod }) {
  const { t } = useLingui()
  const coming = period === 'coming'
  return (
    <div className="relative flex flex-col items-center gap-3 sm:block sm:h-12">
      <span
        aria-hidden
        className={cn(
          'absolute inset-x-46 top-1/2 hidden h-px sm:block',
          coming
            ? 'from-border to-primary bg-linear-to-r from-50% to-50%'
            : 'from-primary to-border bg-linear-to-r from-50% to-50%',
        )}
      />
      <h2 className="text-section bg-background relative px-8.5 sm:absolute sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2">
        <Trans>Explore</Trans>
      </h2>
      <PageTabs
        label={t`Editions`}
        className="relative justify-center sm:h-12 sm:items-center sm:justify-between"
      >
        <PageTab to={{ search: '?editions=past' }} current={!coming} className={pill}>
          <ArchiveIcon aria-hidden className="size-4 shrink-0" />
          <Trans>Past</Trans>
        </PageTab>
        <PageTab to={{ search: '' }} current={coming} className={pill}>
          <Trans>Coming</Trans>
          <UpcomingIcon aria-hidden className="size-4 shrink-0" />
        </PageTab>
      </PageTabs>
    </div>
  )
}
