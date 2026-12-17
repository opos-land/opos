import { describe, expect, it } from 'vitest'
import { paymentUnderReview } from './payment-under-review'

const at = (minute: number) => new Date(Date.UTC(2026, 11, 17, 10, minute))
const attempt = (
  id: string,
  confirmedAt: Date | null,
  moneyWith: 'convention' | 'buyer' | null,
) => ({ id, confirmedAt, moneyWith })

describe('paymentUnderReview', () => {
  it('is the payment confirmed first, whose money is with the convention', () => {
    // Started in another order than confirmed: the attempts come the first started first.
    const attempts = [
      attempt('started', null, null),
      attempt('not-needed', at(5), 'buyer'),
      attempt('review', at(1), 'convention'),
    ]

    expect(paymentUnderReview(attempts)?.id).toBe('review')
  })

  it('is not a payment kept after it, where the provider could not refuse that one', () => {
    const [review, kept] = [
      attempt('review', at(2), 'convention'),
      attempt('kept', at(7), 'convention'),
    ]

    // Whichever of the two was started first.
    expect(paymentUnderReview([review, kept])?.id).toBe('review')
    expect(paymentUnderReview([kept, review])?.id).toBe('review')
  })

  it('is never a payment whose money stays with the buyer', () => {
    const attempts = [attempt('refused', at(1), 'buyer'), attempt('review', at(3), 'convention')]

    expect(paymentUnderReview(attempts)?.id).toBe('review')
  })

  it('is none while no payment was confirmed', () => {
    expect(paymentUnderReview([attempt('started', null, null)])).toBeUndefined()
    expect(paymentUnderReview([])).toBeUndefined()
  })
})
