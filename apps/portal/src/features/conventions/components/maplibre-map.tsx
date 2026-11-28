import 'maplibre-gl/dist/maplibre-gl.css'
import {
  LngLatBounds,
  type LngLatBoundsLike,
  Map,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from 'cn'
import {
  bareStyle,
  MAP_STYLE_URL,
  type MapPalette,
  type StyleSpecification,
  themeStyle,
} from '../model/map-style'

// The worker is bundled with the portal and served from its own origin, which its
// Content-Security-Policy allows with no more said.
setWorkerUrl(workerUrl)

/** A pin as the map draws it: where it stands, what its label says, what its popup holds. */
export interface MapPinView {
  key: string
  lat: number
  lng: number
  title: string
  /** What stands under the title, such as the convention's edition; null for nothing. */
  name: string | null
  note: string
  popup: ReactNode
}

/** The words of the map's own controls, which the page gives in its language. */
export interface MapWords {
  /** The map's own name, which a screen reader says of it. */
  map: string
  zoomIn: string
  zoomOut: string
  close: string
  credits: string
  /** What stands in place of a map a browser cannot draw. */
  unsupported: string
}

/** What the map shows with no pin to frame: Poland and what lies around it. */
const HOME: [[number, number], [number, number]] = [
  [13.9, 48.9],
  [24.3, 55.0],
]
/** How close a map of one place starts: its streets and the buildings around it. */
const CLOSE_ZOOM = 15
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

const text = (className: string, content: string) => {
  const element = document.createElement('span')
  element.className = className
  element.textContent = content
  return element
}

/**
 * The map itself, which MapLibre draws from OpenFreeMap's tiles in the colors of the theme and
 * with names in the page's language: the pins with their labels, a pin opening a popup, the chosen
 * one marked and brought into view. A map of one place starts close up around its pins, rather
 * than over the country. It follows the theme as it changes, and with no tiles to be
 * had draws its pins on an empty ground
 * (docs/adr/0110-draw-the-portals-map-with-maplibre-on-openfreemaps-tiles.md).
 */
export default function MaplibreMap({
  pins,
  chosen,
  onChoose,
  words,
  locale,
  close = false,
}: {
  pins: MapPinView[]
  chosen: string | null
  onChoose: (key: string | null) => void
  words: MapWords
  locale: string
  /** Whether the map shows one place close up. */
  close?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<Map | null>(null)
  const [failed, setFailed] = useState(false)
  const markers = useRef(new globalThis.Map<string, Marker>())
  const choose = useRef(onChoose)
  useEffect(() => {
    choose.current = onChoose
  })
  // One holder for each pin's popup, which React fills through a portal.
  const holders = useMemo(
    () => new globalThis.Map(pins.map((pin) => [pin.key, document.createElement('div')])),
    [pins],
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
            ...(close && pins[0]
              ? { center: [pins[0].lng, pins[0].lat] as [number, number], zoom: CLOSE_ZOOM }
              : { bounds: HOME, fitBoundsOptions: { padding: 24 } }),
            maxBounds: LIMITS,
            minZoom: 3,
            maxZoom: 16,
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
              'Popup.Close': words.close,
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
    // The words and the language take a new map: they are set when it is made; the pins are
    // framed by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, words, still, close])

  // The pins, each with its label and its popup.
  useEffect(() => {
    if (!map) return
    const placed = new globalThis.Map<string, Marker>()
    for (const pin of pins) {
      const label = document.createElement('span')
      label.className = 'map-pin-label'
      label.append(text('map-pin-title', pin.title))
      if (pin.name) label.append(text('map-pin-name', pin.name))
      label.append(text('map-pin-note', pin.note))
      const element = document.createElement('button')
      element.type = 'button'
      element.className = 'map-pin'
      element.setAttribute(
        'aria-label',
        [pin.title, pin.name, pin.note].filter((part) => part !== null).join(', '),
      )
      element.innerHTML = PIN
      element.append(label)
      const popup = new Popup({ offset: [0, -40], maxWidth: '16.25rem', focusAfterOpen: false })
      popup.setDOMContent(holders.get(pin.key)!)
      popup.on('open', () => choose.current(pin.key))
      popup.on('close', () => choose.current(null))
      placed.set(
        pin.key,
        new Marker({ element, anchor: 'bottom' })
          .setLngLat([pin.lng, pin.lat])
          .setPopup(popup)
          .addTo(map),
      )
    }
    markers.current = placed
    // The view holds the pins and, around them, the country most conventions take place in; a
    // map of one place, the streets around it.
    if (close && pins[0]) {
      map.jumpTo({ center: [pins[0].lng, pins[0].lat], zoom: CLOSE_ZOOM })
    } else {
      const view = new LngLatBounds(HOME[0], HOME[1])
      for (const pin of pins) view.extend([pin.lng, pin.lat])
      map.fitBounds(view, { padding: 32, animate: false })
    }
    return () => {
      for (const marker of placed.values()) marker.remove()
      markers.current = new globalThis.Map<string, Marker>()
    }
  }, [map, pins, holders, close])

  // The chosen pin is marked, brought into view and opened.
  useEffect(() => {
    for (const [key, marker] of markers.current) {
      marker.getElement().classList.toggle('map-pin-chosen', key === chosen)
    }
    const marker = chosen === null ? undefined : markers.current.get(chosen)
    if (!map || !marker) return
    if (!marker.getPopup()?.isOpen()) marker.togglePopup()
    const at = map.project(marker.getLngLat())
    const { clientWidth: width, clientHeight: height } = map.getContainer()
    const inside =
      at.x > width * 0.15 && at.x < width * 0.85 && at.y > height * 0.15 && at.y < height * 0.85
    if (!inside) map.easeTo({ center: marker.getLngLat(), duration: still ? 0 : 400 })
  }, [map, chosen, pins, still])

  const size = close
    ? 'aspect-[4/3] w-full sm:aspect-[16/10]'
    : 'aspect-[4/3] w-full lg:aspect-auto lg:h-full lg:min-h-[30rem]'

  if (failed) {
    return (
      <p
        className={cn(
          'opos-map text-muted-foreground grid place-items-center p-6 text-center',
          size,
        )}
      >
        {words.unsupported}
      </p>
    )
  }

  return (
    <>
      <div ref={container} className={cn('opos-map', size)} />
      {pins.map((pin) => createPortal(pin.popup, holders.get(pin.key)!, pin.key))}
    </>
  )
}
