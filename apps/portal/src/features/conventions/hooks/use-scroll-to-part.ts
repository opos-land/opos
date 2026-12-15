import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * Scrolls to the part of the page the address names after its `#`, once the page has drawn it: a
 * part that waits for its data, such as an edition's questions, stands there only after it came.
 * Each address scrolls once, so the visitor's own scrolling is left alone afterwards. A page whose
 * `#` holds something else, as a verification link's token, names the part itself, or none.
 */
export function useScrollToPart(named?: string | null) {
  const { hash } = useLocation()
  const wanted = named !== undefined ? named : hash ? decodeURIComponent(hash.slice(1)) : null
  const reached = useRef<string | null>(null)

  // Every render may be the one that draws the part, so this runs after each.
  useEffect(() => {
    if (!wanted || reached.current === wanted) return
    const part = document.getElementById(wanted)
    if (!part) return
    reached.current = wanted
    part.scrollIntoView()
  })
}
