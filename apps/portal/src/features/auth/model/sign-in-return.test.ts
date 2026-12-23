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

  // The router opens a page by its address with a slash at its end or in other letters too.
  it.each(['/login/', '/Login', '/forgot-password/', '/auth/mfa/'])(
    'knows the sign-in screen at %s',
    (pathname) => {
      expect(signInReturnFor({ pathname, search: '?redirect=%2Fprivacy' })).toBe('/privacy')
    },
  )

  it.each(['/order/', '/Order'])('knows the page of an order link at %s', (pathname) => {
    expect(signInReturnFor({ pathname, search: '' })).toBe('/account')
  })

  it('keeps the address of any other page as it is', () => {
    expect(signInReturnFor({ pathname: '/convention-a/', search: '' })).toBe('/convention-a/')
  })

  it('leads to the account from an address the browser cannot read', () => {
    expect(signInReturnFor({ pathname: '///[', search: '' })).toBe('/account')
  })

  it('comes back from the page of an email link to where its round trip started', () => {
    expect(signInReturnFor({ pathname: '/auth/confirm', search: '' })).toBe('/account')

    rememberAuthReturn('/convention-a')
    expect(signInReturnFor({ pathname: '/auth/confirm', search: '' })).toBe('/convention-a')
  })

  it('leaves the page of an order link for the account: without its token it opens no order', () => {
    expect(signInReturnFor({ pathname: '/order', search: '' })).toBe('/account')
  })
})
