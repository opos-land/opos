import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { editions } from './editions'
import { tenants } from './tenants'
import { uploadedFiles } from './uploaded-files'

// The pictures of the previews of shared links (docs/specs/0024-link-previews.md): a row of its
// own, there only while the page has a picture, so that a picture is put and taken away by adding
// and deleting a row: the application role updates no column that points at another row.

/** The picture of the convention's page: the row points at the convention's own file. */
export const tenantLinkPreviewImages = pgTable(
  'tenant_link_preview_images',
  {
    tenantId: uuid().primaryKey(),
    fileId: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'tenant_link_preview_images_tenant_fk',
      columns: [t.tenantId],
      foreignColumns: [tenants.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'tenant_link_preview_images_file_fk',
      columns: [t.fileId, t.tenantId],
      foreignColumns: [uploadedFiles.id, uploadedFiles.tenantId],
    }).onDelete('cascade'),
  ],
)

/** The pages of an edition whose link has a preview of its own. */
export const EDITION_LINK_PREVIEW_PAGES = ['edition', 'shop'] as const

/** The picture of an edition's page or of its shop: a file of the edition's own, one a page. */
export const editionLinkPreviewImages = pgTable(
  'edition_link_preview_images',
  {
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    page: text({ enum: EDITION_LINK_PREVIEW_PAGES }).notNull(),
    fileId: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'edition_link_preview_images_pkey', columns: [t.editionId, t.page] }),
    unique('edition_link_preview_images_file_unique').on(t.fileId),
    index('edition_link_preview_images_tenant_edition_idx').on(t.tenantId, t.editionId),
    check('edition_link_preview_images_page', sql`${t.page} in ('edition', 'shop')`),
    foreignKey({
      name: 'edition_link_preview_images_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
    // The file is the picture's own edition's. No cascade: a picture keeps its file for as long
    // as it is there. Deferred to the end of the transaction in the privileges migration, so that
    // an edition goes with both.
    foreignKey({
      name: 'edition_link_preview_images_file_fk',
      columns: [t.fileId, t.tenantId, t.editionId],
      foreignColumns: [uploadedFiles.id, uploadedFiles.tenantId, uploadedFiles.editionId],
    }),
  ],
)
