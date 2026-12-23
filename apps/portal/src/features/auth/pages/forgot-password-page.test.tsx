import { i18n } from '@lingui/core'
import { ORPCError } from '@orpc/client'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../../../test/render'
import { sendPasswordLink } from '../api/auth'
import { ForgotPasswordPage } from './forgot-password-page'

vi.mock('../api/auth', () => ({ sendPasswordLink: vi.fn() }))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.mocked(sendPasswordLink).mockReset()
})

afterEach(cleanup)

async function request(search = '') {
  renderWithProviders(<ForgotPasswordPage />, { url: `/forgot-password${search}` })
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'ada@example.test')
  await user.click(screen.getByRole('button', { name: 'Send the link' }))
}

describe('ForgotPasswordPage', () => {
  it('asks the API for the link and confirms the message', async () => {
    vi.mocked(sendPasswordLink).mockResolvedValue(null)

    await request()

    expect(sendPasswordLink).toHaveBeenCalledWith('ada@example.test', '/account')
    expect((await screen.findByRole('status')).textContent).toContain(
      'If an account uses ada@example.test',
    )
  })

  it('returns to the page the sign-in was asked for on, through the link or back to sign-in', async () => {
    vi.mocked(sendPasswordLink).mockResolvedValue(null)

    await request('?redirect=%2Fconvention-a')

    expect(sendPasswordLink).toHaveBeenCalledWith('ada@example.test', '/convention-a')
    expect(screen.getByRole('link', { name: 'Back to sign-in' }).getAttribute('href')).toBe(
      '/login?redirect=%2Fconvention-a',
    )
  })

  it('never returns to an address on another origin', async () => {
    vi.mocked(sendPasswordLink).mockResolvedValue(null)

    await request('?redirect=https%3A%2F%2Fevil.test')

    expect(sendPasswordLink).toHaveBeenCalledWith('ada@example.test', '/account')
  })

  it('shows a refusal by its code and sends nothing more', async () => {
    vi.mocked(sendPasswordLink).mockResolvedValue(
      new ORPCError('auth.over_email_send_rate_limit', { status: 429 }),
    )

    await request()

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
