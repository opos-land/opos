import {
  type CreateSpot,
  type CreateTravelOption,
  type Edition,
  LINED_KINDS,
  MAX_LINE_LENGTH,
  MAX_LINES,
  MAX_MAP_DESCRIPTION_LENGTH,
  MAX_MAP_NAME_LENGTH,
  MAX_OPENING_HOURS_LENGTH,
  MAX_VENUE_NOTE_LENGTH,
  MAX_WALK_MINUTES,
  type Point,
  type SetVenue,
  type Spot,
  type SpotKind,
  type TravelOption,
  type TravelOptionKind,
} from '@opos/contract'

// What the forms of an edition's map hold and send (docs/specs/0021-edition-map.md). The API
// checks every field again.

/** A point keeps six decimal places, about a decimetre on the ground. */
const DECIMALS = 6
const rounded = (degrees: number) => Number(degrees.toFixed(DECIMALS)) || 0

/** The point a press on the map picked (V3): nobody types it. */
export const pickedPoint = ({ lat, lng }: { lat: number; lng: number }): Point => ({
  latitude: rounded(lat),
  longitude: rounded(lng),
})

/**
 * A point as the form shows it: its latitude, then its longitude, with decimal points in every
 * language, as maps write coordinates; decimal commas would run into the comma between them.
 */
export const formatPoint = ({ latitude, longitude }: Point) =>
  `${String(rounded(latitude))}, ${String(rounded(longitude))}`

/** A text a person typed: its ends trimmed, null when nothing is left. */
const part = (text: string) => text.trim() || null

/** Line breaks however a browser wrote them, as the API keeps them. */
const lines = (text: string) => text.replace(/\r\n?/g, '\n')

/** Whether a line of text is too long or holds a line break. */
const badLine = (text: string, max: number) => text.trim().length > max || /[\r\n]/.test(text)

export interface VenueFields {
  name: string
  address: string
  city: string
  note: string
  point: Point | null
}

export type VenueProblem = 'name' | 'address' | 'city' | 'note'

/** The venue as the form starts from it. */
export const venueFields = (
  edition: Pick<
    Edition,
    'venueName' | 'venueAddress' | 'venueCity' | 'venueLatitude' | 'venueLongitude' | 'venueNote'
  >,
): VenueFields => ({
  name: edition.venueName ?? '',
  address: edition.venueAddress ?? '',
  city: edition.venueCity ?? '',
  note: edition.venueNote ?? '',
  point:
    edition.venueLatitude === null || edition.venueLongitude === null
      ? null
      : { latitude: edition.venueLatitude, longitude: edition.venueLongitude },
})

/** The whole venue the fields make (V1), or what is wrong with them. */
export function venueBody(fields: VenueFields): { body: SetVenue } | { problems: VenueProblem[] } {
  const note = lines(fields.note).trim()
  const problems: VenueProblem[] = []
  if (fields.name.trim().length > 200) problems.push('name')
  if (fields.address.trim().length > 300) problems.push('address')
  if (fields.city.trim().length > 100) problems.push('city')
  if (note.length > MAX_VENUE_NOTE_LENGTH) problems.push('note')
  if (problems.length > 0) return { problems }
  return {
    body: {
      venueName: part(fields.name),
      venueAddress: part(fields.address),
      venueCity: part(fields.city),
      venueLatitude: fields.point?.latitude ?? null,
      venueLongitude: fields.point?.longitude ?? null,
      venueNote: note || null,
    },
  }
}

export interface TravelOptionFields {
  kind: TravelOptionKind
  name: string
  /** The lines as typed, parted by commas or spaces. */
  lines: string
  walkMinutes: string
  description: string
  point: Point | null
}

export type TravelOptionProblem = 'name' | 'lines' | 'walkMinutes' | 'description'

/** A travel option as its form starts from it: a new one is a tram with nothing set. */
export const travelOptionFields = (
  option?: Omit<TravelOption, 'id' | 'position'>,
): TravelOptionFields => ({
  kind: option?.kind ?? 'tram',
  name: option?.name ?? '',
  lines: option?.lines.join(', ') ?? '',
  walkMinutes: option?.walkMinutes === null || !option ? '' : String(option.walkMinutes),
  description: option?.description ?? '',
  point: option?.point ?? null,
})

/** Whether a kind names lines (T2). */
export const isLined = (kind: TravelOptionKind) => LINED_KINDS.includes(kind)

/**
 * The travel option the fields make, or what is wrong with them: lines kept on a stop or a
 * station alone (T2) and a point off a route (T3), as the form hides those fields for the others.
 */
export function travelOptionBody(
  fields: TravelOptionFields,
): { body: CreateTravelOption } | { problems: TravelOptionProblem[] } {
  const name = fields.name.trim()
  const named = isLined(fields.kind)
    ? fields.lines.split(/[\s,]+/).filter((line) => line !== '')
    : []
  const walk = fields.walkMinutes.trim()
  const minutes = walk === '' ? null : /^\d+$/.test(walk) ? Number(walk) : Number.NaN
  const problems: TravelOptionProblem[] = []
  if (!name || badLine(fields.name, MAX_MAP_NAME_LENGTH)) problems.push('name')
  if (named.length > MAX_LINES || named.some((line) => line.length > MAX_LINE_LENGTH)) {
    problems.push('lines')
  }
  if (minutes !== null && !(minutes >= 1 && minutes <= MAX_WALK_MINUTES)) {
    problems.push('walkMinutes')
  }
  if (badLine(fields.description, MAX_MAP_DESCRIPTION_LENGTH)) problems.push('description')
  if (problems.length > 0) return { problems }
  return {
    body: {
      kind: fields.kind,
      name,
      lines: named,
      walkMinutes: minutes,
      description: part(fields.description),
      point: fields.kind === 'route' ? null : fields.point,
    },
  }
}

export interface SpotFields {
  kind: SpotKind
  name: string
  description: string
  openingHours: string
  point: Point | null
}

export type SpotProblem = 'name' | 'description' | 'openingHours' | 'point'

/** A spot as its form starts from it: a new one is an entrance with nothing set. */
export const spotFields = (spot?: Omit<Spot, 'id' | 'position'>): SpotFields => ({
  kind: spot?.kind ?? 'entrance',
  name: spot?.name ?? '',
  description: spot?.description ?? '',
  openingHours: spot?.openingHours ?? '',
  point: spot?.point ?? null,
})

/** The spot the fields make, or what is wrong with them: a spot stands on a point (S1). */
export function spotBody(fields: SpotFields): { body: CreateSpot } | { problems: SpotProblem[] } {
  const name = fields.name.trim()
  const problems: SpotProblem[] = []
  if (!name || badLine(fields.name, MAX_MAP_NAME_LENGTH)) problems.push('name')
  if (badLine(fields.description, MAX_MAP_DESCRIPTION_LENGTH)) problems.push('description')
  if (badLine(fields.openingHours, MAX_OPENING_HOURS_LENGTH)) problems.push('openingHours')
  if (!fields.point) problems.push('point')
  if (problems.length > 0 || !fields.point) return { problems }
  return {
    body: {
      kind: fields.kind,
      name,
      description: part(fields.description),
      openingHours: part(fields.openingHours),
      point: fields.point,
    },
  }
}
