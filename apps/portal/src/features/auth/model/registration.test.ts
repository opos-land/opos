import { describe, expect, it } from 'vitest'
import { passwordSchema, registrationSchema } from './registration'

const valid = { email: 'anna@example.test', publicName: ' Lisek z lasu ' }

// docs/specs/0017-public-name.md, G1 and U1.
describe('registrationSchema', () => {
  it('takes the address and the public name trimmed', () => {
    expect(registrationSchema.parse(valid)).toEqual({
      email: 'anna@example.test',
      publicName: 'Lisek z lasu',
    })
  })

  it('takes no public name', () => {
    expect(registrationSchema.safeParse({ ...valid, publicName: '' }).success).toBe(true)
  })

  it.each([
    ['publicName', 'x'.repeat(51)],
    ['publicName', `Li${String.fromCodePoint(0x202e)}sek`],
    ['email', 'anna'],
  ])('refuses an invalid %s', (field, value) => {
    const result = registrationSchema.safeParse({ ...valid, [field]: value })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual([field])
  })

  it('asks for no first or last name and no password, and carries none to the API', () => {
    const parsed = registrationSchema.parse({
      ...valid,
      firstName: 'Anna',
      lastName: 'Nowak',
      password: 'correct horse',
    })

    expect(Object.keys(parsed).sort()).toEqual(['email', 'publicName'])
  })
})

describe('passwordSchema', () => {
  it('needs the password twice, the same', () => {
    expect(
      passwordSchema.safeParse({ password: 'long enough', repeat: 'long enough' }).success,
    ).toBe(true)
    expect(
      passwordSchema.safeParse({ password: 'long enough', repeat: 'long enouhg' }).error?.issues[0]
        ?.path,
    ).toEqual(['repeat'])
  })
})
