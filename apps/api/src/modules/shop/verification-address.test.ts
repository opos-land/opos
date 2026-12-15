import { describe, expect, it } from 'vitest'
import { verificationAddress } from './verification-address'

const TOKEN = 'a-token_of-43-characters-0123456789abcdefgh'

// docs/specs/0030-shop-verification-link.md, I4: the address of the link is the portal's /verify
// with the token after a #, whatever else the configured address of the portal carries.
describe('the address of a verification link', () => {
  it.each([
    ['a plain origin', 'http://localhost:5174', 'http://localhost:5174/verify#'],
    ['an origin with a trailing slash', 'https://opos.land/', 'https://opos.land/verify#'],
    ['an origin with a query', 'http://localhost:5174/?x=1', 'http://localhost:5174/verify#'],
    ['an origin with a fragment', 'https://opos.land/#top', 'https://opos.land/verify#'],
    ['an origin with a path', 'https://opos.land/portal/', 'https://opos.land/verify#'],
    ['an IPv6 origin', 'http://[::1]:5174', 'http://[::1]:5174/verify#'],
  ])('is made of %s', (_, portal, start) => {
    expect(verificationAddress(portal, TOKEN)).toBe(`${start}${TOKEN}`)
  })

  it('throws for an address of the portal that is none, before anything is changed', () => {
    expect(() => verificationAddress('not an address', TOKEN)).toThrow()
  })
})
