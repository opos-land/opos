import { beforeEach, describe, expect, it } from 'vitest'
import { rememberAuthReturn } from './auth-return'
import { signInReturnFor } from './sign-in-return'

beforeEach(() => {
  localStorage.clear()
})

describe('signInReturnFor', () => {
  it.each([
    ['the home page', '/', '', '/'],
    ['the home page with its choice', '/', '?editions=past', '/?editions=past'],
    ['a convention', '/convention-a', '', '/convention-a'],
    ['a checkout', '/a/2027/shop/checkout', '?ticketType=t', '/a/2027/shop/checkout?ticketType=t'],
  ])('comes back to %s', (_name, pathname, search, expected) => {
    expect(signInReturnFor({ pathname, search })).toBe(expected)
  })

  it.each(['/login', '/register', '/forgot-password', '/auth/mfa'])(
    'passes on what %s already returns to, and never returns to it',
    (pathname) => {
      expect(signInReturnFor({ pathname, search: '?redirect=%2Fconvention-a' })).toBe(
        '/convention-a',
      )
      expect(signInReturnFor({ pathname, search: '' })).toBe('/account')
      expect(signInReturnFor({ pathname, search: '?redirect=https%3A%2F%2Fevil.test' })).toBe(
        '/account',
      )
    },
  )

  it('comes back from the page of an email link to where its round trip started', () => {
    expect(signInReturnFor({ pathname: '/auth/confirm', search: '' })).toBe('/account')

    rememberAuthReturn('/convention-a')
    expect(signInReturnFor({ pathname: '/auth/confirm', search: '' })).toBe('/convention-a')
  })

  it('leaves the page of an order link for the account: without its token it opens no order', () => {
    expect(signInReturnFor({ pathname: '/order', search: '' })).toBe('/account')
  })
})
