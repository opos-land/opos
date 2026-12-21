import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { id } from './columns'
import { editions } from './editions'
import { permissionLevel, tenantRole } from './enums'
import { tenantMemberships } from './tenant-memberships'
import { tenants } from './tenants'

/**
 * The organizer invitations sent and not yet accepted (docs/specs/0034-pending-invitations.md):
 * what each grants, to which address, and who sent it. A row goes once it is accepted, withdrawn,
 * sent again or cleared, and is never changed; its id is the `jti` of its link's token.
 */
export const invitations = pgTable(
  'invitations',
  {
    id: id(),
    tenantId: uuid().notNull(),
    email: text().notNull(),
    role: tenantRole().notNull(),
    settingsAccess: permissionLevel().notNull().default('none'),
    brandingAccess: permissionLevel().notNull().default('none'),
    shopConfigAccess: permissionLevel().notNull().default('none'),
    /** When the access it grants ends; null for none. */
    expiresAt: timestamp({ withTimezone: true }),
    sentByMembershipId: uuid().notNull(),
    /** Until when its link works: its 7 days, or the end of the access it grants if sooner. */
    validUntil: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('invitations_tenant_email_unique').on(t.tenantId, t.email),
    unique('invitations_id_tenant_unique').on(t.id, t.tenantId),
    index('invitations_sent_by_idx').on(t.sentByMembershipId),
    foreignKey({
      name: 'invitations_tenant_fk',
      columns: [t.tenantId],
      foreignColumns: [tenants.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'invitations_sent_by_fk',
      columns: [t.sentByMembershipId, t.tenantId],
      foreignColumns: [tenantMemberships.id, tenantMemberships.tenantId],
    }).onDelete('cascade'),
    check('invitations_email_lowercase', sql`${t.email} = lower(${t.email})`),
    check('invitations_head_never_expires', sql`${t.role} = 'org' or ${t.expiresAt} is null`),
    check(
      'invitations_head_holds_no_levels',
      sql`${t.role} = 'org' or (${t.settingsAccess} = 'none' and ${t.brandingAccess} = 'none' and ${t.shopConfigAccess} = 'none')`,
    ),
  ],
)

/** What a pending invitation grants in one edition. */
export const invitationEditions = pgTable(
  'invitation_editions',
  {
    id: id(),
    tenantId: uuid().notNull(),
    invitationId: uuid().notNull(),
    editionId: uuid().notNull(),
    programAccess: permissionLevel().notNull().default('none'),
    websiteContentAccess: permissionLevel().notNull().default('none'),
    editionPageAccess: permissionLevel().notNull().default('none'),
    ticketsAccess: permissionLevel().notNull().default('none'),
  },
  (t) => [
    unique('invitation_editions_invitation_edition_unique').on(t.invitationId, t.editionId),
    index('invitation_editions_tenant_edition_idx').on(t.tenantId, t.editionId),
    foreignKey({
      name: 'invitation_editions_invitation_fk',
      columns: [t.invitationId, t.tenantId],
      foreignColumns: [invitations.id, invitations.tenantId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'invitation_editions_edition_fk',
      columns: [t.editionId, t.tenantId],
      foreignColumns: [editions.id, editions.tenantId],
    }).onDelete('cascade'),
  ],
)
