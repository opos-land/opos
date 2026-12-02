import 'maplibre-gl/dist/maplibre-gl.css'
import { type Point } from '@opos/contract'
import { CrosshairIcon } from 'lucide-react'
import {
  type LngLatBoundsLike,
  Map,
  type MapMouseEvent,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { pickedPoint } from '../model/map-forms'
import {
  bareStyle,
  MAP_STYLE_URL,
  type MapPalette,
  type StyleSpecification,
  themeStyle,
} from '../model/map-style'
import { type MapMarkView, type MapWords } from './point-map'

// The worker is bundled with the panel and served from its own origin, which its
// Content-Security-Policy allows with no more said.
setWorkerUrl(workerUrl)

/** What the map shows with no point to start at: Poland and what lies around it. */
const HOME: [[number, number], [number, number]] = [
  [13.9, 48.9],
  [24.3, 55.0],
]
/** How close the map starts at a point: the streets and the buildings around it. */
const CLOSE_ZOOM = 16
/** How far the map lets itself be moved: central Europe. */
const LIMITS: LngLatBoundsLike = [
  [-5, 40],
  [42, 62],
]

const PIN =
  '<svg aria-hidden="true" viewBox="-13 -42 26 43" width="26" height="43"><path d="M0 0C-1.5-6-12.5-17-12.5-28.5A12.5 12.5 0 1 1 12.5-28.5C12.5-17 1.5-6 0 0Z"/><circle cx="0" cy="-28.5" r="4.8"/></svg>'

const PALETTE: Record<keyof MapPalette, string> = {
  land: '--map-land',
  water: '--map-water',
  park: '--map-park',
  built: '--map-built',
  road: '--map-road',
  roadCasing: '--map-road-casing',
  rail: '--map-rail',
  boundary: '--map-boundary',
  label: '--map-label',
  place: '--map-place',
  waterLabel: '--map-water-label',
  halo: '--map-halo',
}

/**
 * The colors of the map, read from its tokens in the stylesheet and written as MapLibre reads a
 * color: a token may mix colors in a space MapLibre does not know, which the browser resolves.
 */
function readPalette(element: HTMLElement): MapPalette {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const paint = canvas.getContext('2d', { willReadFrequently: true })
  const probe = document.createElement('span')
  element.append(probe)
  const read = (token: string) => {
    probe.style.color = `var(${token})`
    const resolved = getComputedStyle(probe).color
    if (!paint) return resolved
    paint.clearRect(0, 0, 1, 1)
    paint.fillStyle = resolved
    paint.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data
    return `rgba(${r}, ${g}, ${b}, ${Math.round(((a ?? 255) / 255) * 100) / 100})`
  }
  const palette = Object.fromEntries(
    Object.entries(PALETTE).map(([key, token]) => [key, read(token)]),
  ) as unknown as MapPalette
  probe.remove()
  return palette
}

/**
 * The map of an edition, which MapLibre draws from OpenFreeMap's tiles in the colors of the theme:
 * the venue's pin, the outlined marks of the travel options and the filled ones of the spots. A
 * press on the map picks a point where it was pressed, and Enter, while the map has the keyboard,
 * picks its centre (docs/specs/0021-edition-map.md, V3). It starts close up at `start`, else over
 * the country, follows the theme as it changes, and with no tiles to be had draws its marks on an
 * empty ground (docs/adr/0129-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md).
 */
export default function MaplibrePointMap({
  marks,
  start,
  onPick,
  onCancel,
  words,
  locale,
}: {
  marks: MapMarkView[]
  start: Point | null
  /** Given while the map picks a point, and only then. */
  onPick: ((point: Point) => void) | undefined
  onCancel: () => void
  words: MapWords
  locale: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<Map | null>(null)
  const [failed, setFailed] = useState(false)
  const pick = useRef(onPick)
  const cancel = useRef(onCancel)
  useEffect(() => {
    pick.current = onPick
    cancel.current = onCancel
  })
  const picking = onPick !== undefined
  // One holder for each mark's icon, which React fills through a portal.
  const holders = useMemo(
    () => new globalThis.Map(marks.map((mark) => [mark.key, document.createElement('div')])),
    [marks],
  )

  // The map, once, with the style of the theme and the panel's language.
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
            ...(start
              ? { center: [start.longitude, start.latitude] as [number, number], zoom: CLOSE_ZOOM }
              : { bounds: HOME, fitBoundsOptions: { padding: 24 } }),
            maxBounds: LIMITS,
            minZoom: 3,
            maxZoom: 19,
            // The page scrolls past the map: the wheel zooms it only from its own buttons.
            scrollZoom: false,
            dragRotate: false,
            pitchWithRotate: false,
            touchPitch: false,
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
    // The words, the language and the start take a new map: they are set when it is made.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, words])

  // While the map picks, it has the keyboard: a press picks the point it was made at, Enter the
  // centre the map shows, and Escape stops picking.
  useEffect(() => {
    if (!map || !picking) return
    const pressed = (event: MapMouseEvent) => pick.current?.(pickedPoint(event.lngLat))
    const canvas = map.getCanvas()
    canvas.focus()
    const typed = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        cancel.current()
        return
      }
      if (event.key !== 'Enter') return
      event.preventDefault()
      pick.current?.(pickedPoint(map.getCenter()))
    }
    map.on('click', pressed)
    canvas.addEventListener('keydown', typed)
    return () => {
      map.off('click', pressed)
      canvas.removeEventListener('keydown', typed)
    }
  }, [map, picking])

  // The marks, each where its point is.
  useEffect(() => {
    if (!map) return
    const placed: Marker[] = []
    for (const mark of marks) {
      const element = holders.get(mark.key)!
      element.className = [
        mark.shape === 'venue' ? 'map-pin' : `map-mark map-mark-${mark.shape}`,
        mark.state === 'edited' ? 'map-edited' : mark.state === 'dimmed' ? 'map-dimmed' : '',
      ].join(' ')
      element.title = mark.label
      if (mark.shape === 'venue') element.innerHTML = PIN
      placed.push(
        new Marker({ element, anchor: mark.shape === 'venue' ? 'bottom' : 'center' })
          .setLngLat([mark.point.longitude, mark.point.latitude])
          .addTo(map),
      )
    }
    return () => {
      for (const marker of placed) marker.remove()
    }
  }, [map, marks, holders])

  if (failed) {
    return (
      <p className="opos-map text-muted-foreground grid aspect-[4/3] w-full place-items-center rounded-lg border p-6 text-center">
        {words.unsupported}
      </p>
    )
  }

  return (
    <div className="opos-map-frame relative" data-picking={picking || undefined}>
      <div
        ref={container}
        className="opos-map aspect-[4/3] w-full overflow-hidden rounded-lg border"
      />
      {picking && <CrosshairIcon aria-hidden="true" className="opos-map-crosshair" />}
      {marks.map((mark) =>
        mark.shape === 'venue' ? null : createPortal(mark.icon, holders.get(mark.key)!, mark.key),
      )}
    </div>
  )
}
