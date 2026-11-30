import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { id, timestamps } from './columns'
import { editions } from './editions'
import { uploadedFiles } from './uploaded-files'

/** How prominently an edition's page shows a partner: the box its logo is drawn in. */
export const partnerSize = pgEnum('partner_size', ['large', 'medium', 'small'])

/**
 * A section of an edition's partners (docs/specs/0018-edition-partners.md, S1), such as its
 * sponsors: a name the organizers choose and a place among the edition's sections.
 */
export const partnerSections = pgTable(
  'partner_sections',
  {
    id: id(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    name: text().notNull(),
    position: integer().notNull(),
    ...timestamps,
  },
  (t) => [
    unique('partner_sections_id_tenant_edition_unique').on(t.id, t.tenantId, t.editionId),
    index('partner_sections_tenant_edition_position_idx').on(t.tenantId, t.editionId, t.position),
    foreignKey({
      name: 'partner_sections_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
    check('partner_sections_name', sql`char_length(btrim(${t.name})) between 1 and 80`),
    check('partner_sections_position', sql`${t.position} >= 1`),
  ],
)

/**
 * A partner of an edition (docs/specs/0018-edition-partners.md, P1-P5): it stands in one section,
 * at a place among that section's partners, and goes with it. Its link and its description are
 * null when not set. A hidden one stays in the panel and is shown nowhere else.
 */
export const partners = pgTable(
  'partners',
  {
    id: id(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    sectionId: uuid().notNull(),
    name: text().notNull(),
    url: text(),
    description: text(),
    size: partnerSize().notNull().default('medium'),
    position: integer().notNull(),
    hiddenAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    unique('partners_id_tenant_edition_unique').on(t.id, t.tenantId, t.editionId),
    index('partners_tenant_edition_section_position_idx').on(
      t.tenantId,
      t.editionId,
      t.sectionId,
      t.position,
    ),
    foreignKey({
      name: 'partners_section_fk',
      columns: [t.sectionId, t.tenantId, t.editionId],
      foreignColumns: [partnerSections.id, partnerSections.tenantId, partnerSections.editionId],
    }).onDelete('cascade'),
    check('partners_name', sql`char_length(btrim(${t.name})) between 1 and 120`),
    check(
      'partners_description',
      sql`${t.description} is null or (btrim(${t.description}) <> '' and char_length(${t.description}) <= 300)`,
    ),
    // The scheme is the contract's to check; the column keeps the link's length.
    check(
      'partners_url',
      sql`${t.url} is null or (btrim(${t.url}) <> '' and char_length(${t.url}) <= 2000)`,
    ),
    check('partners_position', sql`${t.position} >= 1`),
  ],
)

/**
 * The logo of a partner (docs/specs/0018-edition-partners.md, L1): an uploaded image, one a
 * partner. A row of its own and no column of the partner, so that a logo is put and taken away by
 * adding and deleting a row: the application role updates no column that points at another row.
 */
export const partnerLogos = pgTable(
  'partner_logos',
  {
    partnerId: uuid().primaryKey(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    fileId: uuid().notNull(),
  },
  (t) => [
    unique('partner_logos_file_unique').on(t.fileId),
    index('partner_logos_tenant_edition_idx').on(t.tenantId, t.editionId),
    foreignKey({
      name: 'partner_logos_partner_fk',
      columns: [t.partnerId, t.tenantId, t.editionId],
      foreignColumns: [partners.id, partners.tenantId, partners.editionId],
    }).onDelete('cascade'),
    // The file is the logo's own edition's. No cascade: a logo keeps its file for as long as it
    // is there. Deferred to the end of the transaction in the privileges migration, so that an
    // edition goes with both.
    foreignKey({
      name: 'partner_logos_file_fk',
      columns: [t.fileId, t.tenantId, t.editionId],
      foreignColumns: [uploadedFiles.id, uploadedFiles.tenantId, uploadedFiles.editionId],
    }),
  ],
)
