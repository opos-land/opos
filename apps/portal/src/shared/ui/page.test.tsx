import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { heroClass, Page, pageHeadingClass, Section } from './page'

afterEach(cleanup)

describe('Page', () => {
  it('opens on a hero with the heading and the lead, above the content', () => {
    render(
      <Page title="Programme" lead="Convention A 2027">
        <p>The content</p>
      </Page>,
    )

    const header = screen.getByRole('heading', { name: 'Programme', level: 1 }).closest('header')!
    expect(within(header).getByText('Convention A 2027')).toBeDefined()
    expect(within(header).queryByText('The content')).toBeNull()
    expect(screen.getByText('The content')).toBeDefined()
  })

  // Every page opens as the home page does: its words on the paper, in the column.
  it('opens right at the top on the hero the home page draws, on the paper', () => {
    render(
      <Page title="Programme" lead="Convention A 2027">
        <p>The content</p>
      </Page>,
    )

    const heading = screen.getByRole('heading', { name: 'Programme', level: 1 })
    const hero = heading.closest<HTMLElement>('[data-slot="hero"]')!
    // Nothing stands above it, a tab neither.
    expect(hero.parentElement!.firstElementChild).toBe(hero)
    expect(hero.className).toBe(heroClass)
    expect(hero.classList.contains('page-column')).toBe(true)
    expect(hero.className).not.toMatch(/\bbg-/)
    expect(heading.className).toBe(pageHeadingClass)
  })

  it('carries the way back and the actions in the hero, and the tabs right under it', () => {
    render(
      <Page
        title="Programme"
        back={<a href="/edition">Back</a>}
        actions={<a href="/shop">Shop</a>}
        tabs={<nav aria-label="Days" />}
      >
        <p>The content</p>
      </Page>,
    )

    const header = screen.getByRole('heading', { name: 'Programme', level: 1 }).closest('header')!
    expect(within(header).getByRole('link', { name: 'Back' })).toBeDefined()
    expect(within(header).getByRole('link', { name: 'Shop' })).toBeDefined()
    // What switches the content below stands between the hero and that content.
    const tabs = within(header).getByRole('navigation', { name: 'Days' })
    const hero = header.querySelector('[data-slot="hero"]')!
    expect(hero.contains(tabs)).toBe(false)
    expect(hero.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(hero as HTMLElement).getByRole('link', { name: 'Shop' })).toBeDefined()
    // The way back is read before the heading it leads away from.
    expect(
      header.querySelector('a')!.compareDocumentPosition(header.querySelector('h1')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('carries more of its own in the hero, between the lead and the actions', () => {
    render(
      <Page
        title="Home"
        lead="The next in your schedule"
        extra={<ul aria-label="Next items" />}
        actions={<a href="/schedule">See the schedule</a>}
      >
        <p>The content</p>
      </Page>,
    )

    const header = screen.getByRole('heading', { name: 'Home', level: 1 }).closest('header')!
    const list = within(header).getByRole('list', { name: 'Next items' })
    const following = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(following(within(header).getByText('The next in your schedule'), list)).toBe(true)
    expect(following(list, within(header).getByRole('link', { name: 'See the schedule' }))).toBe(
      true,
    )
  })

  it('keeps its content to a width for reading, and lets a page that asks use the whole column', () => {
    render(
      <Page title="Terms">
        <p>The text</p>
      </Page>,
    )
    expect(screen.getByText('The text').closest('[data-width]')!.getAttribute('data-width')).toBe(
      'text',
    )

    cleanup()
    render(
      <Page title="Shop" width="wide">
        <p>The offer</p>
      </Page>,
    )
    expect(screen.getByText('The offer').closest('[data-width]')!.getAttribute('data-width')).toBe(
      'wide',
    )
  })

  it('leaves its aside out on a phone, unless the page keeps it there, under the heading', () => {
    const { unmount } = render(
      <Page title="Shop" aside={<p>Beside</p>}>
        <p>The offer</p>
      </Page>,
    )
    expect(screen.getByText('Beside').parentElement!.className).toMatch(/\bhidden\b.*\blg:block\b/)
    unmount()

    render(
      <Page title="Shop" aside={<p>Beside</p>} asideOnPhones>
        <p>The offer</p>
      </Page>,
    )
    expect(screen.getByText('Beside').parentElement!.className).not.toMatch(/\bhidden\b/)
  })

  it('marks itself as a page, which holds its own column in the frame', () => {
    render(
      <Page title="Shop">
        <p>The offer</p>
      </Page>,
    )

    expect(screen.getByText('The offer').closest('[data-slot="page"]')).not.toBeNull()
  })
})

describe('Section', () => {
  it('names its block on the tab of an index card, as the heading of what the card holds', () => {
    render(
      <Section title="Your orders">
        <p>Nothing ordered yet.</p>
      </Section>,
    )

    const block = screen.getByRole('region', { name: 'Your orders' })
    const heading = within(block).getByRole('heading', { name: 'Your orders', level: 2 })
    expect(heading.className).toContain('index-tab')
    const card = within(block).getByText('Nothing ordered yet.').closest('.index-card')!
    expect(card.contains(heading)).toBe(false)
    // The tab stands right before its card.
    expect(heading.nextElementSibling).toBe(card)
  })

  it('sets what its card holds as running text, at the step a page reads at', () => {
    render(
      <Section title="Your orders">
        <p>Nothing ordered yet.</p>
      </Section>,
    )
    const card = screen.getByText('Nothing ordered yet.').closest('.index-card')!
    expect(card.className.split(' ')).toContain('text-body')
    expect(card.className).not.toMatch(/\btext-sm\b/)
  })
})
