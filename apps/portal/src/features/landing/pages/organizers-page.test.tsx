import { i18n } from '@lingui/core'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { OrganizersPage } from './organizers-page'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const view = () => renderWithProviders(<OrganizersPage />)

const part = (name: string) => screen.getByRole('region', { name })

describe('OrganizersPage', () => {
  it('says what OPOS gives a convention, in its hero and in a card for each part', () => {
    view()

    const heading = screen.getByRole('heading', { name: 'Running a convention?', level: 1 })
    expect(
      within(heading.closest('header')!).getByText(
        'OPOS is free for conventions: your team runs its editions and ticket sales in one panel, and your attendees find them in the portal, on a phone too.',
      ),
    ).toBeDefined()
    for (const name of [
      'In the organizer panel',
      'Payments',
      'For your attendees',
      'How to join OPOS',
    ]) {
      expect(part(name)).toBeDefined()
    }
    expect(screen.queryByText(/programme|schedule/)).toBeNull()
  })

  // docs/PRODUCT.md, Business model: OPOS does not touch the conventions' money.
  it('says that the money goes to the convention and that OPOS charges nothing', () => {
    view()

    expect(part('Payments').textContent).toMatch(/straight to your convention’s own .* account/)
    // Either provider OPOS has a module of (docs/adr/0180-take-payments-through-stripe-beside-przelewy24.md).
    expect(part('Payments').textContent).toContain('Przelewy24 or Stripe account')
    expect(part('Payments').textContent).toContain('never holds the money and charges no fees')
  })

  // docs/PRODUCT.md, MVP goal: the admin creates a convention and its first head.
  it('says who adds a convention, and where to write to have one added', () => {
    view()

    const join = part('How to join OPOS')
    expect(join.textContent).toContain('add your convention and its head organizer')
    expect(within(join).getByRole('link', { name: 'contact@opos.land' }).getAttribute('href')).toBe(
      'mailto:contact@opos.land',
    )
    const hero = screen.getByRole('heading', { level: 1 }).closest('header')!
    const write = within(hero).getByRole('link', { name: 'Write to us' })
    expect(write.getAttribute('href')).toBe('mailto:contact@opos.land')
  })
})
