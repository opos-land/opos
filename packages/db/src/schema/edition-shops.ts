import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { linkPreviewDescription, timestamps } from './columns'
import { editions } from './editions'
import { ageBand } from './orders'

/**
 * The shop of an edition, one row an edition (docs/specs/0002-shop-setup.md): when it was opened,
 * empty while it is closed, and what the edition sets for its whole catalog
 * (docs/specs/0003-catalog.md): the two ages that divide child, teen and adult, the address of the
 * guardian consent form, the pre-order deadline of its merchandise, whether it takes merch-only
 * orders and the message its shop shows while nothing is on sale. An edition with no row has a
 * closed shop with nothing set.
 */
export const editionShops = pgTable(
  'edition_shops',
  {
    editionId: uuid().primaryKey(),
    tenantId: uuid().notNull(),
    openedAt: timestamp({ withTimezone: true }),
    /**
     * Since when the shop is in test mode, which only the edition's orgs order in, through the
     * test account (docs/specs/0023-test-a-shop-with-a-test-account.md, S1).
     */
    testingSince: timestamp({ withTimezone: true }),
    /** The age a teen starts at, on the edition's first day; below it a ticket holder is a child. */
    teenFromAge: integer(),
    /** The age an adult starts at. */
    adultFromAge: integer(),
    /** The age a senior starts at; without it the edition has no senior band. */
    seniorFromAge: integer(),
    guardianConsentFormUrl: text(),
    merchPreorderDeadline: timestamp({ withTimezone: true }),
    merchOnlyEnabled: boolean().notNull().default(false),
    salesClosedMessage: text(),
    /** Where and when merchandise is handed over, as the page of an order tells its buyer. */
    pickupInformation: text(),
    /** How many days before the edition's first day its reminder goes out; none while null. */
    reminderDaysBefore: integer(),
    /** When the edition is open, as an org writes it for the reminder. */
    openingHours: text(),
    /** When the reminder was queued: it goes out once an edition. */
    reminderSentAt: timestamp({ withTimezone: true }),
    /** What a shared link to the shop says of it (docs/specs/0024-link-previews.md, D1). */
    linkPreviewDescription: text(),
    ...timestamps,
  },
  (t) => [
    index('edition_shops_tenant_idx').on(t.tenantId),
    foreignKey({
      name: 'edition_shops_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
    // Both ages or neither, the second above the first; a senior age only with both, above the
    // adult's.
    check(
      'edition_shops_age_bands',
      sql`(${t.teenFromAge} is null) = (${t.adultFromAge} is null) and (${t.teenFromAge} is null or (${t.teenFromAge} >= 1 and ${t.adultFromAge} > ${t.teenFromAge} and ${t.adultFromAge} <= 150)) and (${t.seniorFromAge} is null or (${t.adultFromAge} is not null and ${t.seniorFromAge} > ${t.adultFromAge} and ${t.seniorFromAge} <= 150))`,
    ),
    // Closed, testing or open: never two at once.
    check('edition_shops_one_state', sql`${t.openedAt} is null or ${t.testingSince} is null`),
    check('edition_shops_sales_closed_message', sql`char_length(${t.salesClosedMessage}) <= 1000`),
    check('edition_shops_pickup_information', sql`char_length(${t.pickupInformation}) <= 1000`),
    check('edition_shops_reminder_days_before', sql`${t.reminderDaysBefore} between 1 and 60`),
    check('edition_shops_opening_hours', sql`char_length(${t.openingHours}) <= 1000`),
    check(
      'edition_shops_link_preview_description',
      linkPreviewDescription(t.linkPreviewDescription),
    ),
  ],
)

/**
 * What an edition says of an age band (docs/specs/0026-age-band-messages-and-blocks.md): the
 * message checkout shows once the band is chosen, and whether the shop sells it no ticket. A row
 * exists only for a band with something set; clearing both deletes it.
 */
export const editionAgeBands = pgTable(
  'edition_age_bands',
  {
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    band: ageBand().notNull(),
    blocked: boolean().notNull().default(false),
    message: text(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ name: 'edition_age_bands_pkey', columns: [t.editionId, t.band] }),
    index('edition_age_bands_tenant_idx').on(t.tenantId),
    foreignKey({
      name: 'edition_age_bands_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
    check('edition_age_bands_message', sql`char_length(btrim(${t.message})) between 1 and 1000`),
    // A blocked band needs its message, which the shop shows in place of its tickets.
    check('edition_age_bands_blocked_message', sql`not ${t.blocked} or ${t.message} is not null`),
  ],
)
