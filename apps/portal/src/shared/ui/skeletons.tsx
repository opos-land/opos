import type { ReactNode } from 'react'
import { Blocks, Loading } from './loading'
import { PageFrame, pageHeadingClass } from './page'
import { Skeleton } from './skeleton'

export function FormSkeleton({ fields = 4, action = true }: { fields?: number; action?: boolean }) {
  return (
    <Blocks>
      <div data-slot="skeleton-form" className="flex flex-col gap-4">
        {Array.from({ length: fields }, (_, field) => (
          <div key={field} data-slot="skeleton-field" className="flex w-full flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        {action && <Skeleton data-slot="skeleton-action" className="h-11 w-28" />}
      </div>
    </Blocks>
  )
}

/**
 * A page while its data is asked for, picturing the folder of `Page`. A known title stays a real
 * heading and a known lead real text, outside the status and the hidden blocks; a title that
 * comes with the data is a block.
 */
export function PageSkeleton({
  title,
  lead,
  back = true,
  width = 'text',
  children,
}: {
  title?: ReactNode
  /** A lead the page knows before its data, drawn for real as `Page` draws it. */
  lead?: ReactNode
  /** Whether the loaded page has a way back, drawn as a block so that the page does not shift. */
  back?: boolean
  width?: 'text' | 'wide'
  children?: ReactNode
}) {
  return (
    <Loading>
      <PageFrame
        lead={lead}
        width={width}
        head={
          <>
            {back && (
              <Blocks>
                <Skeleton data-slot="skeleton-back" className="bg-plate-foreground/15 h-5 w-24" />
              </Blocks>
            )}
            {title ? (
              <h1 className={pageHeadingClass}>{title}</h1>
            ) : (
              <Blocks>
                <Skeleton
                  data-slot="skeleton-heading"
                  className="bg-plate-foreground/15 h-8 w-3/4 md:h-11 lg:h-14"
                />
              </Blocks>
            )}
          </>
        }
      >
        {children}
      </PageFrame>
    </Loading>
  )
}

/**
 * A link of the header as a silent block, fading in like the others: the header stands outside the
 * page's own wait.
 */
export function LinkSkeleton() {
  return (
    <Blocks inline>
      <Skeleton data-slot="skeleton-link" className="inline-block h-6 w-16" />
    </Blocks>
  )
}
