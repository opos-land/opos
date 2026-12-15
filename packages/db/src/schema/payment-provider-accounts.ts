import { sql } from 'drizzle-orm'
import { check, foreignKey, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { tenants } from './tenants'

/**
 * The payment providers OPOS has a module of; the fake one takes no money and serves a test
 * account on every environment, and the real account off production
 * (docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md).
 */
export const PAYMENT_PROVIDERS = ['fake', 'przelewy24', 'stripe'] as const

export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number]

/**
 * What an account is for: `live` takes the money of the shop when it is open, `test` takes none
 * and serves a shop in test mode (docs/specs/0023-test-a-shop-with-a-test-account.md, T1).
 */
export const PROVIDER_ACCOUNT_MODES = ['live', 'test'] as const

export type ProviderAccountMode = (typeof PROVIDER_ACCOUNT_MODES)[number]

/**
 * The convention's own accounts with a payment provider, one of each mode a tenant
 * (docs/specs/0002-shop-setup.md, docs/specs/0023-test-a-shop-with-a-test-account.md). The credentials are sealed with a key the API alone holds and
 * leave it in no answer. Giving credentials again is a new row in place of the old: the row is
 * added and removed, never changed but for the confirmation of its activation.
 */
export const paymentProviderAccounts = pgTable(
  'payment_provider_accounts',
  {
    tenantId: uuid().notNull(),
    mode: text().$type<ProviderAccountMode>().notNull().default('live'),
    provider: text().$type<PaymentProvider>().notNull(),
    credentials: text().notNull(),
    // Empty while the account is connected but not ready to sell.
    readyAt: timestamp({ withTimezone: true }),
    // When the org confirmed that the provider activated the account, or when it was connected
    // for an account that needs none; empty while the confirmation is awaited. An account is
    // ready to sell with this and readyAt both set
    // (docs/specs/0031-confirm-a-provider-accounts-activation.md). The one column the row
    // changes in place. The default is a compatibility measure for the release before the
    // confirmation, whose inserts name no such column and whose accounts count as confirmed, as
    // they did; the API names the column on every insert it makes, null for an unconfirmed
    // account. A follow-up drops the default once that release is gone.
    activationConfirmedAt: timestamp({ withTimezone: true }).defaultNow(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // The identity of this row, new with every replacement: the confirmation of an activation
    // names the account the org saw by it, which no moment can, as two replacements may start
    // in the same one (docs/specs/0031-confirm-a-provider-accounts-activation.md). The default
    // gives the row of a release that names no such column its own.
    version: uuid().notNull().defaultRandom(),
  },
  (t) => [
    primaryKey({ name: 'payment_provider_accounts_pkey', columns: [t.tenantId, t.mode] }),
    foreignKey({
      name: 'payment_provider_accounts_tenant_fk',
      columns: [t.tenantId],
      foreignColumns: [tenants.id],
    }).onDelete('cascade'),
    check(
      'payment_provider_accounts_provider',
      sql`${t.provider} in (${sql.raw(PAYMENT_PROVIDERS.map((name) => `'${name}'`).join(', '))})`,
    ),
    check('payment_provider_accounts_credentials', sql`${t.credentials} <> ''`),
    check(
      'payment_provider_accounts_mode',
      sql`${t.mode} in (${sql.raw(PROVIDER_ACCOUNT_MODES.map((mode) => `'${mode}'`).join(', '))})`,
    ),
  ],
)
