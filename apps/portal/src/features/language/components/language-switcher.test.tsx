import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadLocale, signedOutLocale } from '../../../shared/lib/i18n'
import { LanguageSwitcher } from './language-switcher'

beforeEach(async () => {
  await loadLocale('pl')
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

// It asks the API nothing, so it needs no query client: the frame renders it as it is.
const view = () => {
  render(
    <I18nProvider i18n={i18n}>
      <LanguageSwitcher />
    </I18nProvider>,
  )
  return userEvent.setup()
}

// Named in the language on screen: Polish until another is chosen.
const switcher = (name = 'Język') => screen.getByRole<HTMLSelectElement>('combobox', { name })

describe('LanguageSwitcher', () => {
  it('shows the language on screen, each language named in itself', () => {
    view()

    expect(switcher().value).toBe('pl')
    expect([...switcher().options].map((option) => [option.value, option.lang])).toEqual([
      ['en', 'en'],
      ['pl', 'pl'],
    ])
  })

  it('keeps the choice of a visitor in this browser, and shows it at once', async () => {
    const user = view()

    await user.selectOptions(switcher(), 'en')

    await waitFor(() => expect(i18n.locale).toBe('en'))
    expect(switcher('Language').value).toBe('en')
    expect(signedOutLocale()).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  })
})
