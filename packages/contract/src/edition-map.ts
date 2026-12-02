import { z } from 'zod'
import { tenantRoute } from './common'
import { editionSchema } from './editions'
import { plainLine, plainText } from './text'

// An edition's map (docs/specs/0021-edition-map.md): its venue, the travel options that reach it
// and the spots at or by it, behind the permission of the edition's page.

/** How a travel option reaches the venue (T1); the first four name lines (T2). */
export const TRAVEL_OPTION_KINDS = [
  'metro',
  'tram',
  'bus',
  'train',
  'car-park',
  'bike-racks',
  'route',
] as const

export type TravelOptionKind = (typeof TRAVEL_OPTION_KINDS)[number]

/** The kinds of a stop or a station, which name their lines (T2). */
export const LINED_KINDS: readonly TravelOptionKind[] = ['metro', 'tram', 'bus', 'train']

/** What a spot is (S1). */
export const SPOT_KINDS = [
  'entrance',
  'ticket-desk',
  'information',
  'building',
  'sleeping-room',
  'food',
  'first-aid',
  'other',
] as const

export type SpotKind = (typeof SPOT_KINDS)[number]

/** What one edition may hold (T5, S4). */
export const MAX_TRAVEL_OPTIONS = 30
export const MAX_SPOTS = 30

/** The bounds of the fields (V1, T1, T2, S1, S2). */
export const MAX_VENUE_NOTE_LENGTH = 300
export const MAX_MAP_NAME_LENGTH = 100
export const MAX_MAP_DESCRIPTION_LENGTH = 200
export const MAX_LINES = 12
export const MAX_LINE_LENGTH = 10
export const MAX_WALK_MINUTES = 120
export const MAX_OPENING_HOURS_LENGTH = 100

/**
 * A point on the map, in degrees. The database holds the same ranges as its checks of each
 * table's point.
 */
export const pointSchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})

export type Point = z.infer<typeof pointSchema>

/** A part of the venue: text when given, null when it has none, never an empty text. */
const venuePart = (max: number) => z.string().trim().min(1).max(max).nullable()

/** A coordinate of the venue's point, in degrees, or null when it has none. */
const coordinate = (limit: number) => z.number().min(-limit).max(limit).nullable()

/**
 * The point is whole: both coordinates or neither. The issue names the coordinate that is null
 * beside the other. The database holds the same rule as the check editions_venue_point_whole.
 */
const wholeVenuePoint = (
  venue: { venueLatitude: number | null; venueLongitude: number | null },
  ctx: z.core.$RefinementCtx,
) => {
  if ((venue.venueLatitude === null) === (venue.venueLongitude === null)) return
  ctx.addIssue({
    code: 'custom',
    path: [venue.venueLatitude === null ? 'venueLatitude' : 'venueLongitude'],
    message: 'venueLatitude and venueLongitude are set together and cleared together',
  })
}

/**
 * The whole venue as the map page sets it (V1-V3): the name of the place, its address, its city,
 * its point and a note on getting there, each null when it has none.
 */
export const setVenueSchema = z
  .strictObject({
    venueName: venuePart(200),
    venueAddress: venuePart(300),
    venueCity: venuePart(100),
    venueLatitude: coordinate(90),
    venueLongitude: coordinate(180),
    venueNote: plainText(MAX_VENUE_NOTE_LENGTH).nullable(),
  })
  .superRefine(wholeVenuePoint)

export type SetVenue = z.infer<typeof setVenueSchema>

const name = plainLine(MAX_MAP_NAME_LENGTH)
const description = plainLine(MAX_MAP_DESCRIPTION_LENGTH).nullable().default(null)
const position = z.number().int().positive()

/** A travel option as the panel shows it. */
export const travelOptionSchema = z.object({
  id: z.uuid(),
  kind: z.enum(TRAVEL_OPTION_KINDS),
  name: z.string(),
  lines: z.array(z.string()),
  walkMinutes: z.number().int().nullable(),
  description: z.string().nullable(),
  point: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  /** Its place among the edition's travel options, which a move names. */
  position: z.number().int().positive(),
})

export type TravelOption = z.infer<typeof travelOptionSchema>

const travelOptionFields = z.strictObject({
  kind: z.enum(TRAVEL_OPTION_KINDS),
  name,
  lines: z
    .array(plainLine(MAX_LINE_LENGTH))
    .max(MAX_LINES)
    .default(() => []),
  walkMinutes: z.number().int().min(1).max(MAX_WALK_MINUTES).nullable().default(null),
  description,
  point: pointSchema.nullable().default(null),
})

/** Lines on a stop or a station alone (T2), and no point on a route (T3). */
const fitsItsKind = (
  option: { kind: TravelOptionKind; lines: string[]; point: Point | null },
  ctx: z.core.$RefinementCtx,
) => {
  if (option.lines.length > 0 && !LINED_KINDS.includes(option.kind)) {
    ctx.addIssue({ code: 'custom', path: ['lines'], message: 'Only a stop or a station has lines' })
  }
  if (option.kind === 'route' && option.point !== null) {
    ctx.addIssue({ code: 'custom', path: ['point'], message: 'A route stands on no point' })
  }
}

export const createTravelOptionSchema = travelOptionFields.superRefine(fitsItsKind)

export type CreateTravelOption = z.infer<typeof createTravelOptionSchema>

/** A travel option is changed whole, as its page saves it, or moved alone, as its row does. */
export const updateTravelOptionSchema = z.union([
  createTravelOptionSchema,
  z.strictObject({ position }),
])

export type UpdateTravelOption = z.infer<typeof updateTravelOptionSchema>

/** A spot as the panel shows it. */
export const spotSchema = z.object({
  id: z.uuid(),
  kind: z.enum(SPOT_KINDS),
  name: z.string(),
  description: z.string().nullable(),
  openingHours: z.string().nullable(),
  point: z.object({ latitude: z.number(), longitude: z.number() }),
  /** Its place among the edition's spots, which a move names. */
  position: z.number().int().positive(),
})

export type Spot = z.infer<typeof spotSchema>

export const createSpotSchema = z.strictObject({
  kind: z.enum(SPOT_KINDS),
  name,
  description,
  openingHours: plainLine(MAX_OPENING_HOURS_LENGTH).nullable().default(null),
  point: pointSchema,
})

export type CreateSpot = z.infer<typeof createSpotSchema>

/** A spot is changed whole, as its page saves it, or moved alone, as its row does. */
export const updateSpotSchema = z.union([createSpotSchema, z.strictObject({ position })])

export type UpdateSpot = z.infer<typeof updateSpotSchema>

const edition = z.object({ params: z.object({ editionId: z.string() }) })
const travelOption = z.object({
  params: z.object({ editionId: z.string(), travelOptionId: z.string() }),
})
const spot = z.object({ params: z.object({ editionId: z.string(), spotId: z.string() }) })

export const venueContract = {
  set: tenantRoute
    .route({
      method: 'PUT',
      path: '/editions/{editionId}/venue',
      summary:
        "Set the edition's venue whole: its name, address, city, point and note; needs editionPage=write",
    })
    .input(edition.extend({ body: setVenueSchema }))
    .output(editionSchema),
}

export const travelOptionsContract = {
  list: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/travel-options',
      summary: "The edition's travel options in their order; needs editionPage>=read",
    })
    .input(edition)
    .output(z.array(travelOptionSchema)),
  create: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/travel-options',
      successStatus: 201,
      summary: 'Add a travel option last, up to the limit of an edition; needs editionPage=write',
    })
    .input(edition.extend({ body: createTravelOptionSchema }))
    .output(travelOptionSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}/travel-options/{travelOptionId}',
      summary: 'Change a travel option whole, or move it to a place; needs editionPage=write',
    })
    .input(travelOption.extend({ body: updateTravelOptionSchema }))
    .output(travelOptionSchema),
  remove: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}/travel-options/{travelOptionId}',
      successStatus: 204,
      summary: 'Delete a travel option; needs editionPage=write',
    })
    .input(travelOption),
}

export const spotsContract = {
  list: tenantRoute
    .route({
      method: 'GET',
      path: '/editions/{editionId}/spots',
      summary: "The edition's spots in their order; needs editionPage>=read",
    })
    .input(edition)
    .output(z.array(spotSchema)),
  create: tenantRoute
    .route({
      method: 'POST',
      path: '/editions/{editionId}/spots',
      successStatus: 201,
      summary: 'Add a spot last, up to the limit of an edition; needs editionPage=write',
    })
    .input(edition.extend({ body: createSpotSchema }))
    .output(spotSchema),
  update: tenantRoute
    .route({
      method: 'PATCH',
      path: '/editions/{editionId}/spots/{spotId}',
      summary: 'Change a spot whole, or move it to a place; needs editionPage=write',
    })
    .input(spot.extend({ body: updateSpotSchema }))
    .output(spotSchema),
  remove: tenantRoute
    .route({
      method: 'DELETE',
      path: '/editions/{editionId}/spots/{spotId}',
      successStatus: 204,
      summary: 'Delete a spot; needs editionPage=write',
    })
    .input(spot),
}
