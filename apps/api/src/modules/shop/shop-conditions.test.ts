import { describe, expect, it } from 'vitest'
import { missingForVerification, missingOf } from './shop-conditions'

describe('missingForVerification', () => {
  it('names the conditions of a link that do not hold, in the order the contract lists them', () => {
    expect(
      missingForVerification({
        'seller-details': false,
        'shop-terms': true,
        'privacy-policy': false,
      }),
    ).toEqual(['seller-details', 'privacy-policy'])
  })

  it('names none when every condition holds', () => {
    expect(
      missingForVerification({
        'seller-details': true,
        'shop-terms': true,
        'privacy-policy': true,
      }),
    ).toEqual([])
  })

  it('asks for no provider account, which opening the shop asks for', () => {
    const conditions = {
      'provider-account': false,
      'seller-details': true,
      'shop-terms': true,
      'privacy-policy': true,
    }
    expect(missingOf(conditions)).toEqual(['provider-account'])
    expect(missingForVerification(conditions)).toEqual([])
  })
})
