import { Trans } from '@lingui/react/macro'
import { Blocks, Section, Skeleton } from '../../../shared/ui'

/** A block for a value the order tells, in its line of the details. */
function Value() {
  return (
    <Blocks>
      <Skeleton className="my-1 h-4 w-32" />
    </Blocks>
  )
}

/**
 * The body of an order while it is read, as `OrderBody` draws it
 * (docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md): the labels of its details and the
 * heading of its lines, which every order has, for real; blocks for what they hold, for its QR code
 * at the size it is drawn and for its lines. `holder` keeps a row for whom the order is for, where
 * the page tells it.
 */
export function OrderBodySkeleton({ holder = false }: { holder?: boolean }) {
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">
          <Trans>Status</Trans>
        </dt>
        <dd>
          <Value />
        </dd>
        <dt className="text-muted-foreground">
          <Trans>Placed</Trans>
        </dt>
        <dd>
          <Value />
        </dd>
        {holder && (
          <Blocks className="contents">
            <Skeleton data-slot="skeleton-holder" className="my-1 h-4 w-12" />
            <Skeleton className="my-1 h-4 w-32" />
          </Blocks>
        )}
      </dl>
      {/* Its QR code, under a tab of its own: an order that is not paid has none. */}
      <Blocks className="flex flex-col">
        <div className="index-tab">
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="index-card flex flex-col items-start gap-4 p-4">
          <Skeleton data-slot="skeleton-qr" className="size-60" />
          <Skeleton className="h-4 w-64 max-w-full" />
          <Skeleton className="h-4 w-full" />
        </div>
      </Blocks>
      <Section title={<Trans>What the order holds</Trans>}>
        <Blocks className="flex flex-col gap-3">
          {[0, 1, 2].map((line) => (
            <div
              key={line}
              data-slot="skeleton-line"
              className="flex items-center justify-between gap-4"
            >
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </Blocks>
      </Section>
    </>
  )
}
