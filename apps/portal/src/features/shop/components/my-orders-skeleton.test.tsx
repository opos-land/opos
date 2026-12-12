import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { EditionOrdersSkeleton, OrderRowsSkeleton } from './my-orders-skeleton'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const hiddenAndSilent = (container: HTMLElement) => {
  expect(screen.queryByRole('status')).toBeNull()
  for (const block of container.querySelectorAll('[data-slot^=skeleton-]')) {
    expect(block.closest('[aria-hidden=true]')).not.toBeNull()
  }
}

// docs/adr/0156-show-a-wait-as-a-skeleton-of-what-comes.md: a wait shows what comes, where it
// will stand.
describe('the shapes of an account’s orders while they are read', () => {
  it('draw the rows of a list, each with its number and status, its day and its total', () => {
    const { container } = renderWithProviders(<OrderRowsSkeleton />)

    const rows = container.querySelectorAll('[data-slot=skeleton-order]')
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row.querySelectorAll('[data-slot=skeleton]')).toHaveLength(4)
    hiddenAndSilent(container)
  })

  it('draw the groups of editions, each a tab and a card of rows', () => {
    const { container } = renderWithProviders(<EditionOrdersSkeleton />)

    const groups = container.querySelectorAll('[data-slot=skeleton-order-group]')
    expect(groups).toHaveLength(2)
    for (const group of groups) {
      expect(group.querySelector('.index-tab')).not.toBeNull()
      expect(group.querySelector('.index-card [data-slot=skeleton-order]')).not.toBeNull()
    }
    hiddenAndSilent(container)
  })
})
