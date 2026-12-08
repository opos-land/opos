import { cn } from 'cn'
import { Blocks, Skeleton } from '../../../shared/ui'
import { cardBodyClass, cardFrameClass, cardStripRatioClass } from './edition-card'

/** The frame of a group of the directory: its heading beside its editions on a wide screen. */
export const groupClass =
  'flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:gap-x-10 lg:gap-y-3 lg:not-first:border-t lg:not-first:pt-8'
/** The list of a group's editions: one under another, a grid of cards on a wide screen. */
export const entryListClass =
  'flex flex-col gap-2.5 lg:grid lg:flex-[1_1_30rem] lg:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] lg:gap-5'
/** The width of a group's heading beside its editions on a wide screen. */
export const groupHeadingWidthClass = 'lg:flex-[0_0_12.5rem]'

/** The directory while its first part is read: a group heading and three entries shaped as cards. */
export function EditionDirectorySkeleton() {
  return (
    <Blocks>
      <div data-slot="skeleton-group" className={groupClass}>
        <div className={groupHeadingWidthClass}>
          <Skeleton data-slot="skeleton-group-heading" className="h-6 w-32 max-w-full lg:h-8" />
        </div>
        <ul className={entryListClass}>
          {Array.from({ length: 3 }, (_, entry) => (
            <li key={entry} data-slot="skeleton-entry" className="flex h-full flex-col gap-2">
              <Skeleton className="h-6 w-28 max-w-full" />
              <div className={cardFrameClass}>
                <Skeleton className={cn(cardStripRatioClass, 'w-full rounded-none')} />
                <div className={cn('flex flex-col gap-2', cardBodyClass)}>
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Blocks>
  )
}
