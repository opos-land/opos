import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { FRAME_BAR_CLASSES, FRAME_BODY_CLASSES, SidebarProvider } from '../../../shared/ui'
import { PanelFrame } from './panel-frame'

// The account menu has tests of its own.
vi.mock('../../account', () => ({ NavUser: () => <p>the account</p> }))
vi.mock('../../theme', () => ({ ThemeToggle: () => <button type="button">Dark theme</button> }))
vi.mock('../../language', () => ({ LanguageSwitcher: () => <select aria-label="Language" /> }))

const view = () =>
  render(
    <I18nProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/first']}>
        <SidebarProvider>
          <Routes>
            <Route
              path="*"
              element={
                <PanelFrame
                  switcher={<p>the switcher</p>}
                  menu={<Link to="/second">the second page</Link>}
                >
                  <p>the page</p>
                </PanelFrame>
              }
            />
          </Routes>
        </SidebarProvider>
      </MemoryRouter>
    </I18nProvider>,
  )

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(() => {
  cleanup()
  window.innerWidth = 1024
})

describe('PanelFrame', () => {
  it('frames the page with the switcher, the menu and the account in the sidebar', () => {
    view()

    expect(screen.getByText('the switcher')).toBeDefined()
    expect(screen.getByRole('link', { name: 'the second page' })).toBeDefined()
    expect(screen.getByText('the account')).toBeDefined()
    expect(screen.getByText('the page')).toBeDefined()
    // The bar's button alone toggles it: the sidebar's edge is no rail that would, nor shows a
    // cursor that says so.
    expect(screen.getAllByRole('button', { name: 'Toggle Sidebar' })).toHaveLength(1)
    expect(document.querySelector('[data-slot="sidebar-rail"]')).toBeNull()
  })

  // Beside the sidebar the page is a flex item: left at its content's width, a wide table would
  // push the whole page past the window instead of scrolling in its own box.
  it('lets the page be narrower than what it holds', () => {
    view()

    expect(screen.getByRole('main').className).toMatch(/(^|\s)min-w-0(\s|$)/)
  })

  // The last blocks of a long page scroll up to the middle of the window, not stuck at its foot.
  it('leaves room under the page to scroll its last blocks up', () => {
    view()

    expect(screen.getByText('the page').parentElement!.className).toMatch(/(^|\s)pb-50(\s|$)/)
  })

  // The shell's picture of the frame, shown before the frame can be built, shares the two.
  it('spaces its bar and its body as the shell’s picture does', () => {
    view()

    const bar = screen.getByRole('banner')
    const body = screen.getByText('the page').parentElement!
    for (const name of FRAME_BAR_CLASSES.split(' ')) expect(bar.classList.contains(name)).toBe(true)
    for (const name of FRAME_BODY_CLASSES.split(' ')) {
      expect(body.classList.contains(name)).toBe(true)
    }
  })

  it('offers the theme toggle and the language switcher in the bar above the page', () => {
    view()

    const bar = screen.getByRole('banner')
    expect(within(bar).getByRole('button', { name: 'Dark theme' })).toBeDefined()
    expect(within(bar).getByRole('combobox', { name: 'Language' })).toBeDefined()
  })

  it('closes the sidebar of a narrow screen once a link in it opens another page', async () => {
    window.innerWidth = 500
    view()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Toggle Sidebar' }))
    const sheet = await screen.findByRole('dialog')
    await user.click(within(sheet).getByRole('link', { name: 'the second page' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
