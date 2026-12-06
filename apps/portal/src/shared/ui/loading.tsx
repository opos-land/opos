import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react'
import { Skeleton } from './skeleton'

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

export function FormSkeleton({ fields = 4, action = true }: { fields?: number; action?: boolean }) {
  return (
    <Blocks>
      <div data-slot="skeleton-form" className="flex flex-col gap-6">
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

/**
 * A page while its data is asked for, picturing the folder of `Page`. A known title stays a real
 * heading, outside the status and the hidden blocks; one that comes with the data is a block.
 */
export function PageSkeleton({
  title,
  width = 'text',
  children,
}: {
  title?: ReactNode
  width?: 'text' | 'wide'
  children?: ReactNode
}) {
  return (
    <Loading>
      <section data-slot="page" className="flex flex-col">
        <header className="flex flex-col">
          <div data-slot="folder" className="bg-plate text-plate-foreground">
            <div className="page-column flex flex-wrap items-end gap-x-16 gap-y-10 pt-8.5 pb-8.5 lg:pt-14 lg:pb-14">
              <div className="flex min-w-0 flex-[1_1_27.5rem] flex-col gap-3 lg:gap-4">
                <Blocks>
                  <div
                    data-slot="skeleton-back"
                    className="bg-plate-foreground/15 h-5 w-24 rounded-md"
                  />
                </Blocks>
                {title ? (
                  <h1 className="max-w-[18em] text-[1.75rem] leading-[1.1] font-extrabold tracking-tight text-balance md:text-[2.5rem] lg:text-[3.25rem] lg:leading-[1.05] lg:tracking-[-0.025em]">
                    {title}
                  </h1>
                ) : (
                  <Blocks>
                    <div
                      data-slot="skeleton-heading"
                      className="bg-plate-foreground/15 h-8 w-3/4 rounded-md md:h-11 lg:h-14"
                    />
                  </Blocks>
                )}
              </div>
            </div>
          </div>
        </header>
        <div className="page-column pt-5.5 pb-8 lg:pt-10 lg:pb-18">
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
  return (
    <span
      aria-hidden="true"
      data-slot="skeleton-link"
      className="inline-block h-6 w-16 animate-pulse rounded-md bg-muted motion-reduce:animate-none"
    />
  )
}
