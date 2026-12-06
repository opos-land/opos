import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react'
import { PageHeader } from './page'
import { Skeleton } from './skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table'

/** A wait that starts within this many milliseconds of another's end shows its blocks at once. */
export const FOLLOW_WINDOW_MS = 300

// The waits mounted now and when the last one unmounted, which decide whether a new wait follows.
let mounted = 0
let lastUnmount = Number.NEGATIVE_INFINITY

/** Whether a wait that mounts now follows another: one still shows, or one ended a moment ago. */
function followsAnother() {
  return mounted > 0 || Date.now() - lastUnmount < FOLLOW_WINDOW_MS
}

const LoadingContext = createContext<{ delayed: boolean } | null>(null)

/**
 * One wait: a status read aloud once, then the blocks that picture the content. Inside another
 * `Loading` it adds nothing of its own. While not `active` it announces nothing and its children
 * stand as if no `Loading` were there; the element structure is the same either way, so a section
 * that stops waiting is never mounted anew.
 */
export function Loading({ active = true, children }: { active?: boolean; children: ReactNode }) {
  const parent = useContext(LoadingContext)
  const waiting = active && parent === null
  // Decided when the wait starts: a wait never starts to follow another halfway.
  const value = useMemo(() => ({ delayed: waiting && !followsAnother() }), [waiting])

  useEffect(() => {
    if (!waiting) return
    mounted += 1
    return () => {
      mounted -= 1
      lastUnmount = Date.now()
    }
  }, [waiting])

  return (
    <LoadingContext value={waiting ? value : parent}>
      {waiting && (
        <span className="sr-only" role="status" aria-busy="true">
          <Trans>Loading…</Trans>
        </span>
      )}
      {children}
    </LoadingContext>
  )
}

/**
 * The blocks of a wait, hidden from assistive technology. They fade in after a short delay, so a
 * quick answer never flashes them, unless the wait follows another.
 */
export function Blocks({ className, children }: { className?: string; children: ReactNode }) {
  const delayed = useContext(LoadingContext)?.delayed ?? true
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton-blocks"
      className={cn(
        delayed &&
          'animate-in fade-in fill-mode-backwards delay-200 duration-300 motion-reduce:animate-none',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Widths of the lines that picture text, in a fixed cycle so that a screen looks the same twice. */
const LINE_WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-5/6', 'w-2/5']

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
      <div data-slot="skeleton-form" className="flex flex-col gap-6">
        {Array.from({ length: fields }, (_, field) => (
          <div
            key={field}
            data-slot="skeleton-field"
            className="flex w-full max-w-md flex-col gap-2"
          >
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8.5 w-full" />
          </div>
        ))}
        {action && <Skeleton data-slot="skeleton-action" className="h-8.5 w-28" />}
      </div>
    </Blocks>
  )
}

export function TextSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <Blocks>
      <div data-slot="skeleton-text" className="flex flex-col gap-2">
        {Array.from({ length: lines }, (_, line) => (
          <Skeleton key={line} className={cn('h-4', line === lines - 1 ? 'w-2/3' : 'w-full')} />
        ))}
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
 * A page while its data is asked for. A known title stays a real heading, outside the status and
 * the hidden blocks; one that comes with the data is a block.
 */
export function PageSkeleton({
  title,
  description = false,
  children,
}: {
  title?: ReactNode
  description?: boolean
  children?: ReactNode
}) {
  return (
    <Loading>
      {title ? (
        <PageHeader title={title} />
      ) : (
        <Blocks className="mb-6 flex flex-col gap-2">
          <Skeleton data-slot="skeleton-heading" className="h-8 w-64" />
          {description && <Skeleton className="h-4 w-96 max-w-full" />}
        </Blocks>
      )}
      {title && description && (
        <Blocks className="-mt-4 mb-6">
          <Skeleton className="h-4 w-96 max-w-full" />
        </Blocks>
      )}
      {children}
    </Loading>
  )
}

/** The frame of a signed-in page as a still picture, for the wait before the frame can be built. */
export function ShellSkeleton() {
  return (
    <Loading>
      <Blocks className="flex min-h-svh w-full">
        <div
          data-slot="skeleton-sidebar"
          className="bg-sidebar hidden w-64 shrink-0 flex-col gap-4 border-r p-2 md:flex"
        >
          <Skeleton className="h-12 w-full" />
          <div className="flex flex-col gap-2">
            {LINE_WIDTHS.map((width) => (
              <Skeleton key={width} className={cn('h-8', width)} />
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="h-16 shrink-0" />
          <div className="flex flex-col gap-4 p-4 pt-0">
            <Skeleton className="h-8 w-64" />
            <TextSkeleton />
          </div>
        </div>
      </Blocks>
    </Loading>
  )
}
