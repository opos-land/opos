import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { type OrderStatus } from '@opos/contract'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { OrderStatusBadge } from './order-status'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const mark = (status: OrderStatus, name: string) => {
  render(
    <I18nProvider i18n={i18n}>
      <OrderStatusBadge status={status} />
    </I18nProvider>,
  )
  return screen.getByText(name)
}

describe('OrderStatusBadge', () => {
  it('names the status of an order', () => {
    expect(mark('paid', 'Paid')).toBeTruthy()
    expect(mark('needs-review', 'Needs review')).toBeTruthy()
  })

  // How loud each status is: the one that waits for an org is the only one in the second color.
  it('fills the status that waits for an org with the second color, and no other', () => {
    expect(mark('needs-review', 'Needs review').classList.contains('bg-highlight')).toBe(true)
    for (const [status, name] of [
      ['paid', 'Paid'],
      ['awaiting-payment', 'Awaiting payment'],
      ['expired', 'Expired'],
      ['declined', 'Declined'],
    ] as const) {
      expect(mark(status, name).classList.contains('bg-highlight')).toBe(false)
    }
  })

  it('outlines an order that waits for its payment, and dims one that is over', () => {
    const waiting = mark('awaiting-payment', 'Awaiting payment')
    expect(waiting.getAttribute('data-variant')).toBe('outline')
    expect(waiting.classList.contains('border-input')).toBe(true)
    expect(waiting.classList.contains('text-muted-foreground')).toBe(false)

    const over = mark('expired', 'Expired')
    expect(over.getAttribute('data-variant')).toBe('outline')
    expect(over.classList.contains('text-muted-foreground')).toBe(true)
  })

  it('fills a paid order with the quiet surface, however it was paid', () => {
    expect(mark('paid', 'Paid').getAttribute('data-variant')).toBe('secondary')
    expect(mark('paid-manual', 'Paid - manual').getAttribute('data-variant')).toBe('secondary')
  })
})
