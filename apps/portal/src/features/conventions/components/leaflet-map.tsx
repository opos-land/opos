import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { countryAt, OUTLINES } from '../model/map'

/** A pin as the map draws it: where it stands, what its label says, what its popup holds. */
export interface MapPinView {
  key: string
  lat: number
  lng: number
  title: string
  note: string
  popup: ReactNode
}

/** The words of the map's own controls, which the page gives in its language. */
export interface MapWords {
  zoomIn: string
  zoomOut: string
  sea: string
  /** The name of a country by its two-letter code. */
  country: (code: string) => string
}

/** What the map shows with no pin to frame: Poland and what lies around it. */
const HOME: L.LatLngBoundsLiteral = [
  [48.9, 13.9],
  [55.0, 24.3],
]
/** The Baltic, where its name stands. */
const SEA: L.LatLngTuple = [55.45, 17.3]
/** A country smaller than this, in square degrees, goes without its name. */
const NAMED_FROM = 4

const PIN =
  '<svg aria-hidden="true" viewBox="-13 -42 26 43" width="26" height="43"><path d="M0 0C-1.5-6-12.5-17-12.5-28.5A12.5 12.5 0 1 1 12.5-28.5C12.5-17 1.5-6 0 0Z"/><circle cx="0" cy="-28.5" r="4.8"/></svg>'

const text = (className: string, content: string) => {
  const element = document.createElement('span')
  element.className = className
  element.textContent = content
  return element
}

const ring = (flat: number[]) => {
  const points: L.LatLngTuple[] = []
  for (let i = 0; i < flat.length; i += 2) points.push([flat[i]!, flat[i + 1]!])
  return points
}

/**
 * The map itself, which Leaflet draws from the outlines the portal holds: countries as shapes
 * colored by the theme, those a pin stands in set apart, their names and the sea's, and the pins
 * with their labels. A pin opens a popup; the chosen one is brought into view. It asks no other
 * origin for anything.
 */
export default function LeafletMap({
  pins,
  chosen,
  onChoose,
  words,
}: {
  pins: MapPinView[]
  chosen: string | null
  onChoose: (key: string | null) => void
  words: MapWords
}) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map | null>(null)
  const markers = useRef(new Map<string, L.Marker>())
  const choose = useRef(onChoose)
  useEffect(() => {
    choose.current = onChoose
  })
  // One holder for each pin's popup, which React fills through a portal.
  const holders = useMemo(
    () => new Map(pins.map((pin) => [pin.key, document.createElement('div')])),
    [pins],
  )

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const created = L.map(container.current!, {
      zoomControl: false,
      minZoom: 4,
      maxZoom: 8,
      zoomSnap: 0.25,
      maxBounds: OUTLINES.bounds,
      maxBoundsViscosity: 1,
      // The page scrolls past the map: the wheel zooms it only from its own buttons.
      scrollWheelZoom: false,
      zoomAnimation: !still,
      fadeAnimation: !still,
      markerZoomAnimation: !still,
    })
    created.fitBounds(HOME)
    created.attributionControl.setPrefix(
      '<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>',
    )
    created.attributionControl.addAttribution(
      '<a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">Natural Earth</a>',
    )
    const resized = new ResizeObserver(() => created.invalidateSize())
    resized.observe(container.current!)
    setMap(created)
    return () => {
      resized.disconnect()
      created.remove()
      setMap(null)
    }
  }, [])

  // The controls and the names, in the page's language.
  useEffect(() => {
    if (!map) return
    const zoom = L.control
      .zoom({ position: 'topleft', zoomInTitle: words.zoomIn, zoomOutTitle: words.zoomOut })
      .addTo(map)
    const names = L.layerGroup().addTo(map)
    const name = (at: L.LatLngTuple, className: string, content: string) =>
      L.marker(at, {
        icon: L.divIcon({
          className: 'map-name',
          html: text(className, content),
          iconSize: [0, 0],
        }),
        interactive: false,
        keyboard: false,
      }).addTo(names)
    for (const country of OUTLINES.countries) {
      if (country.area >= NAMED_FROM)
        name(country.label, 'map-country', words.country(country.code))
    }
    name(SEA, 'map-sea', words.sea)
    return () => {
      zoom.remove()
      names.remove()
    }
  }, [map, words])

  // The countries, those with a pin set apart, and the pins.
  useEffect(() => {
    if (!map) return
    const lit = new Set(pins.map((pin) => countryAt(pin.lat, pin.lng)))
    const layer = L.layerGroup().addTo(map)
    for (const country of OUTLINES.countries) {
      for (const flat of country.rings) {
        L.polygon(ring(flat), {
          className: lit.has(country.code) ? 'map-land map-land-lit' : 'map-land',
          interactive: false,
        }).addTo(layer)
      }
    }
    const placed = new Map<string, L.Marker>()
    for (const pin of pins) {
      const label = document.createElement('span')
      label.className = 'map-pin-label'
      label.append(text('map-pin-title', pin.title), text('map-pin-note', pin.note))
      const icon = document.createElement('span')
      icon.className = 'map-pin-icon'
      icon.innerHTML = PIN
      icon.append(label)
      const marker = L.marker([pin.lat, pin.lng], {
        icon: L.divIcon({ className: 'map-pin', html: icon, iconSize: [0, 0] }),
        title: `${pin.title}, ${pin.note}`,
        alt: `${pin.title}, ${pin.note}`,
        riseOnHover: true,
      })
        .bindPopup(holders.get(pin.key)!, { offset: [0, -38], maxWidth: 260, minWidth: 180 })
        .on('popupopen', () => choose.current(pin.key))
        .on('popupclose', () => choose.current(null))
        .addTo(layer)
      placed.set(pin.key, marker)
    }
    markers.current = placed
    // The view holds the pins and, around them, the country most conventions take place in.
    const view = L.latLngBounds(HOME)
    for (const pin of pins) view.extend([pin.lat, pin.lng])
    map.fitBounds(view, { padding: [24, 24], animate: false })
    return () => {
      markers.current = new Map()
      layer.remove()
    }
  }, [map, pins, holders])

  // The chosen pin is marked, brought into view and opened.
  useEffect(() => {
    for (const [key, marker] of markers.current) {
      marker.getElement()?.classList.toggle('map-pin-chosen', key === chosen)
    }
    const marker = chosen === null ? undefined : markers.current.get(chosen)
    if (!map || !marker) return
    if (!marker.isPopupOpen()) marker.openPopup()
    if (!map.getBounds().pad(-0.15).contains(marker.getLatLng())) map.panTo(marker.getLatLng())
  }, [map, chosen, pins])

  return (
    <>
      <div
        ref={container}
        className="opos-map aspect-[4/3] w-full lg:aspect-auto lg:h-full lg:min-h-[30rem]"
      />
      {pins.map((pin) => createPortal(pin.popup, holders.get(pin.key)!, pin.key))}
    </>
  )
}
