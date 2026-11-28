import { Plural, Trans } from '@lingui/react/macro'
import { type PublicProgramItem } from '@opos/contract'
import { cn } from 'cn'
import { Link } from 'react-router'
import { buttonVariants } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'
import { programDaySpans, programHighlights } from '../model/edition-program'
import { EditionBlock } from './edition-block'
import { ProgramList } from './program-list'

const HIGHLIGHTS = 3

/**
 * The programme on an edition's page: how many items it holds, the most liked of them, or the
 * first while none is liked, each day with its hours and items leading to that day, and the way
 * to the whole programme. A programme with no item says it is not out yet.
 */
export function EditionProgram({
  id,
  items,
  timeZone,
  editionPath,
  tenantSlug,
  editionSlug,
  editionId,
  ended,
}: {
  id: string
  items: PublicProgramItem[]
  timeZone: string
  editionPath: string
  tenantSlug: string
  editionSlug: string
  editionId: string
  ended: boolean
}) {
  const time = useConventionTime(timeZone)

  if (items.length === 0) {
    return (
      <EditionBlock
        id={id}
        title={<Trans>Programme</Trans>}
        lead={<Trans>The programme is not out yet.</Trans>}
      >
        {null}
      </EditionBlock>
    )
  }

  const highlights = programHighlights(items, HIGHLIGHTS)
  const days = programDaySpans(items, timeZone)
  return (
    <EditionBlock
      id={id}
      title={<Trans>Programme</Trans>}
      lead={
        <>
          <Plural value={items.length} one="# programme item." other="# programme items." />{' '}
          <Trans>Like one and it goes into your schedule.</Trans>
        </>
      }
    >
      <div className="flex flex-col gap-8 lg:flex-row lg:flex-wrap lg:items-start lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-[999_1_32rem]">
          <h3 className="font-extrabold">
            {highlights.liked ? (
              <Trans>Most added to schedules</Trans>
            ) : (
              <Trans>First on the programme</Trans>
            )}
          </h3>
          <ProgramList
            items={highlights.items}
            timeZone={timeZone}
            editionPath={editionPath}
            tenantSlug={tenantSlug}
            editionSlug={editionSlug}
            editionId={editionId}
            ended={ended}
            dated
          />
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:flex-[1_1_18rem]">
          <h3 className="font-extrabold">
            <Trans>Day by day</Trans>
          </h3>
          <ul className="flex flex-col gap-2">
            {days.map((day) => (
              <li key={day.day}>
                <Link to={`${editionPath}/program?day=${day.day}`} className="group flex flex-col">
                  <span className="index-tab">
                    {time.shortDay(day.day).weekday}, {time.shortDate(day.startsAt)}
                  </span>
                  <span className="index-card group-hover:bg-secondary flex flex-wrap justify-between gap-x-3 px-4 py-3.5 transition-colors">
                    <span className="font-bold">{time.hours(day.startsAt, day.endsAt)}</span>
                    <span className="text-muted-foreground">
                      <Plural value={day.count} one="# item" other="# items" />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Link to={`${editionPath}/program`} className={cn(buttonVariants(), 'self-start')}>
        <Trans>See the whole programme</Trans>
      </Link>
    </EditionBlock>
  )
}
