import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Blocks, Loading } from './loading'
import { PageFrame, pageHeadingClass } from './page'
import { Skeleton, SKELETON_CLASSES } from './skeleton'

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
 * heading and a known lead real text, outside the status and the hidden blocks; a title or a lead
 * that comes with the data is a block. The actions, the aside and the tabs are the caller's
 * pictures of them, standing where `Page` stands them.
 */
export function PageSkeleton({
  title,
  lead,
  back = true,
  width = 'text',
  actions,
  aside,
  asideOnPhones,
  tabs,
  children,
}: {
  title?: ReactNode
  /**
   * The text of a lead the page knows before its data, drawn for real as `Page` draws it, or
   * `true` for a lead that comes with the data, drawn as a block in its line.
   */
  lead?: ReactNode
  /**
   * The way back: a link the page knows before its data, drawn for real as `Page` draws it, or
   * whether the loaded page has one, drawn as a block so that the page does not shift.
   */
  back?: ReactNode
  width?: 'text' | 'wide'
  actions?: ReactNode
  aside?: ReactNode
  asideOnPhones?: boolean
  tabs?: ReactNode
  children?: ReactNode
}) {
  return (
    <Loading>
      <PageFrame
        lead={lead === true ? <LeadSkeleton /> : lead}
        width={width}
        actions={actions}
        aside={aside}
        asideOnPhones={asideOnPhones}
        tabs={tabs}
        head={
          <>
            {back === true ? (
              <Blocks>
                <Skeleton data-slot="skeleton-back" className="bg-plate-foreground/15 h-5 w-24" />
              </Blocks>
            ) : (
              back && <p className="text-sm">{back}</p>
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
 * A button of a page's folder while what it does is read, as tall and as round as the plate's
 * button, so the folder does not move when the button comes.
 */
export function PlateActionSkeleton() {
  return (
    <Blocks>
      <Skeleton
        data-slot="skeleton-action"
        className="bg-plate-foreground/15 h-11 w-32 rounded-lg lg:h-12 lg:w-36"
      />
    </Blocks>
  )
}

/** A lead that comes with the data: a block inside the lead's own line, on the plate. */
function LeadSkeleton() {
  return (
    <Blocks inline>
      <span
        data-slot="skeleton-lead"
        className={cn(
          SKELETON_CLASSES,
          'bg-plate-foreground/15 inline-block h-4 w-64 max-w-full align-middle',
        )}
      />
    </Blocks>
  )
}

/**
 * A link of the header as a silent block, fading in like the others: the header stands outside the
 * page's own wait. It is a `span`, as anything inside a line must be.
 */
export function LinkSkeleton() {
  return (
    <Blocks inline>
      <span data-slot="skeleton-link" className={cn(SKELETON_CLASSES, 'inline-block h-6 w-16')} />
    </Blocks>
  )
}
