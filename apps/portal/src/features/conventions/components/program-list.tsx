import { Plural, Trans } from '@lingui/react/macro'
import { type PublicProgramItem } from '@opos/contract'
import { cn } from 'cn'
import { Link } from 'react-router'
import { ErrorMessage } from '../../../shared/ui'
import { useConventionTime } from '../hooks/use-convention-time'
import { useLikes } from '../hooks/use-likes'
import { LikeHeart } from './like-heart'
import { SpeakerNames } from './speaker-names'

/**
 * The items of one day of a programme, each a card: its hours in the convention's zone, its
 * title leading to its page, its speakers, its likes and the like itself. A card the account
 * likes takes the second color.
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
    <div className="flex flex-col gap-3">
      {liking.schedule.isError && <ErrorMessage error={liking.schedule.error} />}
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => {
          const count = item.speakers.length
          const likes = item.likeCount
          const mine = liked.has(item.id)
          return (
            <li
              key={item.id}
              data-liked={mine ? '' : undefined}
              className={cn(
                'grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-x-2 gap-y-1.5 rounded-xl border py-3 pr-1.5 pl-3.5',
                mine ? 'bg-tint border-transparent' : 'bg-card',
              )}
            >
              <span
                className={cn(
                  'justify-self-start rounded-full px-2.5 py-0.5 text-[0.8125rem] font-bold tabular-nums',
                  mine
                    ? 'bg-highlight text-highlight-foreground'
                    : 'bg-secondary text-secondary-foreground',
                )}
              >
                {time.hours(item.startsAt, item.endsAt)}
              </span>
              <div className="col-start-1 flex flex-col gap-0.5">
                <Link
                  to={`${editionPath}/program/${item.id}`}
                  className="text-base leading-snug font-bold text-balance underline-offset-4 hover:underline"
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
              <span className="col-start-2 row-span-2 row-start-1 -my-1.5 justify-self-end">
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
    </div>
  )
}
