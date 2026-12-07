import { cn } from 'cn'
import { Blocks, PageSkeleton, Skeleton, SKELETON_CLASSES, TextSkeleton } from '../../../shared/ui'
import { EditionKeyDatesSkeleton } from './edition-key-dates'

/** The row of the tabs under an edition's folder, which lead to the parts of its page. */
export const partTabsClass = '-mx-1 flex gap-2 overflow-x-auto px-1 py-1'

/** Widths of the tabs' blocks, in a fixed cycle so that the wait looks the same twice. */
const TAB_WIDTHS = ['w-20', 'w-24', 'w-16']

/**
 * The place of the action that leads to the shop, as tall and as round as the plate's button, at
 * the width of "Buy a ticket". The page draws it too while the shop's offer is read.
 */
export function EditionActionSkeleton() {
  return (
    <Blocks>
      <Skeleton
        data-slot="skeleton-action"
        className="bg-plate-foreground/15 h-11 w-32 rounded-lg lg:h-12 lg:w-36"
      />
    </Blocks>
  )
}

/**
 * The lead (the dates, then the place) as blocks in its own line. On a phone the real lead wraps
 * to a second, shorter line; from the width where it fits on one line the second block is gone.
 */
function EditionLeadSkeleton() {
  const block = cn(SKELETON_CLASSES, 'bg-plate-foreground/15 max-w-full')
  return (
    <Blocks inline>
      <span data-slot="skeleton-lead" className={cn(block, 'inline-block h-4 w-64 align-middle')} />
      <span data-slot="skeleton-lead" className={cn(block, 'my-1 block h-4 w-40 sm:hidden')} />
    </Blocks>
  )
}

/**
 * The page of an edition while the edition is read: the way back, the name and the line of its
 * dates and place as blocks, the action that leads to the shop, the card of key dates beside the
 * name, under it on a phone as the page keeps it, and the row of tabs under the folder.
 */
export function EditionPageSkeleton() {
  return (
    <PageSkeleton
      width="wide"
      lead={<EditionLeadSkeleton />}
      actions={<EditionActionSkeleton />}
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
