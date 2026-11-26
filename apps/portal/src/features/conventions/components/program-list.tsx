import { Plural, Trans } from '@lingui/react/macro'
import { type PublicProgramItem } from '@opos/contract'
import { cn } from 'cn'
import { Link } from 'react-router'
import { ErrorMessage, linkClass } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'
import { useLikes } from '../hooks/use-likes'
import { planStretch, type PlanStretch } from '../model/plan-stretch'
import { programDays } from '../model/program-days'
import { LikeHeart } from './like-heart'
import { SpeakerNames } from './speaker-names'

/** An item's place on the scale of hours: a thin tick, or a bold one once the item is liked. */
const tick =
  "before:absolute before:top-2.5 before:left-1/2 before:-translate-x-1/2 before:content-['']"

/** The plan's line along the scale, by where the item stands on the stretch. */
const line: Record<Exclude<PlanStretch, null>, string> = {
  from: 'after:top-2.5 after:bottom-0',
  through: 'after:inset-y-0',
  to: 'after:top-0 after:h-3',
}

/**
 * An edition's programme, day by day in the convention's zone, in one column along a scale of
 * hours. Each item carries its like; the items the account likes are bold ticks on the scale,
 * and the stretch between the first and the last of a day is its plan.
 */
export function ProgramList({
  items,
  timeZone,
  editionPath,
  tenantSlug,
  editionId,
  ended,
}: {
  items: PublicProgramItem[]
  timeZone: string
  editionPath: string
  tenantSlug: string
  editionId: string
  ended: boolean
}) {
  const time = useConventionTime(timeZone)
  const liking = useLikes(tenantSlug)
  const liked = new Set(liking.schedule.data?.map((item) => item.id))

  if (items.length === 0) {
    return (
      <p>
        <Trans>There is no programme yet.</Trans>
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {liking.schedule.isError && <ErrorMessage error={liking.schedule.error} />}
      {programDays(items, timeZone).map(({ day, items: dayItems }) => {
        const stretch = planStretch(dayItems, liked)
        return (
          <section key={day} className="flex flex-col gap-3">
            <h3 className="font-semibold first-letter:uppercase">
              {time.day(dayItems[0]!.startsAt)}
            </h3>
            <ul className="grid grid-cols-[max-content_1.25rem_minmax(0,1fr)_2.75rem] gap-x-2">
              {dayItems.map((item, index) => {
                const count = item.speakers.length
                const likes = item.likeCount
                const plan = stretch[index] ?? null
                return (
                  <li
                    key={item.id}
                    data-plan={plan ?? undefined}
                    className="col-span-4 grid grid-cols-subgrid"
                  >
                    <span className="pt-0.5 text-sm leading-5 font-semibold whitespace-nowrap tabular-nums">
                      <span className="block">{time.hour(item.startsAt)}</span>
                      <span className="sr-only"> – </span>
                      <span className="text-muted-foreground block font-normal">
                        {time.hour(item.endsAt)}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'scale-hours relative',
                        tick,
                        liked.has(item.id)
                          ? 'before:bg-primary before:-mt-0.5 before:h-1 before:w-4.5'
                          : 'before:bg-foreground before:h-px before:w-3',
                        plan &&
                          "after:bg-primary after:absolute after:left-1/2 after:w-[3px] after:-translate-x-1/2 after:content-['']",
                        plan && line[plan],
                      )}
                    />
                    <div className="flex flex-col gap-1 pb-5">
                      <Link
                        to={`${editionPath}/program/${item.id}`}
                        className={cn(linkClass, 'font-semibold')}
                      >
                        {item.title}
                      </Link>
                      {count > 0 && (
                        <span className="text-sm">
                          <Plural value={count} one="Speaker:" other="Speakers:" />{' '}
                          <SpeakerNames speakers={item.speakers} />
                        </span>
                      )}
                      <span className="text-muted-foreground text-sm">
                        <Plural value={likes} one="# like" other="# likes" />
                      </span>
                    </div>
                    <span className="-mt-2.5 justify-self-end">
                      <LikeHeart
                        likes={liking}
                        editionId={editionId}
                        programItemId={item.id}
                        ended={ended}
                      />
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
