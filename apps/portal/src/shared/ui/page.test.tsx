import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Page } from './page'

afterEach(cleanup)

describe('Page', () => {
  it('opens on a plate with the heading and the lead, above the content', () => {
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

  it('carries the way back, the actions and the tabs on the plate', () => {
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
    expect(within(plate).getByRole('navigation', { name: 'Days' })).toBeDefined()
    // The way back is read before the heading it leads away from.
    expect(
      plate.querySelector('a')!.compareDocumentPosition(plate.querySelector('h1')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('carries more of its own on the plate, between the lead and the actions', () => {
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

  it('marks itself as a page, which the frame lets run across the window', () => {
    render(
      <Page title="Shop">
        <p>The offer</p>
      </Page>,
    )

    expect(screen.getByText('The offer').closest('[data-slot="page"]')).not.toBeNull()
  })
})
