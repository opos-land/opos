import { foreignKey, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { paymentAttempts } from './orders'
import { timestamps } from './columns'

/**
 * What the fake payment provider keeps of an attempt it started, as a real provider keeps it on
 * its own servers: the request, the account it was started for, and the payment or the refusal
 * once there is one. In the database, so that every process of the API answers its pay page and
 * its state (docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md). It goes
 * with its attempt.
 */
export const fakeProviderAttempts = pgTable(
  'fake_provider_attempts',
  {
    attemptId: uuid().primaryKey(),
    tenantId: uuid().notNull(),
    editionId: uuid().notNull(),
    /** The fake account the attempt was started for, whose text signs what the provider sends. */
    account: text().notNull(),
    /** What it was asked, its result token in it: sealed for its attempt, never kept in clear. */
    request: text().notNull(),
    payment: jsonb().$type<Record<string, unknown>>(),
    refusedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index('fake_provider_attempts_tenant_idx').on(t.tenantId),
    foreignKey({
      name: 'fake_provider_attempts_attempt_fk',
      columns: [t.attemptId, t.tenantId, t.editionId],
      foreignColumns: [paymentAttempts.id, paymentAttempts.tenantId, paymentAttempts.editionId],
    }).onDelete('cascade'),
  ],
)
