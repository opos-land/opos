import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// "Address" alone names a physical address; a web address, an email address and an IP address
// are always named so, in both languages (docs/PRODUCT.md, 3. Glossary).
const PHYSICAL = new Set([
  // The seller's postal address on the Summary (docs/specs/0029-seller-details-on-the-shops-pages.md).
  'Address',
  'This browser cannot draw the map. The address and the way there are beside it.',
])

const BARE_EN = /(?<!\b(?:email|e-mail|IP|web) )\baddress(?:es)?\b/i
const BARE_PL = /(?<!\p{L})adres\p{L}*(?!\p{L})(?! (?:e-mail|IP|internetow\p{L}*))/iu

/** Each message of the catalog with its Polish translation, placeholders left out. */
const messages = readFileSync(join(import.meta.dirname, '../locales/pl.po'), 'utf8')
  .split(/\n{2,}/)
  .map((entry) => {
    const field = (name: string) =>
      (entry.match(new RegExp(`^${name} ((?:".*"\\n?)+)`, 'm'))?.[1] ?? '')
        .split('\n')
        .map((line) => line.trim().slice(1, -1))
        .join('')
    return { id: field('msgid'), pl: field('msgstr') }
  })
  .filter(({ id }) => id !== '')
  .map(({ id, pl }) => ({ id, en: id.replace(/\{[^}]*\}/g, ''), pl: pl.replace(/\{[^}]*\}/g, '') }))

describe('the word address', () => {
  it('stands alone only for a physical address', () => {
    const loose = messages
      .filter(({ id, en, pl }) => !PHYSICAL.has(id) && (BARE_EN.test(en) || BARE_PL.test(pl)))
      .map(({ id }) => id)

    expect(loose).toEqual([])
  })

  it('lists as physical only messages of this catalog', () => {
    const ids = new Set(messages.map(({ id }) => id))

    expect([...PHYSICAL].filter((id) => !ids.has(id))).toEqual([])
  })
})
