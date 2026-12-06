import { type SQL, sql } from 'drizzle-orm'
import { type AnyPgColumn, timestamp, uuid } from 'drizzle-orm/pg-core'

export const id = () => uuid().primaryKey().defaultRandom()

export const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  // Kept current by the <table>_set_updated_at trigger.
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}

/**
 * What a description of the preview of a shared link holds (docs/specs/0024-link-previews.md,
 * D1): one line of up to 200 characters, with something in it but white space.
 */
export const linkPreviewDescription = (column: AnyPgColumn): SQL =>
  sql`${column} ~ '\\S' and ${column} !~ '[\\n\\r]' and char_length(${column}) <= 200`
