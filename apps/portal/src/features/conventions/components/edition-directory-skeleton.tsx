import { cn } from 'cn'
import { Blocks, Skeleton } from '../../../shared/ui'
import { cardBodyClass, cardFrameClass, cardStripRatioClass, entryClass } from './edition-card'

/** The frame of a group of the directory: its heading centred over its editions. */
export const groupClass = 'flex flex-col items-center gap-4'
/** The list of a group's editions: cards of one width, side by side as the column holds them. */
export const entryListClass = 'flex w-full flex-wrap justify-center gap-4'
/** A group's heading: its month over its year, centred. */
export const groupHeadingWidthClass = 'flex flex-col items-center'

/** The directory while its first part is read: a group heading and three entries shaped as cards. */
export function EditionDirectorySkeleton() {
  return (
    <Blocks>
      <div data-slot="skeleton-group" className={groupClass}>
        <div className={groupHeadingWidthClass}>
          <Skeleton data-slot="skeleton-group-heading" className="h-11 w-32 max-w-full" />
        </div>
        <ul className={entryListClass}>
          {Array.from({ length: 3 }, (_, entry) => (
            <li key={entry} data-slot="skeleton-entry" className={entryClass}>
              <div className="index-tab">
                <Skeleton className="h-5 w-24 max-w-full" />
              </div>
              <div className={cardFrameClass}>
                <Skeleton className={cn(cardStripRatioClass, 'w-full rounded-none')} />
                <div className={cn('flex flex-col gap-1', cardBodyClass)}>
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-5 w-2/3" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Blocks>
  )
}
