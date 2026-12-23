import { describe, expect, it } from 'vitest'
import { loginPath, safeRedirect, withRedirect } from './redirect'

describe('safeRedirect', () => {
  it('keeps a path inside the portal', () => {
    expect(safeRedirect('/convention-a?x=1')).toBe('/convention-a?x=1')
  })

  it.each([
    null,
    '',
    'https://evil.test',
    '//evil.test',
    '/\\evil.test',
    '/\t/evil.test',
    '/\n/evil.test',
    '/\r\n/evil.test',
    '/.//evil.test',
    '/..//evil.test',
    '/%2e//evil.test',
    // No address at all: the browser cannot read it.
    '//[',
    '///[',
    'account',
  ])('sends %j to the account page', (value) => {
    expect(safeRedirect(value)).toBe('/account')
  })
})

describe('withRedirect', () => {
  it('carries the page to return to', () => {
    expect(loginPath('/convention-a')).toBe('/login?redirect=%2Fconvention-a')
    expect(withRedirect('/register', '/privacy')).toBe('/register?redirect=%2Fprivacy')
  })

  it('leaves the signed-in start page out', () => {
    expect(loginPath('/account')).toBe('/login')
  })
})
