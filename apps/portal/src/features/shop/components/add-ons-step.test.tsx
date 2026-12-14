import { i18n } from '@lingui/core'
import { type Offer } from '@opos/contract'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { env } from '../../../shared/config/env'
import { emptyDraft } from '../model/checkout'
import { ids, offer } from '../pages/offer.fixture'
import { AddOnsStep } from './add-ons-step'

const FILE = '0198c1a0-0000-7000-8000-000000000009'

/** The add-ons step of the standard ticket type, whose add-ons are the fixture's two. */
const view = (
  addOns: (addOn: Offer['addOns'][number]) => Offer['addOns'][number],
  {
    chosen = [],
    change = () => undefined,
  }: { chosen?: string[]; change?: (changes: object) => void } = {},
) =>
  renderWithProviders(
    <AddOnsStep
      tenantSlug="convention-a"
      offer={offer({ addOns: offer().addOns.map(addOns) })}
      draft={{ ...emptyDraft(ids.standard), addOnIds: chosen }}
      ranOut={null}
      change={change}
    />,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

// docs/specs/0003-catalog.md, A4: an add-on may have one picture, shown with it in the shop.
describe('AddOnsStep', () => {
  it('shows the picture of an add-on that has one, small, and opens it large without ticking it', () => {
    const change = vi.fn()
    view(
      (addOn) =>
        addOn.id === ids.workshop
          ? { ...addOn, picture: { fileId: FILE, width: 800, height: 600 } }
          : addOn,
      { change },
    )

    const enlarge = screen.getByRole('button', { name: 'Enlarge the picture of Painting workshop' })
    const picture = enlarge.querySelector('img')!
    const files = `${env.VITE_API_URL.replace(/\/+$/, '')}/public/tenants/convention-a/add-on-files/${FILE}`
    expect(picture.getAttribute('src')).toBe(`${files}/small`)
    // The box keeps the proportions of the picture, so the page does not jump as it loads.
    expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(['160', '120'])

    fireEvent.click(enlarge)
    const dialog = screen.getByRole('dialog', { name: 'Painting workshop' })
    expect(within(dialog).getByRole('img').getAttribute('src')).toBe(`${files}/large`)
    expect(change).not.toHaveBeenCalled()
  })

  it('shows no picture for an add-on without one', () => {
    view((addOn) => addOn)

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByRole('checkbox', { name: /Painting workshop/ })).toBeDefined()
  })

  // docs/adr/0174-write-the-texts-of-the-organizers-in-a-subset-of-markdown.md
  it('shows the description formatted, with no block element in the card it is ticked by', () => {
    view((addOn) =>
      addOn.id === ids.workshop
        ? { ...addOn, description: 'Two hours with **a painter**.\n\nBring:\n\n- a brush' }
        : addOn,
    )

    const box = screen.getByRole('checkbox', { name: /^Painting workshop/ })
    // What the card says more, read with its box: it stands in the label that ticks it.
    const more = document.getElementById(box.getAttribute('aria-describedby')!)!
    expect(more.closest('label')).not.toBeNull()
    expect(within(more).getByText('a painter').tagName).toBe('STRONG')
    expect(within(more).getByText('a brush')).toBeDefined()
    expect(more.querySelector('p, ul, li, div')).toBeNull()
  })

  it('offers each add-on as a card of its own, named with its price, the chosen one marked', () => {
    const change = vi.fn()
    view((addOn) => addOn, { chosen: [ids.workshop], change })

    const workshop = screen.getByRole('checkbox', { name: /^Painting workshop\s+PLN\s?40\.00$/ })
    expect(workshop.getAttribute('aria-checked')).toBe('true')
    const card = workshop.closest('label')!
    expect(card.className).toContain('cursor-pointer')
    // A ticked card keeps its tint under the pointer.
    expect(card.className).toContain('has-data-checked:hover:bg-tint')
    expect(within(card).getByText(/3 places left\./)).toBeDefined()
    // What more it says is read with it.
    expect(workshop.getAttribute('aria-describedby')).not.toBeNull()

    const other = screen.getByRole('checkbox', { name: /^Sleeping room/ })
    expect(other.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(other)
    expect(change).toHaveBeenCalledWith({ addOnIds: [ids.workshop, expect.any(String)] })
  })
})
