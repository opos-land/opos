import { useSyncExternalStore } from 'react'

/** The width from which a screen is wide: the `lg` of the stylesheet. */
const WIDE = '(min-width: 64rem)'

const watch = (changed: () => void) => {
  const query = window.matchMedia?.(WIDE)
  query?.addEventListener('change', changed)
  return () => query?.removeEventListener('change', changed)
}

/**
 * Whether the screen is wide. For what a narrow screen leaves out of the page altogether, where
 * hiding it in the stylesheet would still leave it to be read twice.
 */
export function useWideScreen() {
  return useSyncExternalStore(
    watch,
    () => window.matchMedia?.(WIDE).matches ?? false,
    () => false,
  )
}
