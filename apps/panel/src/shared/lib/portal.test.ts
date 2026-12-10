import { describe, expect, it } from 'vitest'
import { portalUrl } from './portal'

// The panel links the pages of the portal it was built with
// (docs/specs/0022-organizers-preview-an-edition-and-its-shop.md, N1).
describe('portalUrl', () => {
  it('names a page of the portal by its path', () => {
    expect(portalUrl('/convention-a/2027', 'https://opos.test')).toBe(
      'https://opos.test/convention-a/2027',
    )
  })

  it('takes a portal URL with a trailing slash as one without', () => {
    expect(portalUrl('/convention-a', 'https://opos.test/')).toBe('https://opos.test/convention-a')
  })

  it('reads the portal the panel was built with by default', () => {
    expect(portalUrl('/convention-a')).toBe('http://opos.localhost:5174/convention-a')
  })
})
