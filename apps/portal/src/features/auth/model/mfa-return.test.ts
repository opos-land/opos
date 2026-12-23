import { describe, expect, it } from 'vitest'
import { mfaPath, mfaReturnFor, withMfaReturn } from './mfa-return'

describe('mfaPath', () => {
  it('carries the path to return to', () => {
    expect(mfaPath('/convention-a')).toBe('/auth/mfa?redirect=%2Fconvention-a')
  })

  it('leaves out the start page', () => {
    expect(mfaPath('/account')).toBe('/auth/mfa')
  })
})

describe('mfaReturnFor', () => {
  it.each([
    ['a sign-in', '/login', '?redirect=%2Faccount%2Fprofile', '/account/profile'],
    ['a sign-in with nothing to return to', '/login', '', '/account'],
    ['a registration', '/register', '?redirect=%2Fprivacy', '/privacy'],
    ['an address on another origin', '/login', '?redirect=https%3A%2F%2Fevil.test', '/account'],
    ['the page of a link, which comes back without a token', '/auth/confirm', '', '/auth/confirm'],
    ['the page of a link with a slash at its end', '/auth/confirm/', '', '/auth/confirm'],
    [
      'the page of a link with its token, which never reaches the path',
      '/auth/confirm',
      '?token_hash=abc123&type=email',
      '/auth/confirm',
    ],
    [
      'a password reset, which passes on its own target',
      '/forgot-password',
      '?redirect=%2Fprivacy',
      '/privacy',
    ],
    ['the page of an order link, which opens nothing without its token', '/order', '', '/account'],
    ['any other page', '/account/profile', '?day=2', '/account/profile?day=2'],
  ])('%s', (_name, pathname, search, expected) => {
    expect(mfaReturnFor({ pathname, search })).toBe(expected)
  })
})

describe('withMfaReturn', () => {
  it('names the return path for the call it wraps, and only for that', async () => {
    const seen: string[] = []

    await withMfaReturn('/account?confirm=deletion', () => {
      seen.push(mfaReturnFor({ pathname: '/account', search: '' }))
      return Promise.resolve()
    })
    seen.push(mfaReturnFor({ pathname: '/account', search: '' }))

    expect(seen).toEqual(['/account?confirm=deletion', '/account'])
  })

  it('is lifted when the call fails', async () => {
    await expect(withMfaReturn('/x', () => Promise.reject(new Error('no')))).rejects.toThrow('no')

    expect(mfaReturnFor({ pathname: '/account', search: '' })).toBe('/account')
  })
})
