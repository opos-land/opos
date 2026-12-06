import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Blocks, Loading } from './loading'
import { pageBodyClass, pageFolderRowClass, pageHeadingClass, pageHeadingColumnClass } from './page'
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
 * heading, outside the status and the hidden blocks; one that comes with the data is a block.
 */
export function PageSkeleton({
  title,
  back = true,
  width = 'text',
  children,
}: {
  title?: ReactNode
  /** Whether the loaded page has a way back, drawn as a block so that the page does not shift. */
  back?: boolean
  width?: 'text' | 'wide'
  children?: ReactNode
}) {
  return (
    <Loading>
      <section data-slot="page" className="flex flex-col">
        <header className="flex flex-col">
          <div data-slot="folder" className="bg-plate text-plate-foreground">
            <div className={pageFolderRowClass}>
              <div className={pageHeadingColumnClass}>
                {back && (
                  <Blocks>
                    <Skeleton
                      data-slot="skeleton-back"
                      className="bg-plate-foreground/15 h-5 w-24"
                    />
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
              </div>
            </div>
          </div>
        </header>
        <div className={pageBodyClass}>
          <div
            data-width={width}
            className={cn('flex flex-col gap-6', width === 'text' && 'max-w-2xl')}
          >
            {children}
          </div>
        </div>
      </section>
    </Loading>
  )
}

/** A link of the header as a silent block: the header stands outside the page's own wait. */
export function LinkSkeleton() {
  return <Skeleton aria-hidden="true" data-slot="skeleton-link" className="inline-block h-6 w-16" />
}
