import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { type ReactNode } from 'react'
import { Blocks, Section, SKELETON_CLASSES } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'

/** The spacing and type of the card of key dates. */
export const keyDatesCardClass = 'gap-0 px-5 py-1.5 text-[0.9375rem]'
/** One key date: its day beside what happens then, a rule above all but the first. */
export const keyDateRowClass =
  'grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t py-3 first:border-t-0'

/** A block standing in one line of a key date's text, as tall as the line. */
function LineBlock({ className }: { className: string }) {
  return <span className={cn(SKELETON_CLASSES, 'inline-block h-4 align-middle', className)} />
}

/**
 * The card of key dates while the edition is read: its fixed title for real, and its start and
 * end as rows of blocks, as the card draws them.
 */
export function EditionKeyDatesSkeleton() {
  return (
    <Section title={<Trans>Key dates</Trans>} className={keyDatesCardClass}>
      <Blocks>
        {['w-24', 'w-20'].map((width) => (
          <div key={width} data-slot="skeleton-key-date" className={keyDateRowClass}>
            <div>
              <LineBlock className="w-14" />
            </div>
            <div>
              <LineBlock className={width} />
            </div>
          </div>
        ))}
      </Blocks>
    </Section>
  )
}

/**
 * The dates an edition's visitor plans around, on an index card in its folder, in the order they
 * come: when it starts and ends, with their hours in the convention's zone, and the last moment
 * merchandise can be pre-ordered, while the edition has one.
 */
export function EditionKeyDates({
  startsAt,
  endsAt,
  merchPreorderDeadline,
  timeZone,
}: {
  startsAt: string
  endsAt: string
  merchPreorderDeadline: string | null
  timeZone: string
}) {
  const time = useConventionTime(timeZone)
  const start = time.hour(startsAt)
  const end = time.hour(endsAt)
  const rows: { at: string; says: ReactNode }[] = [
    { at: startsAt, says: <Trans>Starts at {start}</Trans> },
    { at: endsAt, says: <Trans>Ends at {end}</Trans> },
  ]
  if (merchPreorderDeadline !== null) {
    const deadline = time.hour(merchPreorderDeadline)
    rows.push({
      at: merchPreorderDeadline,
      says: <Trans>Merchandise pre-orders end at {deadline}</Trans>,
    })
  }
  rows.sort((a, b) => a.at.localeCompare(b.at))

  return (
    <Section title={<Trans>Key dates</Trans>} className={keyDatesCardClass}>
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div key={row.at} className={keyDateRowClass}>
            <dt className="font-extrabold tabular-nums">{time.shortDate(row.at)}</dt>
            <dd>{row.says}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
