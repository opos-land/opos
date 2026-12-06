import { cn } from 'cn'
import { Blocks, PageSkeleton, Skeleton, TextSkeleton } from '../../../shared/ui'
import { EditionKeyDatesSkeleton } from './edition-key-dates'

/** The row of the tabs under an edition's folder, which lead to the parts of its page. */
export const partTabsClass = '-mx-1 flex gap-2 overflow-x-auto px-1 py-1'

/** Widths of the tabs' blocks, in a fixed cycle so that the wait looks the same twice. */
const TAB_WIDTHS = ['w-20', 'w-24', 'w-16']

/**
 * The page of an edition while the edition is read: the way back, the name and the line of its
 * dates and place as blocks, the action that leads to the shop, the card of key dates beside the
 * name, under it on a phone as the page keeps it, and the row of tabs under the folder.
 */
export function EditionPageSkeleton() {
  return (
    <PageSkeleton
      width="wide"
      lead
      actions={
        <Blocks>
          {/* As tall and as round as the plate's button, at the width of "Buy a ticket". */}
          <Skeleton
            data-slot="skeleton-action"
            className="bg-plate-foreground/15 h-11 w-32 rounded-lg lg:h-12 lg:w-36"
          />
        </Blocks>
      }
      aside={<EditionKeyDatesSkeleton />}
      asideOnPhones
      tabs={
        <Blocks>
          <div data-slot="skeleton-tabs" className={partTabsClass}>
            {TAB_WIDTHS.map((width) => (
              <Skeleton key={width} className={cn('h-10 shrink-0 rounded-full', width)} />
            ))}
          </div>
        </Blocks>
      }
    >
      <TextSkeleton />
    </PageSkeleton>
  )
}
