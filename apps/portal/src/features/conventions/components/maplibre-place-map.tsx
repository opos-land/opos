import 'maplibre-gl/dist/maplibre-gl.css'
import { cn } from 'cn'
import { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { bareStyle, MAP_STYLE_URL, type StyleSpecification, themeStyle } from '../model/map-style'
import { startingPoints } from '../model/place-view'
import { readPalette } from './map-palette'
import { type PlaceMapWords, type PlaceMarkView } from './place-map'

// The worker is bundled with the portal and served from its own origin, which its
// Content-Security-Policy allows with no more said.
setWorkerUrl(workerUrl)

/** How close the map of one place starts: its streets and the buildings around it. */
const CLOSE_ZOOM = 16

const PIN =
  '<svg aria-hidden="true" viewBox="-13 -42 26 43" width="26" height="43"><path d="M0 0C-1.5-6-12.5-17-12.5-28.5A12.5 12.5 0 1 1 12.5-28.5C12.5-17 1.5-6 0 0Z"/><circle cx="0" cy="-28.5" r="4.8"/></svg>'

/**
 * The venue and the way to it, which MapLibre draws from OpenFreeMap's tiles in the colors of the
 * theme and with names in the page's language (docs/specs/0021-edition-map.md, D2-D3): the
 * venue's pin, the outlined marks of the travel options and the filled ones of the spots, each a
 * button that chooses it. The chosen one is the color of a choice and brought into view. The map
 * starts close up around the venue and what stands a short walk from it, follows the theme as it
 * changes, and with no tiles to be had
 * draws its marks on an empty ground
 * (docs/adr/0129-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md).
 */
export default function MaplibrePlaceMap({
  marks,
  chosen,
  onChoose,
  words,
  locale,
}: {
  marks: PlaceMarkView[]
  chosen: string | null
  onChoose: (key: string | null) => void
  words: PlaceMapWords
  locale: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<Map | null>(null)
  const [failed, setFailed] = useState(false)
  const markers = useRef(new globalThis.Map<string, Marker>())
  const choose = useRef(onChoose)
  useEffect(() => {
    choose.current = onChoose
  })
  // One button for each mark, whose icon React draws through a portal.
  const buttons = useMemo(
    () =>
      new globalThis.Map(
        marks.map((mark) => {
          const button = document.createElement('button')
          button.type = 'button'
          return [mark.key, button]
        }),
      ),
    [marks],
  )
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  // The map, once, with the style of the theme and the page's language.
  useEffect(() => {
    const element = container.current!
    let created: Map | undefined
    let base: StyleSpecification | undefined
    let gone = false
    const styled = () => {
      const palette = readPalette(element)
      return base ? themeStyle(base, palette, locale) : bareStyle(palette)
    }
    const theme = new MutationObserver(() => created?.setStyle(styled()))
    void fetch(MAP_STYLE_URL)
      .then((answer) => (answer.ok ? (answer.json() as Promise<StyleSpecification>) : undefined))
      .catch(() => undefined)
      .then((style) => {
        if (gone) return
        base = style
        try {
          created = new Map({
            container: element,
            style: styled(),
            minZoom: 3,
            maxZoom: 18,
            // The page scrolls past the map: the wheel zooms it only from its own buttons.
            scrollZoom: false,
            dragRotate: false,
            pitchWithRotate: false,
            touchPitch: false,
            fadeDuration: still ? 0 : 300,
            attributionControl: { compact: true },
            locale: {
              'Map.Title': words.map,
              'NavigationControl.ZoomIn': words.zoomIn,
              'NavigationControl.ZoomOut': words.zoomOut,
              'AttributionControl.ToggleAttribution': words.credits,
            },
          })
        } catch {
          // A browser with no WebGL draws no map.
          setFailed(true)
          return
        }
        created.touchZoomRotate.disableRotation()
        created.addControl(new NavigationControl({ showCompass: false }), 'top-left')
        theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
        setMap(created)
      })
    return () => {
      gone = true
      theme.disconnect()
      created?.remove()
      setMap(null)
    }
  }, [locale, words, still])

  // The marks, each a button on its point; the view starts on those near the venue, close up.
  useEffect(() => {
    if (!map || marks.length === 0) return
    const placed = new globalThis.Map<string, Marker>()
    for (const mark of marks) {
      const button = buttons.get(mark.key)!
      button.className = mark.shape === 'venue' ? 'map-pin' : `map-mark map-mark-${mark.shape}`
      button.title = mark.label
      button.setAttribute('aria-label', mark.label)
      if (mark.shape === 'venue') button.innerHTML = PIN
      button.onclick = () => choose.current(mark.key)
      placed.set(
        mark.key,
        new Marker({ element: button, anchor: mark.shape === 'venue' ? 'bottom' : 'center' })
          .setLngLat([mark.point.longitude, mark.point.latitude])
          .addTo(map),
      )
    }
    markers.current = placed
    const points = startingPoints(marks)
    const [first] = points
    if (points.length === 1 && first) {
      map.jumpTo({ center: [first.longitude, first.latitude], zoom: CLOSE_ZOOM })
    } else {
      const view = new LngLatBounds()
      for (const point of points) view.extend([point.longitude, point.latitude])
      map.fitBounds(view, { padding: 48, maxZoom: CLOSE_ZOOM, animate: false })
    }
    return () => {
      for (const marker of placed.values()) marker.remove()
      markers.current = new globalThis.Map<string, Marker>()
    }
  }, [map, marks, buttons])

  // The chosen mark is marked and brought into view, with the venue beside it where there is one.
  useEffect(() => {
    for (const [key, marker] of markers.current) {
      const element = marker.getElement()
      element.classList.toggle('map-chosen', key === chosen)
      element.setAttribute('aria-pressed', String(key === chosen))
    }
    const marker = chosen === null ? undefined : markers.current.get(chosen)
    if (!map || !marker) return
    const at = map.project(marker.getLngLat())
    const { clientWidth: width, clientHeight: height } = map.getContainer()
    const inside =
      at.x > width * 0.15 && at.x < width * 0.85 && at.y > height * 0.15 && at.y < height * 0.85
    if (inside) return
    const venue = marks.find((mark) => mark.shape === 'venue')
    if (!venue || venue.key === chosen) {
      map.easeTo({ center: marker.getLngLat(), duration: still ? 0 : 400 })
      return
    }
    const view = new LngLatBounds(marker.getLngLat(), marker.getLngLat())
    view.extend([venue.point.longitude, venue.point.latitude])
    map.fitBounds(view, { padding: 64, maxZoom: map.getZoom(), duration: still ? 0 : 400 })
  }, [map, chosen, marks, still])

  const size = 'aspect-4/3 w-full sm:aspect-16/9 lg:aspect-21/9'

  if (failed) {
    return (
      <p className="opos-map text-muted-foreground grid place-items-center p-6 text-center">
        {words.unsupported}
      </p>
    )
  }

  return (
    <>
      <div ref={container} className={cn('opos-map', size)} />
      {marks.map((mark) =>
        mark.shape === 'venue' ? null : createPortal(mark.icon, buttons.get(mark.key)!, mark.key),
      )}
    </>
  )
}
