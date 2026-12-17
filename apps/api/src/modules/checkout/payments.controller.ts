import { Controller, HttpCode, Logger, Param, Post, Req } from '@nestjs/common'
import { SkipThrottle } from '@nestjs/throttler'
import { contract, type PaymentProvider, RESULT_TOKEN_HEADER } from '@opos/contract'
import { Implement, implement } from '@orpc/nest'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { inOrder } from '../../common/database/in-order'
import { notFound, suspendedAsNotFound, suspendedAsReason } from '../../common/errors/api-error'
import { RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { CredentialsVault, PaymentProviders } from '../payments/payment-providers'
import {
  type AttemptOf,
  type Credentials,
  type Delivery,
  type Failure,
  type Notification,
} from '../payments/provider'
import { PublicConvention } from '../public/public-convention'
import { providerUnavailable } from '../shop/shop.errors'
import { PaymentAttempts } from './payment-attempts.service'
import { attemptOf, PaymentConfirmations } from './payment-confirmations.service'
import { FAILABLE, modeOf, PaymentsRepository } from './payments.repository'

/** A failure to ask of the provider's payment, outside the transaction its notification was read in. */
interface FailureToAsk {
  provider: PaymentProvider
  credentials: Credentials
  attempt: AttemptOf
  providerReference: string
  told: Failure
}

/**
 * A notification read in its tenant's transaction, with the failure still to ask of its provider;
 * or why it was not taken.
 */
type Taken = string | { read: Notification; ask?: FailureToAsk }

/**
 * Why a notification of a suspended convention's attempt is not taken: a suspended tenant takes no
 * payment, and its attempt answers as one this API does not hold.
 */
const suspended = suspendedAsReason('the convention of its attempt is suspended')

/** A request to the one address of a provider's notifications, with the bytes it came with. */
interface NotificationRequest {
  headers: Record<string, string | string[] | undefined>
  body?: unknown
  rawBody?: Buffer
}

/**
 * Paying for an order, without sign-in (docs/specs/0004-checkout-and-orders.md): the result page
 * and the start of an attempt, which open with the order's result token, and what a provider
 * tells the API of an attempt. No handler here runs in a transaction of its own: each opens its
 * tenant's, and asks a provider between them.
 */
@Controller()
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name)

  constructor(
    private readonly convention: PublicConvention,
    private readonly attempts: PaymentAttempts,
    private readonly confirmations: PaymentConfirmations,
    private readonly payments: PaymentsRepository,
    private readonly providers: PaymentProviders,
    private readonly vault: CredentialsVault,
    private readonly global: GlobalDbService,
    private readonly limiter: RouteRateLimiter,
    private readonly context: TenantContextService,
  ) {}

  @Implement(contract.public.orderResult)
  orderResult() {
    return implement(contract.public.orderResult).handler(async ({ input }) => {
      const tenant = await this.convention.tenant(input.params.slug)
      return this.attempts
        .result(tenant, input.params.orderId, input.headers[RESULT_TOKEN_HEADER])
        .catch(suspendedAsNotFound('order'))
    })
  }

  @Implement(contract.public.startPaymentAttempt)
  startPaymentAttempt() {
    return implement(contract.public.startPaymentAttempt).handler(async ({ input }) => {
      await this.limiter.consume('paymentAttempts', `ip:${this.context.clientAddress()}`)
      const tenant = await this.convention.tenant(input.params.slug)
      return this.attempts
        .start(
          tenant,
          input.params.orderId,
          { token: input.headers[RESULT_TOKEN_HEADER] },
          input.headers['accept-language'],
        )
        .catch(suspendedAsNotFound('order'))
    })
  }

  @Implement(contract.payments.notification)
  @SkipThrottle()
  notification() {
    return implement(contract.payments.notification).handler(({ input }) =>
      this.take(input.params, input.body, false),
    )
  }

  @Implement(contract.payments.additionalNotification)
  @SkipThrottle()
  additionalNotification() {
    return implement(contract.payments.additionalNotification).handler(({ input }) =>
      this.take(input.params, input.body, true),
    )
  }

  /**
   * What a provider that sends every notification of an account to one address tells the API
   * (docs/specs/0032-stripe.md, Notifications). Outside the oRPC contract, as the send-email hook
   * is: the signature is judged over the bytes as they came, which only the request keeps. The
   * provider's module reads the attempt the body names before anything is judged, and from there
   * it is taken as at the attempt's own address. One this API does not take changes nothing and
   * is answered well, so that the provider neither repeats it nor stops sending: it may name no
   * attempt, one of another environment or of a suspended convention, or be another endpoint's
   * of the same account, signed with that endpoint's secret.
   */
  @Post('payments/:provider/notifications')
  @HttpCode(200)
  @SkipThrottle()
  async accountNotification(
    @Param('provider') provider: string,
    @Req() req: NotificationRequest,
  ): Promise<Record<string, never>> {
    await this.limiter.consume('providerNotifications', `ip:${this.context.clientAddress()}`)
    if (!this.providers.notifiesPerAccount(provider)) throw notFound('address')
    const attemptId = this.providers.addressed(provider, req.body)
    // Nothing of a body no signature was judged for is logged: the reason alone.
    const why =
      attemptId === undefined
        ? 'it names no attempt'
        : await this.taken({ provider, attemptId }, req.body, false, {
            raw: req.rawBody,
            headers: req.headers,
          })
    if (why !== undefined) {
      this.logger.warn(
        `POST /payments/${provider}/notifications: The notification was not taken: ${why}`,
      )
    }
    return {}
  }

  /**
   * Takes what a provider tells of an attempt. The address names the attempt alone, so its tenant
   * comes from one cross-tenant lookup that answers nothing else; nothing counts before the
   * signature holds, which the module judges with the credentials of the tenant's own account.
   * An attempt that is not there, another provider's, a suspended convention's and a notification
   * whose signature does not hold all answer as an unknown address, and change nothing.
   *
   * Its routes skip the default rate limit, which the few addresses a provider tells every
   * convention's payments from would run into when a sale opens, and count here against the
   * client address under a limit of their own.
   */
  private async take(
    address: { provider: string; attemptId: string },
    body: unknown,
    additional: boolean,
  ) {
    await this.limiter.consume('providerNotifications', `ip:${this.context.clientAddress()}`)
    if ((await this.taken(address, body, additional)) !== undefined) throw notFound('address')
    return {}
  }

  /**
   * Takes a notification already counted against the limit of its client address. Answers why
   * it was not taken, a suspended convention's attempt among the reasons, or nothing once it was.
   */
  private async taken(
    address: { provider: string; attemptId: string },
    body: unknown,
    additional: boolean,
    delivery?: Delivery,
  ): Promise<string | undefined> {
    const unknown = 'no attempt of this API has its identifier'
    const found = await this.global.paymentAttempt(address.attemptId)
    if (!found || found.provider !== address.provider) return unknown
    const { tenantId } = found
    const taken = await this.context
      .withTenant(tenantId, async (): Promise<Taken> => {
        // The attempt, its order and the account the order is paid into are read together, by
        // the attempt's identifier, which the cross-tenant lookup found a valid one. The test
        // account judges a test order's notifications, the real one any other's.
        const named = this.payments.ofAttempt(tenantId, address.attemptId)
        const [attempt, order, account] = await inOrder(
          this.payments.attempt(tenantId, address.attemptId),
          this.payments.orderOf(tenantId, named),
          this.payments.providerAccountOf(tenantId, named),
        )
        if (!attempt || !order) return unknown
        if (account?.provider !== attempt.provider) {
          return 'the convention of its attempt no longer has an account of its provider'
        }
        let credentials: Credentials
        try {
          credentials = this.vault.open(
            { tenantId, provider: account.provider, mode: modeOf(order) },
            account.credentials,
          )
        } catch {
          // Credentials this API cannot open judge no signature, as after its key was replaced by
          // mistake: the provider is answered with a failure, so that it repeats the notification
          // once they open again (docs/specs/0032-stripe.md, N5).
          throw providerUnavailable(
            'the credentials of the account of its attempt cannot be opened',
          )
        }
        const read = this.providers.read(
          attempt.provider,
          credentials,
          attemptOf(order, attempt),
          body,
          additional,
          delivery,
        )
        if (!read) {
          return 'its signature does not hold under the account of its attempt, or it is not of its attempt'
        }
        if (read.kind !== 'failure') return { read }
        const told = { reason: read.reason, code: read.code, message: read.message }
        if (read.providerReference === undefined) {
          await this.payments.fail(attempt.id, told)
          return { read }
        }
        // An attempt confirmed or ended records no failure: its provider is not asked.
        if (!(FAILABLE as readonly string[]).includes(attempt.status)) return { read }
        const ask = {
          provider: attempt.provider,
          credentials,
          attempt: attemptOf(order, attempt),
          providerReference: read.providerReference,
          told,
        }
        return { read, ask }
      })
      .catch(suspended)
    if (typeof taken === 'string') return taken
    const notification = taken.read
    if (taken.ask) {
      const skipped = await this.failed(tenantId, address.attemptId, taken.ask)
      if (skipped) return skipped
    }
    if (notification.kind !== 'payment') return undefined
    return this.confirmations
      .take(tenantId, address.attemptId, notification.payment)
      .then(() => undefined, suspended)
  }

  /**
   * Records a failure its provider's payment may tell better than its notification: asked outside
   * every transaction, and written in the tenant's own. A payment that moved on since records none.
   * The notification's reading stands where the provider adds nothing, and for now where it does
   * not answer, which is then refused for the provider to repeat it: on an attempt that holds no
   * failure yet, so that it never puts an older wording over the reason a payment gave
   * (docs/adr/0186-read-a-stripe-failures-reason-from-the-payment.md). A convention suspended
   * meanwhile records none: answers why, as for a notification not taken.
   */
  private async failed(
    tenantId: string,
    attemptId: string,
    ask: FailureToAsk,
  ): Promise<string | undefined> {
    const answer = await this.providers.failure(
      ask.provider,
      ask.credentials,
      ask.attempt,
      ask.providerReference,
    )
    if (answer.outcome === 'moved-on') return undefined
    const failure = answer.outcome === 'failed' ? answer.failure : ask.told
    const over = answer.outcome === 'unavailable' ? (['started'] as const) : FAILABLE
    const skipped = await this.context
      .withTenant(tenantId, () => this.payments.fail(attemptId, failure, over))
      .then(() => undefined, suspended)
    if (skipped) return skipped
    if (answer.outcome === 'unavailable') throw providerUnavailable(answer.reason)
    return undefined
  }
}
