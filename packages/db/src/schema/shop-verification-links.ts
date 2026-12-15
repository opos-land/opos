import { sql } from 'drizzle-orm'
import {
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { id } from './columns'
import { editions } from './editions'

/**
 * The verification link of an edition's shop (docs/specs/0030-shop-verification-link.md): whoever
 * holds its token sees the shop before it opens. Only the hash of the token is kept; the lookup
 * of the hash across tenants answers the link's tenant and nothing else. A link is ended in
 * place, never changed otherwise, and at most one link of an edition has not ended.
 */
export const shopVerificationLinks = pgTable(
  'shop_verification_links',
  {
    id: id(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    tokenHash: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    /** Set when an org ends the link, a new one replaces it or the shop opens. */
    endedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    unique('shop_verification_links_token_hash_unique').on(t.tokenHash),
    index('shop_verification_links_tenant_edition_idx').on(t.tenantId, t.editionId),
    uniqueIndex('shop_verification_links_open_unique')
      .on(t.editionId)
      .where(sql`${t.endedAt} is null`),
    foreignKey({
      name: 'shop_verification_links_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
  ],
)
