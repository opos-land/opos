import { describe, expect, it } from 'vitest'
import { avatarUrl, privateName } from './shown'

describe('privateName', () => {
  it('joins the first and the last name', () => {
    expect(privateName({ firstName: 'Anna', lastName: 'Nowak' })).toBe('Anna Nowak')
  })

  it('stands with the one part an account gave', () => {
    expect(privateName({ firstName: null, lastName: 'Nowak' })).toBe('Nowak')
    expect(privateName({ firstName: ' Anna ', lastName: '' })).toBe('Anna')
  })

  it('is nothing for an account that gave neither', () => {
    expect(privateName({ firstName: null, lastName: null })).toBeNull()
    expect(privateName({ firstName: ' ', lastName: null })).toBeNull()
  })
})

describe('avatarUrl', () => {
  it('serves an avatar from the public address of its file, in the size asked for', () => {
    expect(avatarUrl('https://api.example.test/', { fileId: 'f-1' }, 'small')).toBe(
      'https://api.example.test/public/avatar-files/f-1/small',
    )
  })
})
