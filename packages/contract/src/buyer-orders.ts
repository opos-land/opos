import { z } from 'zod'
import { ORDER_STATUSES, orderSellerSchema } from './checkout'
import { publicRoute, tenantRoute, timestamp } from './common'

// What a buyer does with an order once it is placed (docs/specs/0009-buyer-self-service.md).

/**
 * The token of an order link, as its email carries it. It travels in the body of a request,
 * never in a path or a query of the API, so no access log holds it.
 */
export const orderLinkTokenSchema = z.string().min(20).max(200)

const linkedLineSchema = z.object({
  /** A discount is a line of its own: what a code took off, below zero. */
  kind: z.enum(['ticket', 'add_on', 'merchandise', 'discount']),
  name: z.string(),
  /** The labels of a variant's values, in the order of its item's axes. */
  variant: z.array(z.string()),
  quantity: z.number().int().positive(),
  amountMinor: z.number().int(),
  /**
   * When the line was handed out at the edition: entry for a ticket, the thing itself for an
   * add-on or merchandise. Null while it was not, for a discount, and wherever the order shows no
   * hand-out (docs/specs/0025-account-orders-across-conventions.md, Q3-Q6). Who handed it out is
   * never told.
   */
  handedOutAt: timestamp.nullable(),
})

/**
 * An order as its link opens it (K2): its lines, its status, the QR code while it is paid, and
 * the edition's pick-up information. It carries nothing of the buyer or the ticket holder: the
 * link is all its reader proved.
 */
export const linkedOrderSchema = z.object({
  number: z.string(),
  status: z.enum(ORDER_STATUSES),
  /** A test order, placed while its shop tested (docs/specs/0023-test-a-shop-with-a-test-account.md, O4). */
  test: z.boolean(),
  placedAt: timestamp,
  convention: z.object({ slug: z.string(), name: z.string(), timezone: z.string() }),
  edition: z.object({
    slug: z.string(),
    name: z.string(),
    startsAt: timestamp,
    endsAt: timestamp,
  }),
  lines: z.array(linkedLineSchema),
  totalMinor: z.number().int(),
  currency: z.string(),
  /** The QR code the order carries, as text; null for an order that is not paid. */
  qrCode: z.string().nullable(),
  /** Where and when merchandise is handed over, when the edition says. */
  pickupInformation: z.string().nullable(),
  /** The order's seller; null for a test order and while the seller's details are incomplete. */
  seller: orderSellerSchema.nullable(),
})

export type LinkedOrder = z.infer<typeof linkedOrderSchema>

/** What a link opens: its order, or for an expired one only that it expired (K4). */
export const openedOrderLinkSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('valid'), order: linkedOrderSchema }),
  z.object({ state: z.literal('expired') }),
])

export type OpenedOrderLink = z.infer<typeof openedOrderLinkSchema>

const token = z.object({ body: z.strictObject({ token: orderLinkTokenSchema }) })

export const orderLinksContract = {
  open: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/order-links/open',
      summary:
        'The order an order link opens, by the token in the body: its lines, status, QR code and pick-up information; for an expired link only that it expired; an unknown or ended link is not found; no sign-in',
    })
    .input(token)
    .output(openedOrderLinkSchema),
  renew: publicRoute
    .meta({ portal: true })
    .route({
      method: 'POST',
      path: '/public/order-links/renew',
      successStatus: 204,
      summary:
        "Send a fresh order link to the order's email for an expired link, at most once an hour for an order; answers alike for any token; no sign-in",
    })
    .input(token),
}

/**
 * What "Buy more" would add to (B1, B3): the ticket of the QR code the order carries, and what
 * the orders on that code hold, an order of the same checkout still awaiting payment among them.
 */
export const boughtSchema = z.object({
  /** The ticket type of the ticket on the code, or null for merchandise alone. */
  ticketTypeId: z.uuid().nullable(),
  /** The add-ons already bought: one is taken once. */
  addOnIds: z.array(z.uuid()),
  /** The merchandise items already ordered, which may be ordered again. */
  itemIds: z.array(z.uuid()),
})

export type Bought = z.infer<typeof boughtSchema>

/** An order of the signed-in account in a convention, as the convention's page lists it (U1-U3). */
export const myOrderSchema = z.object({
  id: z.uuid(),
  number: z.string(),
  status: z.enum(ORDER_STATUSES),
  /** A test order, placed while its shop tested (docs/specs/0023-test-a-shop-with-a-test-account.md, O4). */
  test: z.boolean(),
  placedAt: timestamp,
  /** When the hold of an order awaiting payment ends: "Pay now" starts only within it. */
  holdEndsAt: timestamp.nullable(),
  /**
   * Whether "Pay now" would start a payment attempt now: the order awaits payment within its
   * hold, by the shop's own clock. The list offers it by this, never by the clock of its device.
   */
  payable: z.boolean(),
  /** The ticket holder, by whom a buyer tells their orders apart. */
  holderName: z.string(),
  edition: z.object({ id: z.uuid(), slug: z.string(), name: z.string() }),
  lines: z.array(linkedLineSchema),
  totalMinor: z.number().int(),
  currency: z.string(),
  /**
   * Null for an order that is not paid, and for one an org moved to another address: nothing is
   * added to it.
   */
  bought: boughtSchema.nullable(),
  /**
   * The QR code the order carries, as text, while it is paid and its email is the account's: an
   * order an org moved to another address has passed to another person with its code.
   */
  qrCode: z.string().nullable(),
  /**
   * Where and when the edition hands merchandise over, while an item of the order is still to
   * pick up; null otherwise, and when the edition says nothing.
   */
  pickupInformation: z.string().nullable(),
  /** The order's seller; null for a test order and while the seller's details are incomplete. */
  seller: orderSellerSchema.nullable(),
})

export type MyOrder = z.infer<typeof myOrderSchema>

export const myOrdersContract = {
  list: tenantRoute
    .meta({ portal: true })
    .route({
      method: 'GET',
      path: '/orders/mine',
      summary:
        "The signed-in account's own orders in the convention, the newest first; any signed-in account",
    })
    .output(z.array(myOrderSchema)),
}
