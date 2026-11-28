import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { type ComponentProps, useEffect, useRef } from 'react'
import { Link } from 'react-router'

/**
 * How long the pointer rests on a link before what its page reads is asked for: a pointer that
 * only passes over a list asks nothing.
 */
export const PREFETCH_DELAY = 80

/** Whether the browser asks pages to save data, as the browsers that know of it say. */
const savingData = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

/**
 * A link that asks ahead for what its page reads, once the pointer rests on it, the keyboard
 * reaches it or a finger touches it, so the page opens with its data there. The queries keep what
 * they bring for as long as they hold it fresh, so asking twice asks the API once. A browser that
 * saves data is asked nothing ahead.
 */
export function PrefetchLink({
  prefetch,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onTouchStart,
  ...props
}: Omit<ComponentProps<typeof Link>, 'prefetch'> & {
  /**
   * Asks for what the page the link leads to reads, through the queries' own options. It stands
   * for the router's own `prefetch`, which asks the loaders of a route, and the portal's pages
   * load nothing through one.
   */
  prefetch: (client: QueryClient) => void
}) {
  const client = useQueryClient()
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const ask = () => {
    window.clearTimeout(timer.current)
    if (!savingData()) prefetch(client)
  }

  return (
    <Link
      {...props}
      onPointerEnter={(event) => {
        onPointerEnter?.(event)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(ask, PREFETCH_DELAY)
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        window.clearTimeout(timer.current)
      }}
      onFocus={(event) => {
        onFocus?.(event)
        ask()
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event)
        ask()
      }}
    />
  )
}
