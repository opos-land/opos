import { describe, expect, it } from 'vitest'
import { type FoundTenant, TenantContextService } from './tenant-context.service'

const found = Promise.resolve<FoundTenant | undefined>(undefined)

describe('the lookup of a tenant kept for a request', () => {
  const context = new TenantContextService(undefined as never)

  it('is given back for the slug it was started for, and for no other', () => {
    context.run(() => {
      context.setTenantLookup('convention-a', found)

      expect(context.tenantLookup('convention-a')).toBe(found)
      expect(context.tenantLookup('convention-b')).toBeUndefined()
    })
  })

  it('is nothing in a request that started none', () => {
    context.run(() => {
      expect(context.tenantLookup('convention-a')).toBeUndefined()
    })
  })

  it('stays in the request that started it', () => {
    context.run(() => context.setTenantLookup('convention-a', found))

    context.run(() => {
      expect(context.tenantLookup('convention-a')).toBeUndefined()
    })
  })
})
