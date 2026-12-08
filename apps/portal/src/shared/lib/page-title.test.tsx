import { i18n } from '@lingui/core'
import { cleanup } from '@testing-library/react'
import { type ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { formatTitle, usePageTitle, useScreenTitle } from './page-title'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
  document.title = 'Before the portal'
})

afterEach(cleanup)

function Page({ parts, children }: { parts: (string | undefined)[]; children?: ReactNode }) {
  usePageTitle(...parts)
  return children
}

function NotFound() {
  useScreenTitle('Page not found')
  return null
}

describe('formatTitle', () => {
  it('joins the parts, most specific first, and ends with the application', () => {
    expect(formatTitle(['Programme', 'Convention A 2026'], 'OPOS')).toBe(
      'Programme · Convention A 2026 · OPOS',
    )
  })

  it('leaves out the parts that are missing or blank', () => {
    expect(formatTitle([undefined, ' ', 'Convention A'], 'OPOS')).toBe('Convention A · OPOS')
  })

  it('is the application alone without parts', () => {
    expect(formatTitle([], 'OPOS')).toBe('OPOS')
  })
})

describe('usePageTitle', () => {
  it("names the page in the tab, with the portal's name last", () => {
    renderWithProviders(<Page parts={['Programme', 'Convention A 2026']} />)

    expect(document.title).toBe('Programme · Convention A 2026 · OPOS')
  })

  it('follows the page when its data arrives', () => {
    const view = renderWithProviders(<Page parts={['Programme', 'Convention A 2026']} />)
    view.rerender(<Page parts={['Opening ceremony', 'Convention A 2026']} />)

    expect(document.title).toBe('Opening ceremony · Convention A 2026 · OPOS')
  })

  // The document comes with the title the server gave the page it opened at: with no page to
  // name, the tab would otherwise keep the name of a page that is gone
  it('names the portal alone once the page leaves, not what the document came with', () => {
    renderWithProviders(<Page parts={['Team', 'Convention A']} />).unmount()

    expect(document.title).toBe('OPOS')
  })
})

describe('useScreenTitle', () => {
  it('wins over the page it stands in, mounted together', () => {
    renderWithProviders(
      <Page parts={['Programme', 'Convention A 2026']}>
        <NotFound />
      </Page>,
    )

    expect(document.title).toBe('Page not found · OPOS')
  })

  it('keeps winning when the page changes its title after the screen appeared', () => {
    const view = renderWithProviders(<Page parts={['Programme']} />)
    view.rerender(
      <Page parts={['Programme']}>
        <NotFound />
      </Page>,
    )
    view.rerender(
      <Page parts={['Programme', 'Convention A 2026']}>
        <NotFound />
      </Page>,
    )

    expect(document.title).toBe('Page not found · OPOS')
  })

  it('hands the tab back to the page when the screen leaves', () => {
    const view = renderWithProviders(
      <Page parts={['Programme', 'Convention A 2026']}>
        <NotFound />
      </Page>,
    )
    view.rerender(<Page parts={['Programme', 'Convention A 2026']} />)

    expect(document.title).toBe('Programme · Convention A 2026 · OPOS')
  })
})
