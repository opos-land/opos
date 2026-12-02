import { setupI18n } from '@lingui/core'
import { describe, expect, it } from 'vitest'
import { activateLocale } from './catalog'
import { publicInitials, publicName } from './names'

async function inLocale(locale: 'en' | 'pl') {
  const i18n = setupI18n()
  await activateLocale(i18n, locale)
  return i18n
}

// docs/specs/0017-public-name.md, U2 and U3.
describe('publicName', () => {
  it('shows the public name exactly as the account typed it', async () => {
    const en = await inLocale('en')

    expect(publicName(en, { publicName: 'Kasia „Mazurek” Mazur' })).toBe('Kasia „Mazurek” Mazur')
    expect(publicName(en, { publicName: 'Lisek' })).toBe('Lisek')
  })

  it('shows an account with no public name as Anon', async () => {
    expect(publicName(await inLocale('en'), { publicName: null })).toBe('Anon')
    expect(publicName(await inLocale('pl'), { publicName: null })).toBe('Anon')
  })

  it('takes a public name that holds only spaces as missing', async () => {
    expect(publicName(await inLocale('en'), { publicName: '  ' })).toBe('Anon')
  })
})

// docs/specs/0017-public-name.md, U5.
describe('publicInitials', () => {
  it.each([
    ['anna nowak', 'AN'],
    ['Kasia „Mazurek” Mazur', 'KM'],
    ['„Lisek”', 'L'],
    ['Lisek', 'L'],
    ['  łoś  ', 'Ł'],
    ['Jan Maria Kowalski', 'JM'],
  ])('takes the initials of %s as %s', async (name, initials) => {
    expect(publicInitials(await inLocale('en'), { publicName: name })).toBe(initials)
  })

  it('takes the first letter of Anon for an account with no public name', async () => {
    expect(publicInitials(await inLocale('en'), { publicName: null })).toBe('A')
  })

  it('keeps a letter of two code units whole', async () => {
    expect(publicInitials(await inLocale('en'), { publicName: '𝒜da' })).toBe('𝒜')
  })
})
