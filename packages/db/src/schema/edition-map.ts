import { sql } from 'drizzle-orm'
import {
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core'
import { id, timestamps } from './columns'
import { editions } from './editions'

/** How a travel option reaches the venue; the first four name lines. */
export const travelOptionKind = pgEnum('travel_option_kind', [
  'metro',
  'tram',
  'bus',
  'train',
  'car-park',
  'bike-racks',
  'route',
])

/** What a spot of an edition's map is. */
export const spotKind = pgEnum('spot_kind', [
  'entrance',
  'ticket-desk',
  'information',
  'building',
  'sleeping-room',
  'food',
  'first-aid',
  'other',
])

/**
 * A way to reach an edition's venue (docs/specs/0021-edition-map.md, T1-T3): its kind, its name,
 * the lines of a stop or a station, the minutes of the walk to the venue, a description, a point on
 * the map but on a route, and a place among the edition's travel options. It goes with its edition.
 */
export const editionTravelOptions = pgTable(
  'edition_travel_options',
  {
    id: id(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    kind: travelOptionKind().notNull(),
    name: text().notNull(),
    lines: text()
      .array()
      .notNull()
      .default(sql`'{}'`),
    walkMinutes: integer(),
    description: text(),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    position: integer().notNull(),
    ...timestamps,
  },
  (t) => [
    index('edition_travel_options_tenant_edition_position_idx').on(
      t.tenantId,
      t.editionId,
      t.position,
    ),
    foreignKey({
      name: 'edition_travel_options_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
    check('edition_travel_options_name', sql`char_length(btrim(${t.name})) between 1 and 100`),
    // Up to 12 lines of 1 to 10 characters each, none blank at either end, on a stop or a station
    // alone; joined by line breaks, they are read one line at a time.
    check(
      'edition_travel_options_lines',
      sql`cardinality(${t.lines}) <= 12 and array_position(${t.lines}, null) is null and (cardinality(${t.lines}) = 0 or (${t.kind} in ('metro', 'tram', 'bus', 'train') and array_to_string(${t.lines}, chr(10)) ~ '^\\S([^\\n]{0,8}\\S)?(\\n\\S([^\\n]{0,8}\\S)?)*$'))`,
    ),
    check('edition_travel_options_walk_minutes', sql`${t.walkMinutes} between 1 and 120`),
    check(
      'edition_travel_options_description',
      sql`btrim(${t.description}) <> '' and char_length(${t.description}) <= 200`,
    ),
    check(
      'edition_travel_options_point_whole',
      sql`(${t.latitude} is null) = (${t.longitude} is null)`,
    ),
    check(
      'edition_travel_options_point_in_range',
      sql`${t.latitude} between -90 and 90 and ${t.longitude} between -180 and 180`,
    ),
    // A route is the way from a place visitors know: it stands on no point of its own.
    check('edition_travel_options_route_point', sql`${t.kind} <> 'route' or ${t.latitude} is null`),
    check('edition_travel_options_position', sql`${t.position} >= 1`),
  ],
)

/**
 * A place at or by an edition's venue that its map shows (docs/specs/0021-edition-map.md, S1-S2):
 * its kind, its name, its point, a description, its opening hours as text and a place among the
 * edition's spots. It goes with its edition.
 */
export const editionSpots = pgTable(
  'edition_spots',
  {
    id: id(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    kind: spotKind().notNull(),
    name: text().notNull(),
    description: text(),
    openingHours: text(),
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    position: integer().notNull(),
    ...timestamps,
  },
  (t) => [
    index('edition_spots_tenant_edition_position_idx').on(t.tenantId, t.editionId, t.position),
    foreignKey({
      name: 'edition_spots_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
    check('edition_spots_name', sql`char_length(btrim(${t.name})) between 1 and 100`),
    check(
      'edition_spots_description',
      sql`btrim(${t.description}) <> '' and char_length(${t.description}) <= 200`,
    ),
    check(
      'edition_spots_opening_hours',
      sql`btrim(${t.openingHours}) <> '' and char_length(${t.openingHours}) <= 100`,
    ),
    check(
      'edition_spots_point_in_range',
      sql`${t.latitude} between -90 and 90 and ${t.longitude} between -180 and 180`,
    ),
    check('edition_spots_position', sql`${t.position} >= 1`),
  ],
)
