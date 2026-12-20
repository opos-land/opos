import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../test/render'
import { ErrorMessage, ErrorView, NoPermissionView, NotFoundView } from './messages'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const renderError = (error: unknown) => renderWithProviders(<ErrorMessage error={error} />)

describe('ErrorMessage', () => {
  it("shows the catalog's message for the code, not the API's message", () => {
    renderError(new ORPCError('edition.active', { status: 409, message: 'Edition is active' }))

    expect(screen.getByRole('alert').textContent).toBe(
      'You cannot delete the active edition. Activate another edition first.',
    )
    expect(screen.queryByText('Edition is active')).toBeNull()
  })

  it('shows the generic message for a code the catalog does not know', () => {
    renderError(new ORPCError('brand.new', { status: 409, message: 'Some English sentence' }))

    expect(screen.getByRole('alert').textContent).toBe('Something went wrong. Try again.')
  })

  it('shows nothing without an error', () => {
    renderError(null)

    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('screens that stand in for a page', () => {
  it('names the tab after a page that is not found', () => {
    renderWithProviders(<NotFoundView />)

    expect(document.title).toBe('Page not found · OPOS panel')
  })

  it('names the tab after missing permissions', () => {
    renderWithProviders(<NoPermissionView />)

    expect(document.title).toBe('No permissions · OPOS panel')
  })

  it('tells that a screen failed to draw and offers to reload the page', () => {
    renderWithProviders(<ErrorView />)

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeTruthy()
    expect(document.title).toBe('Something went wrong · OPOS panel')
  })
})

describe('ErrorView reload', () => {
  it('reloads the page when the button is pressed', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    renderWithProviders(<ErrorView />)

    await userEvent.click(screen.getByRole('button', { name: 'Reload the page' }))

    expect(reload).toHaveBeenCalledOnce()
  })
})
