import { ApiError } from '../../common/errors/api-error'

/**
 * A correction is made on a "Paid" or a "Paid - manual" order, and a manual order has no email to
 * change (docs/specs/0006-order-management.md, C6).
 */
export const notCorrectable = () =>
  new ApiError(409, 'order.not-correctable', 'The order cannot be corrected as it stands')

/** An org cancels a "Paid" or a "Paid - manual" order, and no other (X1). */
export const notCancelable = () =>
  new ApiError(409, 'order.not-cancelable', 'Only a paid order is canceled')

/** An org settles an order in "Needs review", and no other (R2, R4). */
export const notInReview = () =>
  new ApiError(409, 'order.not-in-review', 'The order does not need review')

/**
 * An order in review whose ticket was free holds nothing, and its account took another free
 * ticket of the edition meanwhile: an account holds one (docs/PRODUCT.md, Checkout and orders).
 */
export const freeTicketTaken = () =>
  new ApiError(
    409,
    'order.free-ticket-taken',
    'The account of the order holds another free ticket of the edition',
  )

/** Only a paid order has a confirmation to resend, and something to hand out (S1, H1). */
export const notPaid = () => new ApiError(409, 'order.not-paid', 'The order is not paid')

/**
 * A test order admits nobody: nothing of it is handed out
 * (docs/specs/0023-test-a-shop-with-a-test-account.md, O5).
 */
export const testOrder = () =>
  new ApiError(409, 'order.test', 'The order is a test order, which admits nobody')

/**
 * The line was handed out already: when, and by which scanner, or by none for a mark an org made
 * on the order's page.
 */
export const alreadyHandedOut = (lineId: string, handedOutAt: Date, scanner?: string | null) =>
  new ApiError(409, 'scan.already-handed-out', 'The line was already handed out', {
    lineId,
    handedOutAt: handedOutAt.toISOString(),
    ...(scanner && { scanner }),
  })

/** The production numbers are read once the pre-order deadline has passed (S2). */
export const beforeDeadline = (deadline: Date) =>
  new ApiError(409, 'production.before-deadline', 'The pre-order deadline has not passed', {
    deadline: deadline.toISOString(),
  })
