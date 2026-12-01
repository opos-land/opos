import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * Scrolls to the part of the page the address names after its `#`, once the page has drawn it: a
 * part that waits for its data, such as an edition's questions, stands there only after it came.
 * Each address scrolls once, so the visitor's own scrolling is left alone afterwards.
 */
export function useScrollToPart() {
  const { hash } = useLocation()
  const reached = useRef<string | null>(null)

  // Every render may be the one that draws the part, so this runs after each.
  useEffect(() => {
    if (!hash || reached.current === hash) return
    const part = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (!part) return
    reached.current = hash
    part.scrollIntoView()
  })
}
