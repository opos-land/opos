import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PageHeader, Section } from './page'

afterEach(cleanup)

describe('PageHeader', () => {
  it('names the page in its one first-level heading, with what the page says of itself and its actions', () => {
    render(
      <PageHeader
        title="Orders"
        description="Every order of the edition."
        actions={<button type="button">New manual order</button>}
      />,
    )

    const header = screen.getByRole('banner')
    expect(within(header).getByRole('heading', { level: 1, name: 'Orders' })).toBeTruthy()
    expect(within(header).getByText('Every order of the edition.')).toBeTruthy()
    expect(within(header).getByRole('button', { name: 'New manual order' })).toBeTruthy()
  })
})

describe('Section', () => {
  it('sets what its card holds as running text, at the step a page reads at', () => {
    render(
      <Section title="Orders of the edition">
        <p>No order matches.</p>
      </Section>,
    )
    const card = screen.getByText('No order matches.').closest('.index-card')!
    expect(card.className.split(' ')).toContain('text-body')
    expect(card.className).not.toMatch(/\btext-sm\b/)
  })

  it('is a region named by its title, a second-level heading', () => {
    render(
      <Section title="Orders of the edition">
        <p>No order matches.</p>
      </Section>,
    )

    const region = screen.getByRole('region', { name: 'Orders of the edition' })
    expect(within(region).getByRole('heading', { level: 2, name: 'Orders of the edition' })).toBe(
      region.firstElementChild,
    )
    expect(within(region).getByText('No order matches.')).toBeTruthy()
  })

  // The look of an index card: the title is the tab, and the card it stands on holds the rest.
  it('writes its title on the tab of an index card that holds what it shows', () => {
    render(
      <Section title="Orders of the edition">
        <p>No order matches.</p>
      </Section>,
    )

    const tab = screen.getByRole('heading', { name: 'Orders of the edition' })
    expect(tab.getAttribute('data-slot')).toBe('index-tab')
    expect(tab.classList.contains('index-tab')).toBe(true)
    const card = tab.nextElementSibling!
    expect(card.getAttribute('data-slot')).toBe('index-card')
    expect(card.classList.contains('index-card')).toBe(true)
    expect(within(card as HTMLElement).getByText('No order matches.')).toBeTruthy()
    // Nothing stands between the tab and its card, and the tab is no part of the card.
    expect(card.contains(tab)).toBe(false)
    expect(tab.parentElement!.children).toHaveLength(2)
  })
})
