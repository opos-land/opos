import { type Edition, editionSlug } from '@opos/contract'
import { z } from 'zod'

/** The point of a venue on a map, in degrees. */
export interface VenuePoint {
  latitude: number
  longitude: number
}

/** A coordinate keeps seven decimal places, about a centimetre on the ground. */
const DECIMALS = 7
const rounded = (degrees: number) => Number(degrees.toFixed(DECIMALS)) || 0

const POINTED = String.raw`[+-]?\d{1,3}(?:\.\d+)?`
const COMMAED = String.raw`[+-]?\d{1,3},\d+`

/**
 * A pair as a map copies it, the latitude and then the longitude. Written with decimal points, the
 * two are parted by a comma, by spaces or by both. Written with decimal commas, they are parted
 * by spaces, with or without a comma before them: a comma alone would not tell where the first
 * number ends.
 */
const PAIRS = [
  new RegExp(String.raw`^(${POINTED})(?:\s*,\s*|\s+)(${POINTED})$`),
  new RegExp(String.raw`^(${COMMAED}),?\s+(${COMMAED})$`),
]

/**
 * What the field of the venue's point says: the point, null for an empty field, which names none,
 * or undefined for a text that is no point, unreadable or off the map: a latitude outside -90 to
 * 90, a longitude outside -180 to 180.
 */
export function parseVenuePoint(text: string): VenuePoint | null | undefined {
  const written = text.trim()
  if (!written) return null
  for (const pair of PAIRS) {
    const match = pair.exec(written)
    if (!match) continue
    const latitude = Number(match[1]!.replace(',', '.'))
    const longitude = Number(match[2]!.replace(',', '.'))
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined
    return { latitude: rounded(latitude), longitude: rounded(longitude) }
  }
  return undefined
}

/** A number of degrees in full, with no exponent and no trailing zeros. */
const degreesText = (degrees: number) =>
  rounded(degrees)
    .toFixed(DECIMALS)
    .replace(/\.?0+$/, '')

/** The field of the venue's point for a stored edition, as parseVenuePoint reads it back. */
export function formatVenuePoint({
  venueLatitude,
  venueLongitude,
}: Pick<Edition, 'venueLatitude' | 'venueLongitude'>): string {
  if (venueLatitude === null || venueLongitude === null) return ''
  return `${degreesText(venueLatitude)}, ${degreesText(venueLongitude)}`
}

/**
 * The edition form: dates as the wall-clock times of the tenant's zone, which the page turns into
 * instants. Two times of one zone compare as text in the order of their instants.
 */
export const editionFormSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    slug: editionSlug,
    startsAt: z.string().min(1),
    endsAt: z.string().min(1),
    // The venue, each part empty until it is set.
    venueName: z.string().trim().max(200),
    venueAddress: z.string().trim().max(300),
    venueCity: z.string().trim().max(100),
    // The venue's point on a map as a map copies it, empty until it is set.
    venuePoint: z.string().refine((text) => parseVenuePoint(text) !== undefined),
  })
  .refine((v) => v.endsAt > v.startsAt, { path: ['endsAt'] })

/**
 * What the end field reports, by the type of its error: the dates in the wrong order (the refine
 * above), or a date that is missing or names no instant of the zone.
 */
export const endsAtProblem = (type: string | undefined): 'order' | 'missing' | null =>
  type === undefined ? null : type === 'custom' ? 'order' : 'missing'

export type EditionFormValues = z.infer<typeof editionFormSchema>

export interface EditionBody {
  name: string
  slug: string
  startsAt: string
  endsAt: string
  venueName: string | null
  venueAddress: string | null
  venueCity: string | null
  venueLatitude: number | null
  venueLongitude: number | null
}

/** A part of the venue as the API takes it: its text, or null for a part left empty. */
const venuePart = (value: string) => value.trim() || null

/** The request body, or null when a date names no instant of the zone. */
export function editionBody(
  values: EditionFormValues,
  fromInput: (value: string) => string | null,
): EditionBody | null {
  const startsAt = fromInput(values.startsAt)
  const endsAt = fromInput(values.endsAt)
  if (!startsAt || !endsAt) return null
  // The schema has refused a text that is no point: here the field names one, or is empty.
  const point = parseVenuePoint(values.venuePoint) ?? null
  return {
    name: values.name.trim(),
    slug: values.slug,
    startsAt,
    endsAt,
    venueName: venuePart(values.venueName),
    venueAddress: venuePart(values.venueAddress),
    venueCity: venuePart(values.venueCity),
    venueLatitude: point?.latitude ?? null,
    venueLongitude: point?.longitude ?? null,
  }
}
