import { describe, expect, it } from 'vitest'
import { testTenantSlug } from './test-slugs'

describe('testTenantSlug', () => {
  it('names a slug with its prefix and sixteen hex digits, a new one each time', () => {
    const slug = testTenantSlug('api')

    expect(slug).toMatch(/^api-[0-9a-f]{16}$/)
    expect(testTenantSlug('api')).not.toBe(slug)
  })

  it('refuses a prefix that is not lowercase letters and digits', () => {
    expect(() => testTenantSlug('api|.*')).toThrow(/prefix/)
  })

  it('takes the longest prefix whose slug still fits a tenant, and refuses a longer one', () => {
    expect(testTenantSlug('a'.repeat(23))).toHaveLength(40)
    expect(() => testTenantSlug('a'.repeat(24))).toThrow(/prefix/)
  })
})
