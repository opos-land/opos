import { Injectable } from '@nestjs/common'
import { fakeProviderAttempts, paymentAttempts } from '@opos/db'
import { eq } from 'drizzle-orm'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { type FakeAttemptStore } from './fake-provider'
import { type ReportedPayment, type StartRequest } from './provider'

/**
 * What the fake provider keeps of the attempts it started, in the database, so that every process
 * of the API answers its pay page and its state
 * (docs/adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md). An attempt is found
 * across tenants by its identifier alone, as a provider's notification finds it, and read and
 * written in a short transaction of its own tenant.
 */
@Injectable()
export class FakeAttempts implements FakeAttemptStore {
  constructor(
    private readonly global: GlobalDbService,
    private readonly context: TenantContextService,
  ) {}

  private async inTenantOf<T>(attemptId: string, act: () => Promise<T>): Promise<T | undefined> {
    const found = await this.global.paymentAttempt(attemptId)
    if (!found) return undefined
    return this.context.withTenant(found.tenantId, act)
  }

  async save({ request, account }: { request: StartRequest; account: string }) {
    await this.inTenantOf(request.id, async () => {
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
          request: request as unknown as Record<string, unknown>,
        })
        .onConflictDoNothing()
    })
  }

  async find(attemptId: string) {
    return this.inTenantOf(attemptId, async () => {
      const [row] = await this.context
        .tx()
        .select({
          request: fakeProviderAttempts.request,
          account: fakeProviderAttempts.account,
          payment: fakeProviderAttempts.payment,
        })
        .from(fakeProviderAttempts)
        .where(eq(fakeProviderAttempts.attemptId, attemptId))
      return (
        row && {
          request: row.request as unknown as StartRequest,
          account: row.account,
          payment: row.payment as unknown as ReportedPayment | null,
        }
      )
    })
  }

  async setPayment(attemptId: string, payment: ReportedPayment | null) {
    await this.inTenantOf(attemptId, () =>
      this.context
        .tx()
        .update(fakeProviderAttempts)
        .set({ payment: payment as unknown as Record<string, unknown> | null })
        .where(eq(fakeProviderAttempts.attemptId, attemptId)),
    )
  }
}
