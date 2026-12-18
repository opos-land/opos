import { describe, expect, it } from 'vitest'
import { contract } from './index'
import {
  issuedVerificationLinkSchema,
  issueVerificationLinkSchema,
  shopVerificationLinkSchema,
  VERIFICATION_CONDITIONS,
} from './edition-shop'
import { openedShopVerificationSchema, shopVerificationContract } from './shop-verification'
import { errorCodes } from './errors'

// docs/specs/0030-shop-verification-link.md.

describe('the conditions of issuing a link', () => {
  it('are the seller, the shop terms and the privacy policy, and no provider account', () => {
    expect(VERIFICATION_CONDITIONS).toEqual(['seller-details', 'shop-terms', 'privacy-policy'])
  })

  it('are told as a yes or a no each', () => {
    const conditions = { 'seller-details': true, 'shop-terms': false, 'privacy-policy': true }
    const state = { opens: true, expiresAt: '2027-01-01T00:00:00.000Z', conditions }

    expect(shopVerificationLinkSchema.parse({ ...state, token: 'secret' })).toEqual(state)
    expect(
      shopVerificationLinkSchema.safeParse({ ...state, conditions: { 'seller-details': true } })
        .success,
    ).toBe(false)
  })
})

describe('the address of an issued link', () => {
  it('is told once with until when it opens, and holds the token after a #', () => {
    const issued = { link: 'https://opos.land/verify#abc', expiresAt: '2027-01-01T00:00:00.000Z' }
    expect(issuedVerificationLinkSchema.parse(issued)).toEqual(issued)
  })
})

describe('the routes of the verification link', () => {
  it('are the shop under the edition for the org and public routes for its holder', () => {
    expect(contract.shopVerification).toBe(shopVerificationContract)
    const edition = contract.shop.edition
    const own = [
      edition.verificationLink,
      edition.issueVerificationLink,
      edition.endVerificationLink,
    ].map((route) => ({
      tenant: route['~orpc'].meta.tenant,
      method: route['~orpc'].route.method,
      path: route['~orpc'].route.path,
    }))
    expect(own.map((route) => `${route.method} ${route.path}`)).toEqual([
      'GET /editions/{editionId}/shop/verification-link',
      'POST /editions/{editionId}/shop/verification-link',
      'DELETE /editions/{editionId}/shop/verification-link',
    ])
    expect(own.every((route) => route.tenant !== false)).toBe(true)
  })

  it('carry the token in the body, never in a path or a query, and are marked for the portal', () => {
    for (const route of Object.values(shopVerificationContract)) {
      const { meta, route: shape } = route['~orpc']
      expect(shape.method).toBe('POST')
      expect(shape.path).toMatch(/^\/public\/shop-verification\//)
      expect(meta.portal).toBe(true)
      expect(String(shape.path).replace(/\{(fileId|variant)\}/g, '')).not.toMatch(/token|[{?]/)
    }
    expect(shopVerificationContract.open['~orpc'].route.path).toBe('/public/shop-verification/open')
  })

  it('serves the pictures of merchandise, add-ons and partners', () => {
    const served = Object.entries(shopVerificationContract)
      .filter(([, route]) => route['~orpc'].meta.servesFile)
      .map(([, route]) => route['~orpc'].route.path)
    expect(served).toEqual([
      '/public/shop-verification/merchandise-files/{fileId}/{variant}',
      '/public/shop-verification/add-on-files/{fileId}/{variant}',
      '/public/shop-verification/partner-files/{fileId}/{variant}',
    ])
  })
})

describe('what a link opens', () => {
  it('names the convention by its slug, which its documents and logo are read by', () => {
    expect(openedShopVerificationSchema.shape.convention.shape.slug).toBeDefined()
  })
})

describe('the refusals of issuing a link', () => {
  it('name an open shop, the conditions that are missing and a link a first issue would end', () => {
    expect(errorCodes).toContain('shop.open')
    expect(errorCodes).toContain('shop.verification-not-ready')
    expect(errorCodes).toContain('shop.verification-link-exists')
  })

  // docs/specs/0030-shop-verification-link.md, I3 and N3: ending a live link is asked for.
  it('take whether the issue replaces a link, and nothing else', () => {
    const schema = issueVerificationLinkSchema
    expect(schema.parse({ replace: false })).toEqual({ replace: false })
    expect(schema.parse({ replace: true })).toEqual({ replace: true })
    expect(schema.safeParse({}).success).toBe(false)
    expect(schema.safeParse({ replace: 'yes' }).success).toBe(false)
    expect(schema.safeParse({ replace: true, token: 'x' }).success).toBe(false)
  })
})
