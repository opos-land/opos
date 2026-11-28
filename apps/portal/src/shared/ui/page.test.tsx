import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Page, Section } from './page'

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

  it('runs its folder across the window with square corners, and holds its words in the column', () => {
    render(
      <Page title="Programme" tab="Feb 12 – 14, 2027">
        <p>The content</p>
      </Page>,
    )

    const heading = screen.getByRole('heading', { name: 'Programme', level: 1 })
    const folder = heading.closest<HTMLElement>('[data-slot="folder"]')!
    expect(folder.closest('.page-column')).toBeNull()
    expect(folder.className).not.toMatch(/rounded/)
    expect(heading.closest('.page-column')).not.toBeNull()
    // The tab stands in the column too, over the folder's edge.
    expect(screen.getByText('Feb 12 – 14, 2027').closest('.page-column')).not.toBeNull()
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

  it('files the folder under what its tab says, read before the heading', () => {
    render(
      <Page title="Convention A 2027" tab="Feb 12 – 14, 2027" lead="Poznań">
        <p>The content</p>
      </Page>,
    )

    const heading = screen.getByRole('heading', { name: 'Convention A 2027', level: 1 })
    const tab = within(heading.closest('header')!).getByText('Feb 12 – 14, 2027')
    expect(tab.getAttribute('data-slot')).toBe('folder-tab')
    expect(heading.closest('[data-slot="folder"]')!.contains(tab)).toBe(false)
    expect(tab.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    cleanup()
    render(
      <Page title="Terms">
        <p>The text</p>
      </Page>,
    )
    expect(document.querySelector('[data-slot="folder-tab"]')).toBeNull()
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
