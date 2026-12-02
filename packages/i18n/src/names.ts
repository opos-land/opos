import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'

// An account's public name (docs/specs/0017-public-name.md, U2-U5): what stands wherever the
// account is named to everyone. The API answers it as the account typed it; each application
// names an account with none here, in the reader's language.

/** What an account is named by to everyone. */
export interface PublicNamed {
  publicName: string | null
}

/** The name of an account that has no public name. */
export const anonymousName = msg({
  message: 'Anon',
  comment: 'The public name of an account that gave none',
})

const typed = (named: PublicNamed) => named.publicName?.trim() || null

/** The public name as the account typed it, and "Anon" for an account with none. */
export function publicName(i18n: I18n, named: PublicNamed): string {
  return typed(named) ?? i18n._(anonymousName)
}

const initial = (word: string) =>
  (Array.from(word).find((char) => /[\p{L}\p{N}]/u.test(char)) ?? '').toLocaleUpperCase()

/**
 * What stands in for an avatar an account does not have: the first letters of the first two words
 * of its public name, else the first letter of "Anon".
 */
export function publicInitials(i18n: I18n, named: PublicNamed): string {
  const words = (typed(named) ?? i18n._(anonymousName)).split(/\s+/).filter(Boolean)
  return words.map(initial).filter(Boolean).slice(0, 2).join('')
}
