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
})
