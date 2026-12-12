import { Blocks, Skeleton } from '../../../shared/ui'

// The account's orders while they are read, each shape where what it pictures will stand
// (docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md).

/** A row of a list of orders: its number and its status, its edition and day, and its total. */
function OrderRowSkeleton() {
  return (
    <div data-slot="skeleton-order" className="flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-16" />
      </div>
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-5 w-20" />
    </div>
  )
}

/** The rows of a list of orders while its convention's orders are read. */
export function OrderRowsSkeleton() {
  return (
    <Blocks className="flex flex-col gap-3">
      <OrderRowSkeleton />
      <OrderRowSkeleton />
    </Blocks>
  )
}

/**
 * The groups of the account's orders while it is not known which editions they are in: each a tab
 * for the edition, and a card with the convention's name and a row.
 */
export function EditionOrdersSkeleton() {
  return (
    <Blocks className="flex flex-col gap-6">
      {[0, 1].map((group) => (
        <div key={group} data-slot="skeleton-order-group" className="flex flex-col">
          <div className="index-tab">
            <Skeleton className="h-4 w-28" />
          </div>
          <div className="index-card flex flex-col gap-4 p-4">
            <Skeleton className="h-4 w-24" />
            <OrderRowSkeleton />
          </div>
        </div>
      ))}
    </Blocks>
  )
}
