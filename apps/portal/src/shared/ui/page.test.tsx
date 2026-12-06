import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { linkClass, Page, rowLinkClass, Section } from './page'

afterEach(cleanup)

describe('Page', () => {
  it('opens on a folder with the heading and the lead, above the content', () => {
    render(
      <Page title="Programme" lead="Convention A 2027">
        <p>The content</p>
      </Page>,
    )

    const plate = screen.getByRole('heading', { name: 'Programme', level: 1 }).closest('header')!
    expect(within(plate).getByText('Convention A 2027')).toBeDefined()
    expect(within(plate).queryByText('The content')).toBeNull()
    expect(screen.getByText('The content')).toBeDefined()
  })

  it('opens right at the top on a folder across the window with square corners, its words in the column', () => {
    render(
      <Page title="Programme" lead="Convention A 2027">
        <p>The content</p>
      </Page>,
    )

    const heading = screen.getByRole('heading', { name: 'Programme', level: 1 })
    const folder = heading.closest<HTMLElement>('[data-slot="folder"]')!
    // Nothing stands above it, a tab neither.
    expect(folder.parentElement!.firstElementChild).toBe(folder)
    expect(folder.closest('.page-column')).toBeNull()
    expect(folder.className).not.toMatch(/rounded/)
    expect(heading.closest('.page-column')).not.toBeNull()
  })

  it('carries the way back and the actions in the folder, and the tabs right under it', () => {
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

    const plate = screen.getByRole('heading', { name: 'Programme', level: 1 }).closest('header')!
    expect(within(plate).getByRole('link', { name: 'Back' })).toBeDefined()
    expect(within(plate).getByRole('link', { name: 'Shop' })).toBeDefined()
    // What switches the content below stands between the folder and that content.
    const tabs = within(plate).getByRole('navigation', { name: 'Days' })
    const folder = plate.querySelector('[data-slot="folder"]')!
    expect(folder.contains(tabs)).toBe(false)
    expect(folder.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(folder as HTMLElement).getByRole('link', { name: 'Shop' })).toBeDefined()
    // The way back is read before the heading it leads away from.
    expect(
      plate.querySelector('a')!.compareDocumentPosition(plate.querySelector('h1')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('carries more of its own in the folder, between the lead and the actions', () => {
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

    const plate = screen.getByRole('heading', { name: 'Home', level: 1 }).closest('header')!
    const list = within(plate).getByRole('list', { name: 'Next items' })
    const following = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(following(within(plate).getByText('The next in your schedule'), list)).toBe(true)
    expect(following(list, within(plate).getByRole('link', { name: 'See the schedule' }))).toBe(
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
})

describe('rowLinkClass', () => {
  // A link alone on its row, in a list of them, is pressed with a finger on a phone.
  it('is a link as tall as a touch target', () => {
    const classes = rowLinkClass.split(' ')
    expect(classes).toEqual(expect.arrayContaining(linkClass.split(' ')))
    expect(classes).toEqual(expect.arrayContaining(['inline-flex', 'items-center', 'min-h-11']))
  })
})
