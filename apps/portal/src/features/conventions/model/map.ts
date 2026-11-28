import { type ListedEdition } from '@opos/contract'
import outlines from './outlines.json'

/**
 * The outlines of the countries the home page's map draws, in a box around central Europe. The
 * portal holds them itself, so the map asks no other origin for a tile. They come from Natural
 * Earth's 1:50m countries, which are in the public domain, clipped to the box and rounded to a
 * hundredth of a degree (docs/adr/0107-draw-the-portals-map-from-outlines-it-holds.md).
 */
export const OUTLINES = outlines as {
  /** The box, south-west then north-east, as latitude and longitude. */
  bounds: [[number, number], [number, number]]
  countries: {
    /** ISO 3166-1 alpha-2. */
    code: string
    /** Where the country's name stands. */
    label: [number, number]
    /** Its size on the map, in square degrees: a small one's name is left out. */
    area: number
    /** Closed rings, each a flat run of latitude, longitude pairs. */
    rings: number[][]
  }[]
}

/** A place on the map and the editions that take place there. */
export interface MapPin {
  key: string
  lat: number
  lng: number
  city: string | null
  editions: ListedEdition[]
}

/**
 * The pins of a list of editions, in the list's order: each edition that has a point, those a
 * kilometre or so apart under one pin, which stands where the first of them does.
 */
export function mapPins(editions: ListedEdition[]): MapPin[] {
  const pins = new Map<string, MapPin>()
  for (const edition of editions) {
    const { venueLatitude: lat, venueLongitude: lng } = edition
    if (lat === null || lng === null) continue
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}`
    const pin = pins.get(key)
    if (pin) pin.editions.push(edition)
    else pins.set(key, { key, lat, lng, city: edition.venueCity, editions: [edition] })
  }
  return [...pins.values()]
}

/** Whether a point lies inside a ring, by the crossings of a ray to the east. */
function inRing(lat: number, lng: number, ring: number[]) {
  let inside = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [lat1, lng1, lat2, lng2] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!]
    if (lat1 > lat !== lat2 > lat && lng < ((lng2 - lng1) * (lat - lat1)) / (lat2 - lat1) + lng1) {
      inside = !inside
    }
  }
  return inside
}

/** The code of the country of the map a point lies in, or null at sea and beyond the map. */
export function countryAt(lat: number, lng: number): string | null {
  for (const country of OUTLINES.countries) {
    if (country.rings.some((ring) => inRing(lat, lng, ring))) return country.code
  }
  return null
}
