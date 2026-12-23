import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Blocks, Loading, TextSkeleton } from './loading'
import { FRAME_CLASSES, FRAME_HEADER_CLASSES, FRAME_TABS_CLASSES, PageHeader } from './page'
import { Skeleton } from './skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table'

/** Widths of the lines that picture text, in a fixed cycle so that a screen looks the same twice. */
const LINE_WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-2/5']

/** How many tabs `AdminNavigation` has. */
const TABS = 6

export function TableSkeleton({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <Blocks>
      <Table data-slot="skeleton-table">
        <TableHeader>
          <TableRow>
            {Array.from({ length: columns }, (_, column) => (
              <TableHead key={column}>
                <Skeleton className="h-4 w-20" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }, (_, row) => (
            <TableRow key={row}>
              {Array.from({ length: columns }, (_, column) => (
                <TableCell key={column}>
                  <Skeleton
                    className={cn('h-4', LINE_WIDTHS[(row + column) % LINE_WIDTHS.length])}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Blocks>
  )
}

export function FormSkeleton({ fields = 4, action = true }: { fields?: number; action?: boolean }) {
  return (
    <Blocks>
      <div data-slot="skeleton-form" className="flex max-w-lg flex-col gap-4">
        {Array.from({ length: fields }, (_, field) => (
          <div key={field} data-slot="skeleton-field" className="flex w-full flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8.5 w-full" />
          </div>
        ))}
        {action && <Skeleton data-slot="skeleton-action" className="h-8.5 w-28" />}
      </div>
    </Blocks>
  )
}

export function TilesSkeleton({ count = 3 }: { count?: number }) {
  return (
    <Blocks>
      <div data-slot="skeleton-tiles" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, tile) => (
          <Skeleton key={tile} className="h-24 w-full" />
        ))}
      </div>
    </Blocks>
  )
}

export function ChartSkeleton() {
  return (
    <Blocks>
      <Skeleton data-slot="skeleton-chart" className="h-64 w-full rounded-xl" />
    </Blocks>
  )
}

/**
 * A page while its data is asked for. A known title stays a real heading, and a known description
 * under it real text, outside the status and the hidden blocks; a title that comes with the data
 * is a block, and so is any description under it, as is one that comes with the data.
 */
export function PageSkeleton({
  title,
  description = false,
  children,
}: {
  title?: ReactNode
  /** `true` for a description that comes with the data; the text of one the page knows. */
  description?: ReactNode
  children?: ReactNode
}) {
  return (
    <Loading>
      {title ? (
        <PageHeader title={title} description={description === true ? undefined : description} />
      ) : (
        <Blocks className="mb-6 flex flex-col gap-2">
          <Skeleton data-slot="skeleton-heading" className="h-8 w-64" />
          {description && <Skeleton className="h-4 w-96 max-w-full" />}
        </Blocks>
      )}
      {title && description === true && (
        <Blocks className="-mt-4 mb-6">
          <Skeleton className="h-4 w-96 max-w-full" />
        </Blocks>
      )}
      {children}
    </Loading>
  )
}

/**
 * The navigation row of the frame: the tabs and the line they stand on, as `AdminNavigation`
 * draws them. A tab is as tall as the real one: two lines of padding, a line of text and the border.
 */
export function NavigationSkeleton() {
  return (
    <div data-slot="skeleton-navigation" className={FRAME_TABS_CLASSES}>
      {Array.from({ length: TABS }, (_, tab) => (
        <Skeleton key={tab} className="mr-1 h-8.5 w-24 shrink-0 rounded-b-none" />
      ))}
      <span aria-hidden className="grow border-b" />
    </div>
  )
}

/**
 * What the frame holds under its header while a page waits: the navigation, and the heading and
 * text of a page in one padded block. The session's wait and the gate's draw this same half, so
 * the hand-over moves nothing. It sits inside a `Blocks`.
 */
export function FrameBodySkeleton() {
  return (
    <>
      <NavigationSkeleton />
      <div className="flex flex-col gap-4 py-6">
        <Skeleton className="h-8 w-64" />
        <TextSkeleton />
      </div>
    </>
  )
}

/** The frame of a signed-in page as a still picture, for the wait before the frame can be built. */
export function ShellSkeleton() {
  return (
    <Loading>
      <Blocks className={FRAME_CLASSES}>
        <div className={FRAME_HEADER_CLASSES}>
          <Skeleton className="h-4 w-40" />
          <Skeleton data-slot="skeleton-account" className="h-8.5 w-48" />
        </div>
        <FrameBodySkeleton />
      </Blocks>
    </Loading>
  )
}
