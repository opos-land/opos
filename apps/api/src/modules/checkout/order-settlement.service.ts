import { randomUUID } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import { orderQrCodeOf, seal, sealingKey } from '@opos/db/sealed'
import { inOrder } from '../../common/database/in-order'
import { ENV, type Env } from '../../config/env'
import { hashOf, qrCode } from './codes'
import { OrdersRepository } from './orders.repository'

/**
 * What follows from an order being paid (docs/specs/0004-checkout-and-orders.md, Y5, A2, A5): it
 * gets its one QR code, or joins the one of the order it adds to, it is attached to the account whose confirmed email it was paid under,
 * and its confirmation is queued. It runs in the transaction that made the order paid. An order
 * of a free ticket is the account's that placed it and no other's: it was attached when it was
 * placed, and one whose account is gone stays on none, so that no account takes a free ticket
 * it did not order (docs/PRODUCT.md, Checkout and orders).
 */
@Injectable()
export class OrderSettlement {
  private readonly key: Buffer

  constructor(
    private readonly orders: OrdersRepository,
    @Inject(ENV) env: Pick<Env, 'PAYMENT_CREDENTIALS_KEY'>,
  ) {
    // The key that seals what the API alone opens; each value is sealed for its own row.
    this.key = sealingKey(env.PAYMENT_CREDENTIALS_KEY)
  }

  async paid(order: {
    tenantId: string
    editionId: string
    orderId: string
    email: string
    freeTicket: boolean
  }) {
    const { email, freeTicket, ...of } = order
    // What was bought with "Buy more" joins the QR code of the order it adds to; any other
    // order, and one whose first order was canceled meanwhile, gets a code of its own. A
    // visitor's order under the confirmed email of an account is that account's from now on;
    // one placed signed in is attached already. Both are read together, and what they decide is
    // written together with the confirmation.
    const [shared, owner] = await inOrder(
      this.orders.codeToJoin(of),
      freeTicket ? undefined : this.orders.accountOf(email),
    )
    await inOrder(
      shared ? this.orders.joinQrCode(of, shared) : this.issueQrCode(of),
      owner ? this.orders.attach(of, owner) : undefined,
      this.orders.queueEmail(of, 'order-confirmation', email),
    )
  }

  /**
   * A new QR code for the order to carry, stored by its hash and sealed for its own row: the one
   * a paid order gets, and the one that replaces it when an org changes the order's email.
   */
  async issueQrCode(of: { tenantId: string; editionId: string; orderId: string }) {
    const id = randomUUID()
    const code = qrCode()
    await this.orders.addQrCode(of, {
      id,
      codeHash: hashOf(code),
      code: seal(this.key, code, orderQrCodeOf(of.tenantId, id)),
    })
  }
}
