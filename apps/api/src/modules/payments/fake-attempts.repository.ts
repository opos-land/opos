import { Inject, Injectable } from '@nestjs/common'
import { fakeProviderAttempts, orders, paymentAttempts } from '@opos/db'
import { open, seal, sealingKey } from '@opos/db/sealed'
import { eq } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { ENV, type Env } from '../../config/env'
import { type FakeAttemptStore } from './fake-provider'
import { type ReportedPayment, type StartRequest } from './provider'

/** What a sealed request is bound to: its own attempt, so that a value moved opens nothing. */
const requestOf = (tenantId: string, attemptId: string) =>
  `fake-provider-attempt:${tenantId}:${attemptId}`

/**
 * What the fake provider keeps of the attempts it started, in the database, so that every process
 * of the API answers its pay page and its state
 * (docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md). An attempt is found
 * across tenants by its identifier alone, as a provider's notification finds it, and read and
 * written in a short transaction of its own tenant. What it was asked carries the order's result
 * token, so it is kept sealed with the key of the provider credentials, never in clear
 * (docs/adr/0051-keep-an-orders-secrets-as-hashes-and-its-qr-code-sealed.md).
 */
@Injectable()
export class FakeAttempts implements FakeAttemptStore {
  private readonly key: Buffer

  constructor(
    private readonly global: GlobalDbService,
    private readonly context: TenantContextService,
    @Inject(ENV) env: Pick<Env, 'PAYMENT_CREDENTIALS_KEY'>,
  ) {
    this.key = sealingKey(env.PAYMENT_CREDENTIALS_KEY)
  }

  private async inTenantOf<T>(
    attemptId: string,
    act: (tenantId: string) => Promise<T>,
  ): Promise<T | undefined> {
    const found = await this.global.paymentAttempt(attemptId)
    if (!found) return undefined
    return this.context.withTenant(found.tenantId, () => act(found.tenantId))
  }

  async save({ request, account }: { request: StartRequest; account: string }) {
    await this.inTenantOf(request.id, async (tenantId) => {
      const tx = this.context.tx()
      const [attempt] = await tx
        .select({ tenantId: paymentAttempts.tenantId, editionId: paymentAttempts.editionId })
        .from(paymentAttempts)
        .where(eq(paymentAttempts.id, request.id))
      if (!attempt) return
      await tx
        .insert(fakeProviderAttempts)
        .values({
          attemptId: request.id,
          ...attempt,
          account,
          request: seal(this.key, JSON.stringify(request), requestOf(tenantId, request.id)),
        })
        .onConflictDoNothing()
    })
  }

  /** The attempt with whether its order is a test order, or undefined. */
  async find(attemptId: string) {
    return this.inTenantOf(attemptId, async (tenantId) => {
      const [row] = await this.context
        .tx()
        .select({
          request: fakeProviderAttempts.request,
          account: fakeProviderAttempts.account,
          payment: fakeProviderAttempts.payment,
          test: orders.test,
        })
        .from(fakeProviderAttempts)
        .innerJoin(paymentAttempts, eq(paymentAttempts.id, fakeProviderAttempts.attemptId))
        .innerJoin(orders, eq(orders.id, paymentAttempts.orderId))
        .where(eq(fakeProviderAttempts.attemptId, attemptId))
      return (
        row && {
          request: JSON.parse(
            open(this.key, row.request, requestOf(tenantId, attemptId)),
          ) as StartRequest,
          account: row.account,
          payment: row.payment as unknown as ReportedPayment | null,
          test: row.test,
        }
      )
    })
  }

  async setPayment(attemptId: string, payment: ReportedPayment) {
    await this.inTenantOf(attemptId, () =>
      this.context
        .tx()
        .update(fakeProviderAttempts)
        .set({ payment: payment as unknown as Record<string, unknown> })
        .where(eq(fakeProviderAttempts.attemptId, attemptId)),
    )
  }

  async refuse(attemptId: string) {
    await this.inTenantOf(attemptId, () =>
      this.context
        .tx()
        .update(fakeProviderAttempts)
        .set({ payment: null, refusedAt: new Date() })
        .where(eq(fakeProviderAttempts.attemptId, attemptId)),
    )
  }
}
