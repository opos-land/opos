import { sql } from 'drizzle-orm'
import { check, foreignKey, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { authUsers } from 'drizzle-orm/supabase'
import { timestamps } from './columns'
import { theme } from './enums'

export const accounts = pgTable(
  'accounts',
  {
    id: uuid().primaryKey(),
    email: text().notNull().unique('accounts_email_unique'),
    // For the conventions and the admins alone; never part of the public name.
    firstName: text(),
    lastName: text(),
    // How the account is named to everyone, as it typed it; null is shown as "Anon".
    publicName: text(),
    locale: text(),
    // The interface theme the account chose; null follows the system's.
    theme: theme(),
    // auth.users.email_confirmed_at, mirrored by the auth.users triggers; null until confirmed.
    emailConfirmedAt: timestamp({ withTimezone: true }),
    // Set while the user holds a verified auth.mfa_factors row, by the factor trigger; null when off.
    mfaEnabledAt: timestamp({ withTimezone: true }),
    // TOTP proofs at or before this time cannot authorize requests. Kept through reenrollment.
    mfaProofCutoff: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: 'accounts_auth_user_fk',
      columns: [t.id],
      foreignColumns: [authUsers.id],
    }).onDelete('cascade'),
    check('accounts_email_lowercase', sql`${t.email} = lower(${t.email})`),
    check('accounts_public_name_length', sql`char_length(${t.publicName}) between 1 and 50`),
  ],
)
