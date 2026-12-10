import { i18n } from '@lingui/core'
import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { useSession } from '../../../shared/lib/session'
import { RegisterPage } from './register-page'

vi.mock('../api/auth', () => ({ signUp: vi.fn() }))

const lead = 'One account for every convention on OPOS.'

const renderRegister = () => renderWithProviders(<RegisterPage />, { url: '/register' })

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  useSession.setState({ status: 'ready', account: null })
})

afterEach(cleanup)

describe('RegisterPage while the session is asked for', () => {
  it('draws its heading and its lead for real, with exactly one status and no form yet', () => {
    useSession.setState({ status: 'loading', account: null })
    renderRegister()

    expect(screen.getByRole('heading', { level: 1, name: 'Create an account' })).toBeTruthy()
    expect(screen.getByText(lead)).toBeTruthy()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Create an account' })).toBeNull()
  })

  it('keeps the same heading and lead once the session is read, with no status left', () => {
    useSession.setState({ status: 'ready', account: null })
    renderRegister()

    expect(screen.getByRole('heading', { level: 1, name: 'Create an account' })).toBeTruthy()
    expect(screen.getByText(lead)).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByLabelText('Email')).toBeTruthy()
  })
})
