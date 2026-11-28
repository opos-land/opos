import { type ListedEdition } from '@opos/contract'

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
