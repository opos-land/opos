import { type MoneyWith } from '../payments/provider'

/** What an attempt holds of its confirmation. */
interface Confirmed {
  confirmedAt: Date | null
  moneyWith: MoneyWith | null
}

/**
 * Of an order's attempts, the one whose payment sent the order to review: the first confirmed
 * whose money is with the convention. That payment was taken; every payment confirmed after it
 * found the order no longer awaiting payment, and was refused, or kept where its provider could
 * not refuse it (docs/specs/0004-checkout-and-orders.md, Y10). Undefined while none was taken.
 */
export function paymentUnderReview<T extends Confirmed>(attempts: readonly T[]): T | undefined {
  let first: T | undefined
  for (const attempt of attempts) {
    if (attempt.confirmedAt === null || attempt.moneyWith !== 'convention') continue
    if (!first?.confirmedAt || attempt.confirmedAt < first.confirmedAt) first = attempt
  }
  return first
}
