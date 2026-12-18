import { Inject, Injectable } from '@nestjs/common'
import { type OpenedOrderLink } from '@opos/contract'
import { open, orderQrCodeOf, sealingKey } from '@opos/db/sealed'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { GlobalDbService } from '../../common/database/global-db.service'
import { inOrder } from '../../common/database/in-order'
import { ApiError, notFound, suspendedAsNotFound } from '../../common/errors/api-error'
import { RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { ENV, type Env } from '../../config/env'
import { hashOf } from '../checkout/codes'
import { OrderSellers } from '../checkout/order-sellers.service'
import { type OrdersNamed, OrdersRepository } from '../checkout/orders.repository'
import { OrderLinksRepository, type OrderOfLink, type SealedQrCode } from './order-links.repository'

/** A fresh link is sent for an order at most this often, however often it is asked for. */
export const FRESH_LINK_EVERY_MS = 60 * 60_000

/** Whether a link was refused because its token opens nothing: the answer of `open` to it. */
export const opensNothing = (error: unknown) =>
  error instanceof ApiError && error.code === 'request.not-found'

/**
 * The order link (docs/specs/0009-buyer-self-service.md, K1-K5): an emailed link that opens one
 * order without a sign-in. A token names no tenant: the link is found across tenants by the hash
 * of its token, which answers its tenant alone, and everything else is read in that tenant's own
 * transaction.
 */
@Injectable()
export class OrderLinks {
  private readonly key: Buffer

  constructor(
    private readonly global: GlobalDbService,
    private readonly links: OrderLinksRepository,
    private readonly orders: OrdersRepository,
    private readonly context: TenantContextService,
    private readonly limiter: RouteRateLimiter,
    private readonly sellers: OrderSellers,
    @Inject(ENV) env: Pick<Env, 'PAYMENT_CREDENTIALS_KEY'>,
  ) {
    // The key that seals what the API alone opens; a QR code is sealed for its own row.
    this.key = sealingKey(env.PAYMENT_CREDENTIALS_KEY)
  }

  /**
   * The link a token names with its order, in its tenant's transaction; undefined for a token
   * nobody made, a link a changed email ended, a suspended convention and an edition taken back.
   * What `beside` reads is sent with the link, by the hash of the token alone, and handed to
   * `then` only for a link that is found: of any other it is thrown away.
   */
  private async found<T, Beside = undefined>(
    token: string,
    then: (order: OrderOfLink, expired: boolean, beside: Beside) => Promise<T>,
    now: Date,
    {
      lock = false,
      beside,
    }: { lock?: boolean; beside?: (tenantId: string, named: OrdersNamed) => Promise<Beside> } = {},
  ): Promise<T | undefined> {
    const tokenHash = hashOf(token)
    const tenantId = await this.global.orderLinkTenant(tokenHash)
    if (!tenantId) return undefined
    return this.context.withTenant(tenantId, async () => {
      const [link, read] = await inOrder(
        this.links.opened(tenantId, tokenHash, lock),
        beside?.(tenantId, this.links.ofLink(tenantId, tokenHash)),
      )
      if (!link) return undefined
      return then(link.order, link.expiresAt.getTime() <= now.getTime(), read as Beside)
    })
  }

  /**
   * What the page of an order shows beside the order itself, of each order named: its lines,
   * the QR code it carries, sealed, of each order `carrying` names, and where its edition hands
   * merchandise over. Sent together.
   */
  shown(tenantId: string, named: OrdersNamed, carrying = named) {
    return inOrder(
      this.links.linesOf(tenantId, named),
      this.links.qrCodesOf(tenantId, carrying),
      this.links.pickupOf(tenantId, named),
    )
  }

  /** What an order link's page shows beside its order, with its seller, sent with the link. */
  private opening(tenantId: string, named: OrdersNamed) {
    return inOrder(this.shown(tenantId, named), this.sellers.ofOrders(tenantId, named))
  }

  /**
   * A QR code opened from its seal, as its text; null for an order that carries none. Its
   * caller decides who may see it.
   */
  unsealed(tenantId: string, sealed: SealedQrCode | undefined): string | null {
    return sealed ? open(this.key, sealed.code, orderQrCodeOf(tenantId, sealed.id)) : null
  }

  /**
   * What the link opens: its order, or for an expired link only that it expired. A token that
   * finds its order is counted here against itself, by its hash, from whatever address it comes;
   * one that finds nothing is refused as `opensNothing` tells, for the route to count.
   */
  async open(token: string, now = new Date()): Promise<OpenedOrderLink> {
    const opened = await this.found<OpenedOrderLink, Awaited<ReturnType<OrderLinks['opening']>>>(
      token,
      async (order, expired, [[lines, qrCodes, pickup], sellerOf]) => {
        await this.limiter.consume('orderLinkOpensOfLink', `link:${hashOf(token)}`)
        if (expired) return { state: 'expired' }
        const { id, tenantId, editionId } = order
        // The code and the hand-outs are shown while the order is paid: a canceled one is
        // refused at the gate.
        const paid = order.status === 'paid'
        const mine = lines.get(id) ?? []
        return {
          state: 'valid',
          order: {
            number: order.number,
            status: order.status,
            test: order.test,
            placedAt: order.placedAt,
            convention: order.convention,
            edition: order.edition,
            totalMinor: order.totalMinor,
            currency: order.currency,
            lines: paid ? mine : mine.map((line) => ({ ...line, handedOutAt: null })),
            qrCode: paid ? this.unsealed(tenantId, qrCodes.get(id)) : null,
            pickupInformation: pickup.get(editionId) ?? null,
            seller: sellerOf(order),
          },
        }
      },
      now,
      { beside: (tenantId, named) => this.opening(tenantId, named) },
    ).catch(suspendedAsNotFound('order link'))
    if (!opened) throw notFound('order link')
    return opened
  }

  /**
   * Queues a fresh link to the order's email for an expired link, at most once an hour for an
   * order. It answers nothing, so that asking tells nothing of a token: whether it was ever a
   * link, still opens or was ended.
   */
  async renew(token: string, now = new Date()): Promise<void> {
    await this.found(
      token,
      async (order, expired) => {
        if (!expired || order.email === null) return
        const since = new Date(now.getTime() - FRESH_LINK_EVERY_MS)
        if (await this.links.linkQueuedSince(order.tenantId, order.id, since)) return
        await this.orders.queueEmail(
          { tenantId: order.tenantId, editionId: order.editionId, orderId: order.id },
          'order-link',
          order.email,
        )
      },
      now,
      // Under the lock of the order's row: one fresh link an hour, however many ask at once.
      { lock: true },
    )
      .catch(suspendedAsNotFound('order link'))
      // A suspended convention answers as any token does.
      .catch(() => undefined)
  }
}
