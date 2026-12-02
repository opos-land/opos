import { type Account } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { nameProblem, nameSchema, nameUpdate, nameValues } from './name'

const account: Account = {
  id: '00000000-0000-4000-8000-000000000000',
  email: 'anna@example.test',
  firstName: null,
  lastName: 'Nowak',
  publicName: null,
  locale: null,
  theme: null,
  mfaEnabled: false,
}

const name = { firstName: '', lastName: '', publicName: '' }

describe('nameUpdate', () => {
  it('sends the names trimmed', () => {
    expect(
      nameUpdate({ firstName: ' Anna ', lastName: 'Nowak ', publicName: ' Lisek z lasu ' }),
    ).toEqual({
      firstName: 'Anna',
      lastName: 'Nowak',
      publicName: 'Lisek z lasu',
    })
  })

  it('clears an emptied name', () => {
    expect(nameUpdate({ ...name, firstName: '   ' })).toEqual({
      firstName: null,
      lastName: null,
      publicName: null,
    })
  })
})

describe('nameValues', () => {
  it('shows a missing name as an empty field', () => {
    expect(nameValues(account)).toEqual({ ...name, lastName: 'Nowak' })
  })

  it('shows the public name the account typed', () => {
    expect(nameValues({ ...account, publicName: 'Lisek' })).toEqual({
      firstName: '',
      lastName: 'Nowak',
      publicName: 'Lisek',
    })
  })
})

describe('nameSchema', () => {
  // docs/specs/0017-public-name.md, U1.
  it('refuses a first or last name above 100 characters and a public name above 50', () => {
    expect(nameSchema.safeParse({ ...name, firstName: 'x'.repeat(101) }).success).toBe(false)
    expect(nameSchema.safeParse({ ...name, lastName: 'x'.repeat(101) }).success).toBe(false)
    expect(nameSchema.safeParse({ ...name, publicName: 'x'.repeat(51) }).success).toBe(false)
    expect(nameSchema.safeParse({ ...name, publicName: 'x'.repeat(50) }).success).toBe(true)
  })

  it('takes every name empty', () => {
    expect(nameSchema.safeParse(name).success).toBe(true)
  })
})

// docs/specs/0017-public-name.md, U1.
describe('nameProblem', () => {
  const problemOf = (field: 'firstName' | 'lastName' | 'publicName', value: string) => {
    const parsed = nameSchema.safeParse({ ...name, [field]: value })
    const issue = parsed.success ? undefined : parsed.error.issues[0]
    return nameProblem(issue && { type: issue.code })
  }

  it('tells a name that is too long from one that holds a hidden character', () => {
    expect(problemOf('publicName', 'x'.repeat(51))).toBe('too-long')
    expect(problemOf('publicName', `Li${String.fromCodePoint(0x202e)}sek`)).toBe('hidden-character')
    expect(problemOf('firstName', `An${String.fromCodePoint(7)}na`)).toBe('hidden-character')
  })

  it('finds no problem in a name that is fine', () => {
    expect(problemOf('lastName', 'Nowak')).toBeUndefined()
  })
})
