import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { AuthLayout } from './auth-layout'

// The toggle and the switcher have tests of their own.
vi.mock('../../theme', () => ({ ThemeToggle: () => <button type="button">Dark theme</button> }))
vi.mock('../../language', () => ({ LanguageSwitcher: () => <select aria-label="Language" /> }))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

describe('AuthLayout', () => {
  it('offers the theme toggle and the language switcher before sign-in, beside the title and the content', () => {
    renderWithProviders(
      <AuthLayout title="Sign in">
        <p>the form</p>
      </AuthLayout>,
    )

    expect(screen.getByRole('heading', { name: 'Sign in', level: 1 })).toBeDefined()
    expect(screen.getByText('the form')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Dark theme' })).toBeDefined()
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeDefined()
  })

  it('shows the logo in place of the panel’s name, which stays for the screen reader alone', () => {
    const { container } = renderWithProviders(
      <AuthLayout title="Sign in">
        <p>the form</p>
      </AuthLayout>,
    )

    const logo = container.querySelector('svg')
    expect(logo?.getAttribute('aria-hidden')).toBe('true')
    // It takes the colour of the text, so it follows the theme.
    expect(logo?.getAttribute('fill')).toBe('currentColor')
    // Its letters touch the edges of its box, which a fraction of a pixel would cut.
    expect(logo?.getAttribute('overflow')).toBe('visible')
    expect(screen.getByText('OPOS panel').className).toMatch(/\bsr-only\b/)
  })
})
