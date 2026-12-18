import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { textId, uuid } from './common'

const id = '5f0c9a4e-3a55-4b9a-8e0c-7b8f1f1b2c3d'

/** The contract's sources, its tests and common.ts aside. */
const sources = () =>
  readdirSync(import.meta.dirname)
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts') && name !== 'common.ts')
    .map((name) => ({ name, text: readFileSync(join(import.meta.dirname, name), 'utf8') }))

// An identifier is one whatever the case of its letters, and Postgres answers it in lowercase: a
// handler compares what a request names with what the database answered only in that form.
describe('uuid', () => {
  it('takes an identifier in capitals and gives it in small letters', () => {
    expect(uuid().parse(id.toUpperCase())).toBe(id)
    expect(uuid().parse(id)).toBe(id)
  })

  it.each(['x', '', `${id}0`, id.replaceAll('-', '')])('refuses %j', (value) => {
    expect(uuid().safeParse(value).success).toBe(false)
  })
})

// An identifier in an address, or one a body names a row by, is a handler's to answer 404 for
// when it is no uuid (docs/ARCHITECTURE.md, Permissions): the contract refuses nothing of it.
describe('textId', () => {
  it('gives an identifier in capitals in small letters', () => {
    expect(textId().parse(id.toUpperCase())).toBe(id)
  })

  it('takes text that is no identifier, for its handler to answer 404', () => {
    expect(textId().parse('Not-An-Identifier')).toBe('not-an-identifier')
  })
})

describe('the identifiers of the contract', () => {
  it('are named through uuid() alone, never z.uuid(), z.guid() or .uuid()', () => {
    const bare = sources().filter(({ text }) => /\.\s*(uuid|guid)\s*\(/.test(text))
    expect(bare.map(({ name }) => name)).toEqual([])
  })

  it('are never plain text, which would keep their capitals', () => {
    const plain = sources().filter(({ text }) =>
      /\b(id|\w+Id)\s*:\s*z\s*\.\s*string\s*\(|\b\w+Ids\s*:\s*z\s*\.\s*array\s*\(\s*z\s*\.\s*string\s*\(/.test(
        text,
      ),
    )
    expect(plain.map(({ name }) => name)).toEqual([])
  })
})
