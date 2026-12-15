import { describe, expect, it } from 'vitest'
import { addressOnOneLine, bandDocuments } from './seller'

describe('the seller’s address on one line', () => {
  it('joins the lines the convention set with commas', () => {
    expect(addressOnOneLine('ul. Przykładowa 12/4\n00-001 Warszawa')).toBe(
      'ul. Przykładowa 12/4, 00-001 Warszawa',
    )
  })

  it('leaves out empty lines and the spaces round each line, whatever ends it', () => {
    expect(addressOnOneLine('  1 Main St \r\n\r\n 00-001 Warszawa\n')).toBe(
      '1 Main St, 00-001 Warszawa',
    )
  })

  it('keeps an address of one line as it is', () => {
    expect(addressOnOneLine('1 Main St, 00-001 Warszawa')).toBe('1 Main St, 00-001 Warszawa')
  })
})

describe('the documents beside the seller', () => {
  it('are the shop terms and the privacy policy alone, in the order the shop links them', () => {
    const shown = [
      { kind: 'edition-rules', title: 'Rules', versionId: 'r' },
      { kind: 'shop-terms', title: 'Terms', versionId: 't' },
      { kind: 'other', title: 'Map', versionId: 'o' },
      { kind: 'privacy-policy', title: 'Privacy', versionId: 'p' },
    ] as const

    expect(bandDocuments(shown).map((document) => document.versionId)).toEqual(['t', 'p'])
  })
})
