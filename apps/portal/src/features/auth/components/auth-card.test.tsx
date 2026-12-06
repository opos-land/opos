import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { AuthCard, AuthCardSkeleton } from './auth-card'

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(cleanup)

const view = (ui: React.ReactElement) => render(<I18nProvider i18n={i18n}>{ui}</I18nProvider>)

describe('AuthCard', () => {
  it('files its content under the account, below the heading and the lead', () => {
    view(
      <AuthCard title="Sign in" lead="Welcome back.">
        <p>The form</p>
      </AuthCard>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy()
    expect(screen.getByText('Welcome back.')).toBeTruthy()
    const tab = screen.getByText('Your account')
    expect(tab.compareDocumentPosition(screen.getByText('The form'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})

describe('AuthCardSkeleton', () => {
  it('stands in the same frame: the title, the lead and the tab for real, the form as one wait', () => {
    view(<AuthCardSkeleton title="Sign in" lead="Welcome back." fields={2} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy()
    expect(screen.getByText('Welcome back.')).toBeTruthy()
    expect(screen.getByText('Your account')).toBeTruthy()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})
