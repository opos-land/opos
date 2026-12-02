import { describe, expect, it } from 'vitest'
import { answerParagraphs } from './answer'

// docs/specs/0019-edition-faq.md, A1-A2: an answer is plain text whose empty lines start
// paragraphs and whose http and https addresses become links.

describe('an answer', () => {
  it('stands in paragraphs split at empty lines, its other line breaks kept', () => {
    expect(answerParagraphs('First line\nsecond line.\n\n \nNext paragraph.')).toEqual([
      [{ text: 'First line\nsecond line.' }],
      [{ text: 'Next paragraph.' }],
    ])
  })

  it('links an http or https address, without the punctuation that closes the sentence', () => {
    expect(
      answerParagraphs('See https://convention.test/rules. Or http://a.test/x?y=1, then.'),
    ).toEqual([
      [
        { text: 'See ' },
        { url: 'https://convention.test/rules' },
        { text: '. Or ' },
        { url: 'http://a.test/x?y=1' },
        { text: ', then.' },
      ],
    ])
  })

  it('keeps the parentheses an address holds, and leaves out the one around it', () => {
    expect(answerParagraphs('(at https://wiki.test/Hall_(east))')).toEqual([
      [{ text: '(at ' }, { url: 'https://wiki.test/Hall_(east)' }, { text: ')' }],
    ])
    expect(answerParagraphs('Map: https://map.test/a!')).toEqual([
      [{ text: 'Map: ' }, { url: 'https://map.test/a' }, { text: '!' }],
    ])
  })

  it('links nothing but http and https', () => {
    for (const text of [
      'javascript:alert(1)',
      'ftp://files.test/a',
      'www.convention.test',
      'https://',
    ]) {
      expect(answerParagraphs(text)).toEqual([[{ text }]])
    }
  })
})
