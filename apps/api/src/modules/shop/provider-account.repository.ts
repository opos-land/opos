import { Injectable } from '@nestjs/common'
import { type PaymentProvider } from '@opos/contract'
import {
  orders,
  paymentAttempts,
  paymentProviderAccounts,
  type ProviderAccountMode,
} from '@opos/db'
import { and, eq, exists, gt, isNull, or, sql } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { providerAccountLockKey } from './provider-account-lock'

/**
 * For how long after the hold of an expired order ended a payment started for it may still be
 * confirmed, so that its account stays: a payment starts only within the hold, and a provider
 * repeats the notification of one for hours.
 */
export const LATE_CONFIRMATION_HOURS = 24

/**
 * From when after the end of an expired order's hold an attempt of it nobody confirmed is asked
 * about once more. It also tells such a question from a refusal, which share one mark: a refusal
 * is marked at the attempt's start, and the hold ends after every attempt of its order started,
 * so a mark later than this after the start is a question asked once more.
 */
export const ASK_AGAIN_AFTER_HOLD_MS = 60 * 60_000

const ASKED_AGAIN_AFTER_START = sql.raw(`interval '${ASK_AGAIN_AFTER_HOLD_MS} milliseconds'`)

export interface StoredProviderAccount {
  provider: PaymentProvider
  /** Sealed: opened by CredentialsVault alone, and carried by no answer. */
  credentials: string
  readyAt: Date | null
  /** When the org confirmed the provider activated the account; set at connecting if none is asked. */
  activationConfirmedAt: Date | null
  createdAt: Date
  /** Names this row: a replacement has another, whatever moment it is created in. */
  version: string
}

const columns = {
  provider: paymentProviderAccounts.provider,
  credentials: paymentProviderAccounts.credentials,
  readyAt: paymentProviderAccounts.readyAt,
  activationConfirmedAt: paymentProviderAccounts.activationConfirmedAt,
  createdAt: paymentProviderAccounts.createdAt,
  version: paymentProviderAccounts.version,
}

/**
 * The payment provider accounts of the tenant in context, its real one and its test one
 * (docs/specs/0023-test-a-shop-with-a-test-account.md); RLS keeps them inside. Each method acts
 * on the real account unless told. Credentials given again are a new row in place of the old: the
 * row is never changed.
 */
@Injectable()
export class ProviderAccountRepository {
  constructor(private readonly context: TenantContextService) {}

  private own(mode: ProviderAccountMode) {
    return and(
      eq(paymentProviderAccounts.tenantId, this.context.tenant().id),
      eq(paymentProviderAccounts.mode, mode),
    )
  }

  async find(mode: ProviderAccountMode = 'live'): Promise<StoredProviderAccount | undefined> {
    const [row] = await this.context
      .tx()
      .select(columns)
      .from(paymentProviderAccounts)
      .where(this.own(mode))
    return row
  }

  /**
   * What opening a shop asks of the account, without its credentials: its provider, whether it
   * was ready to sell when it was connected, and whether its activation is confirmed.
   */
  async readiness(
    mode: ProviderAccountMode = 'live',
  ): Promise<
    Pick<StoredProviderAccount, 'provider' | 'readyAt' | 'activationConfirmedAt'> | undefined
  > {
    const [row] = await this.context
      .tx()
      .select({
        provider: columns.provider,
        readyAt: columns.readyAt,
        activationConfirmedAt: columns.activationConfirmedAt,
      })
      .from(paymentProviderAccounts)
      .where(this.own(mode))
    return row
  }

  /**
   * Whether a payment of the convention is under way: an order awaits payment, or one expired
   * whose hold ended within the last LATE_CONFIRMATION_HOURS and which has a payment attempt
   * its provider may still confirm, since a payment made counts whenever its confirmation comes.
   * That is an attempt nobody confirmed, but for one its provider refused to register: the
   * provider knows no such attempt and confirms nothing of it. An attempt the provider was asked
   * about once more after the order expired counts on, whatever it answered: "not paid" is not
   * its last word, and a transfer booked later is confirmed with the account. The two share one
   * mark and differ by its moment. A refusal is marked with the moment the attempt started,
   * which is within the hold; asking again is marked an hour after the end of the hold at the
   * earliest. So an attempt marked after the end of its order's hold may still be confirmed, as
   * one not marked at all.
   *
   * An order paid or settled by one attempt may have another whose payment its provider can still
   * take, a session left open or a transfer booked later: such an attempt nobody confirmed keeps
   * the account for LATE_CONFIRMATION_HOURS from its start, whatever its order's status, as its
   * order keeps no hold to count from. A refused one keeps nothing, and tells itself by a mark
   * not later than ASK_AGAIN_AFTER_HOLD_MS after its start; nor does one of another provider than
   * the account's, which is never confirmed with it. The lock on the tenant's provider account is taken
   * first, alone, and an order with something to pay shares it while it is placed: one being
   * placed is waited for and counted, and one placed after waits for the change of the
   * credentials.
   */
  async paymentsUnderWay(now = new Date(), mode: ProviderAccountMode = 'live'): Promise<boolean> {
    const tx = this.context.tx()
    const tenantId = this.context.tenant().id
    await tx.execute(sql`select pg_advisory_xact_lock(${providerAccountLockKey(tenantId)}::bigint)`)
    const since = new Date(now.getTime() - LATE_CONFIRMATION_HOURS * 3_600_000)
    const confirmable = tx
      .select({ id: paymentAttempts.id })
      .from(paymentAttempts)
      .where(
        and(
          eq(paymentAttempts.tenantId, tenantId),
          eq(paymentAttempts.orderId, orders.id),
          isNull(paymentAttempts.confirmedAt),
          or(
            isNull(paymentAttempts.recheckedAt),
            gt(paymentAttempts.recheckedAt, orders.holdEndsAt),
          ),
        ),
      )
    const [order] = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.tenantId, tenantId),
          // A payment under way through the test account is a test order's, and the other way.
          eq(orders.test, mode === 'test'),
          or(
            eq(orders.status, 'awaiting-payment'),
            and(eq(orders.status, 'expired'), gt(orders.holdEndsAt, since), exists(confirmable)),
          ),
        ),
      )
      .limit(1)
    if (order) return true
    const [attempt] = await tx
      .select({ id: paymentAttempts.id })
      .from(paymentAttempts)
      .innerJoin(
        orders,
        and(eq(orders.id, paymentAttempts.orderId), eq(orders.tenantId, paymentAttempts.tenantId)),
      )
      .where(
        and(
          eq(paymentAttempts.tenantId, tenantId),
          eq(orders.test, mode === 'test'),
          // Confirmed only with an account of its own provider: of another one, never again.
          exists(
            tx
              .select({ provider: paymentProviderAccounts.provider })
              .from(paymentProviderAccounts)
              .where(
                and(this.own(mode), eq(paymentProviderAccounts.provider, paymentAttempts.provider)),
              ),
          ),
          isNull(paymentAttempts.confirmedAt),
          gt(paymentAttempts.createdAt, since),
          or(
            isNull(paymentAttempts.recheckedAt),
            gt(
              paymentAttempts.recheckedAt,
              sql`${paymentAttempts.createdAt} + ${ASKED_AGAIN_AFTER_START}`,
            ),
          ),
        ),
      )
      .limit(1)
    return attempt !== undefined
  }

  /** Removes the account with its credentials; answers whether there was one. */
  async remove(mode: ProviderAccountMode = 'live'): Promise<boolean> {
    const gone = await this.context
      .tx()
      .delete(paymentProviderAccounts)
      .where(this.own(mode))
      .returning({ tenantId: paymentProviderAccounts.tenantId })
    return gone.length > 0
  }

  /**
   * Gives the activation of the account in `mode` as confirmed at `at`, or takes it back with
   * null; the one change a stored account takes. Answers the account, or undefined with none.
   */
  async confirmActivation(
    at: Date | null,
    mode: ProviderAccountMode = 'live',
  ): Promise<StoredProviderAccount | undefined> {
    const [row] = await this.context
      .tx()
      .update(paymentProviderAccounts)
      .set({ activationConfirmedAt: at })
      .where(this.own(mode))
      .returning(columns)
    return row
  }

  async replace(
    account: {
      provider: PaymentProvider
      credentials: string
      readyAt: Date | null
      activationConfirmedAt: Date | null
    },
    mode: ProviderAccountMode = 'live',
  ): Promise<StoredProviderAccount> {
    await this.remove(mode)
    const [row] = await this.context
      .tx()
      .insert(paymentProviderAccounts)
      .values({ tenantId: this.context.tenant().id, mode, ...account })
      .returning(columns)
    return row!
  }
}
