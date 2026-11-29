import { Plural, Trans } from '@lingui/react/macro'
import { type PublicProgramItem } from '@opos/contract'
import { cn } from 'cn'
import { ErrorMessage, PrefetchLink } from '../../../shared/ui'
import { prefetchProgramItem } from '../api/prefetch'
import { useConventionTime } from '../hooks/use-convention-time'
import { useLikes } from '../hooks/use-likes'
import { LikeHeart } from './like-heart'
import { SpeakerNames } from './speaker-names'

/**
 * The items of one day of a programme, each an index card: its hours in the convention's zone
 * on the tab, then its title leading to its page, its speakers, its likes and the like itself.
 * A card the account likes takes the second color, tab and all. A list of items of several days
 * names the day on the tab too.
 */
export function ProgramList({
  items,
  timeZone,
  editionPath,
  tenantSlug,
  editionSlug,
  editionId,
  ended,
  dated = false,
}: {
  items: PublicProgramItem[]
  timeZone: string
  editionPath: string
  tenantSlug: string
  editionSlug: string
  editionId: string
  ended: boolean
  dated?: boolean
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
      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const count = item.speakers.length
          const likes = item.likeCount
          const mine = liked.has(item.id)
          return (
            <li key={item.id} data-liked={mine ? '' : undefined} className="flex flex-col">
              <span
                className={cn(
                  'index-tab',
                  mine && 'bg-highlight text-highlight-foreground dark:border-highlight',
                )}
              >
                {dated
                  ? time.shortWhen(item.startsAt, item.endsAt)
                  : time.hours(item.startsAt, item.endsAt)}
              </span>
              <div
                className={cn(
                  'index-card grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-x-2 py-3 pr-1.5 pl-3.5',
                  mine && 'bg-tint dark:border-transparent',
                )}
              >
                <div className="flex flex-col gap-0.5">
                  <PrefetchLink
                    to={`${editionPath}/program/${item.id}`}
                    prefetch={(client) =>
                      prefetchProgramItem(client, tenantSlug, editionSlug, item.id)
                    }
                    className="text-base leading-snug font-bold text-balance underline-offset-4 hover:underline"
                  >
                    {item.title}
                  </PrefetchLink>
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
                <span className="-my-1.5 justify-self-end">
                  <LikeHeart
                    likes={liking}
                    editionId={editionId}
                    programItemId={item.id}
                    ended={ended}
                  />
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
