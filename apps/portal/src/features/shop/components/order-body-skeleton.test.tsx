import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { OrderBodySkeleton } from './order-body-skeleton'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

// docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md: a wait shows what comes, where it
// will stand, and what the page knows before its data for real.
describe('the shape of an order while it is read', () => {
  it('names its details and its lines for real, with blocks for what they hold', () => {
    const { container } = renderWithProviders(<OrderBodySkeleton />)

    expect(screen.getByText('Status').tagName).toBe('DT')
    expect(screen.getByText('Placed').tagName).toBe('DT')
    const lines = screen.getByRole('heading', { name: 'What the order holds', level: 2 })
    expect(lines.closest('section')?.querySelectorAll('[data-slot=skeleton-line]')).toHaveLength(3)
    expect(container.querySelector('[data-slot=skeleton-qr]')?.className).toContain('size-60')
    // Whom an order is for is told on the account's own page alone, and not always.
    expect(container.querySelector('[data-slot=skeleton-holder]')).toBeNull()
  })

  it('keeps a row for whom the order is for, where the page tells it', () => {
    const { container } = renderWithProviders(<OrderBodySkeleton holder />)

    expect(container.querySelector('[data-slot=skeleton-holder]')).not.toBeNull()
  })

  it('hides its blocks and announces nothing of its own', () => {
    const { container } = renderWithProviders(<OrderBodySkeleton holder />)

    expect(screen.queryByRole('status')).toBeNull()
    for (const block of container.querySelectorAll('[data-slot^=skeleton-]')) {
      expect(block.closest('[aria-hidden=true]')).not.toBeNull()
    }
  })
})
