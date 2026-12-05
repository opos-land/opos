import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { id, linkPreviewDescription, timestamps } from './columns'
import { tenants } from './tenants'

export const editions = pgTable(
  'editions',
  {
    id: id(),
    tenantId: uuid().notNull(),
    slug: text().notNull(),
    name: text().notNull(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    isActive: boolean().notNull().default(false),
    isPublished: boolean().notNull().default(false),
    // Where the edition takes place; each is null until an org sets it.
    venueName: text(),
    venueAddress: text(),
    venueCity: text(),
    // The venue's point on a map, in degrees: both null until an org sets it.
    venueLatitude: doublePrecision(),
    venueLongitude: doublePrecision(),
    // A note on getting to the venue, shown with its travel options; null until an org writes it.
    venueNote: text(),
    // What a shared link to the edition's page says of it; null until an org writes it
    // (docs/specs/0024-link-previews.md, D1).
    linkPreviewDescription: text(),
    ...timestamps,
  },
  (t) => [
    unique('editions_tenant_slug_unique').on(t.tenantId, t.slug),
    unique('editions_id_tenant_unique').on(t.id, t.tenantId),
    uniqueIndex('editions_one_active_unique')
      .on(t.tenantId)
      .where(sql`${t.isActive}`),
    foreignKey({
      name: 'editions_tenant_fk',
      columns: [t.tenantId],
      foreignColumns: [tenants.id],
    }).onDelete('cascade'),
    check('editions_ends_after_start', sql`${t.endsAt} > ${t.startsAt}`),
    // The same pattern as editionSlug in packages/contract/src/editions.ts.
    check('editions_slug_format', sql`${t.slug} ~ '^[a-z0-9-]{1,40}$'`),
    check(
      'editions_venue_not_blank',
      sql`btrim(${t.venueName}) <> '' and btrim(${t.venueAddress}) <> '' and btrim(${t.venueCity}) <> ''`,
    ),
    check(
      'editions_venue_point_whole',
      sql`(${t.venueLatitude} is null) = (${t.venueLongitude} is null)`,
    ),
    // The same ranges as in packages/contract/src/editions.ts. A value that is no number or has
    // no end sorts outside every range, so the check refuses it too.
    check(
      'editions_venue_point_in_range',
      sql`${t.venueLatitude} between -90 and 90 and ${t.venueLongitude} between -180 and 180`,
    ),
    // A note runs over several lines: one of nothing but white space is as blank as an empty one.
    check(
      'editions_venue_note',
      sql`${t.venueNote} ~ '\\S' and char_length(${t.venueNote}) <= 300`,
    ),
    check('editions_link_preview_description', linkPreviewDescription(t.linkPreviewDescription)),
  ],
)
