import { Trans } from '@lingui/react/macro'
import { type ReactNode } from 'react'
import { Section } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'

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
    <Section title={<Trans>Key dates</Trans>} className="gap-0 px-5 py-1.5 text-[0.9375rem]">
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div
            key={row.at}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-t py-3 first:border-t-0"
          >
            <dt className="font-extrabold tabular-nums">{time.shortDate(row.at)}</dt>
            <dd>{row.says}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
