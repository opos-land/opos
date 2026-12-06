import { Trans } from '@lingui/react/macro'
import { cn } from 'cn'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react'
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
 * The blocks of a wait, hidden from assistive technology and inert, so that a box that scrolls
 * inside them takes no focus. They fade in after a short delay, so a quick answer never flashes
 * them, unless the wait follows another; blocks outside any `Loading` decide that alone, when they
 * mount. `inline` makes them a `span`, for a place inside a line of text.
 */
export function Blocks({
  className,
  inline = false,
  children,
}: {
  className?: string
  inline?: boolean
  children: ReactNode
}) {
  const wait = useContext(LoadingContext)
  // Decided when the blocks mount, as a wait decides when it starts.
  const [alone] = useState(() => !followsAnother())
  const delayed = wait?.delayed ?? alone
  const Element = inline ? 'span' : 'div'
  return (
    <Element
      aria-hidden="true"
      inert
      data-slot="skeleton-blocks"
      className={cn(
        // Reduced motion keeps the delay, so a quick answer still never flashes, and drops the fade.
        delayed &&
          'animate-in fade-in fill-mode-backwards delay-200 duration-300 motion-reduce:duration-0',
        className,
      )}
    >
      {children}
    </Element>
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
