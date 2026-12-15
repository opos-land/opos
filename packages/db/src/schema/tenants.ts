import { sql } from 'drizzle-orm'
import { check, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { id, linkPreviewDescription, timestamps } from './columns'

/**
 * Words a tenant slug never takes: the platform's subdomains (PRODUCT.md 6); the top-level paths
 * of the panel and the portal, which would hide a tenant's `/:tenantSlug` dashboard and its
 * convention's page at `/<convention>`; `assets` and `healthz`, which the frontends' server
 * answers itself; and `conventions`, the portal's former prefix, whose old links stay unanswered.
 */
export const RESERVED_TENANT_SLUGS = [
  'account',
  'admin',
  'api',
  'assets',
  'auth',
  'conventions',
  'for-organizers',
  'forgot-password',
  'healthz',
  'invitation',
  'login',
  'order',
  'panel',
  'privacy',
  'profiles',
  'register',
  'scanner',
  'terms',
  'verify',
  'www',
] as const

export const tenants = pgTable(
  'tenants',
  {
    id: id(),
    slug: text().notNull().unique('tenants_slug_unique'),
    name: text().notNull(),
    defaultLocale: text().notNull().default('pl'),
    timezone: text().notNull().default('Europe/Warsaw'),
    // Set while the tenant is suspended, by the admin alone; null otherwise.
    suspendedAt: timestamp({ withTimezone: true }),
    // What a shared link to the convention's page says of it; null until an org writes it
    // (docs/specs/0024-link-previews.md, D1).
    linkPreviewDescription: text(),
    ...timestamps,
  },
  (t) => [
    check('tenants_link_preview_description', linkPreviewDescription(t.linkPreviewDescription)),
    check('tenants_slug_format', sql`${t.slug} ~ '^[a-z0-9-]{3,40}$'`),
    // Literals, not parameters: DDL takes no placeholders, and the list is a constant above.
    check(
      'tenants_slug_not_reserved',
      sql`${t.slug} not in (${sql.raw(RESERVED_TENANT_SLUGS.map((slug) => `'${slug}'`).join(', '))})`,
    ),
  ],
)
