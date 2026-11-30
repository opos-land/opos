import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { ORPCError } from '@orpc/client'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { signUp } from '../api/auth'
import { RegisterForm } from './register-form'

vi.mock('../api/auth', () => ({ signUp: vi.fn() }))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.mocked(signUp).mockReset()
})

afterEach(cleanup)

async function register(onRegistered = vi.fn()) {
  render(
    <I18nProvider i18n={i18n}>
      <MemoryRouter>
        <RegisterForm returnTo="/schedule" onRegistered={onRegistered} />
      </MemoryRouter>
    </I18nProvider>,
  )
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'ada@example.test')
  await user.type(screen.getByLabelText('Public name (optional)'), 'Ada')
  await user.click(screen.getByRole('button', { name: 'Create an account' }))
  return onRegistered
}

describe('RegisterForm', () => {
  // docs/specs/0016-public-profile.md, M4: no box is ticked.
  it('says that creating an account accepts the terms, and links them beside the privacy policy', () => {
    render(
      <I18nProvider i18n={i18n}>
        <MemoryRouter>
          <RegisterForm returnTo="/schedule" onRegistered={vi.fn()} />
        </MemoryRouter>
      </I18nProvider>,
    )

    expect(screen.getByText(/By creating an account you accept the/).textContent).toBe(
      'By creating an account you accept the terms and confirm that you have read the privacy policy.',
    )
    expect(screen.getByRole('link', { name: 'terms' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: 'privacy policy' }).getAttribute('href')).toBe(
      '/privacy',
    )
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  // docs/specs/0017-public-name.md, G1 and U4.
  it('asks for the address and the public name, and for no first or last name and no password', async () => {
    vi.mocked(signUp).mockResolvedValue(null)

    const onRegistered = await register()

    expect(screen.queryByLabelText('Password')).toBeNull()
    expect(screen.queryByLabelText('First name')).toBeNull()
    expect(screen.queryByLabelText('Last name')).toBeNull()
    expect(
      screen.getByText(
        'How do you want everyone to see you? This name stands on your profile and, when you are a speaker, in the programme.',
      ),
    ).toBeTruthy()
    expect(signUp).toHaveBeenCalledWith(
      { email: 'ada@example.test', publicName: 'Ada' },
      '/schedule',
    )
    expect(onRegistered).toHaveBeenCalledWith('ada@example.test')
  })

  it('refuses a public name above 50 characters and sends nothing', async () => {
    render(
      <I18nProvider i18n={i18n}>
        <MemoryRouter>
          <RegisterForm returnTo="/schedule" onRegistered={vi.fn()} />
        </MemoryRouter>
      </I18nProvider>,
    )
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'ada@example.test')
    await user.type(screen.getByLabelText('Public name (optional)'), 'x'.repeat(51))
    await user.click(screen.getByRole('button', { name: 'Create an account' }))

    expect(await screen.findByText('Enter up to 50 characters.')).toBeTruthy()
    expect(signUp).not.toHaveBeenCalled()
  })

  it('shows the refusal by its code and stays', async () => {
    vi.mocked(signUp).mockResolvedValue(new ORPCError('server.unavailable', { status: 503 }))

    const onRegistered = await register()

    expect((await screen.findByRole('alert')).textContent).toBe(
      'The service is temporarily unavailable. Try again in a moment.',
    )
    expect(onRegistered).not.toHaveBeenCalled()
  })
})
