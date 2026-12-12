import { describe, expect, it } from 'vitest'
import {
  checkoutPath,
  conventionPath,
  editionPath,
  myOrderPath,
  resultPath,
  shopPath,
} from './routes'

describe("a convention's addresses", () => {
  it('puts the convention at the root of the portal, its edition and its shop under it', () => {
    expect(conventionPath('convention-a')).toBe('/convention-a')
    expect(editionPath('convention-a', '2027')).toBe('/convention-a/2027')
    expect(shopPath('convention-a', '2027')).toBe('/convention-a/2027/shop')
  })

  it("puts the moment of a preview into the shop's address", () => {
    expect(shopPath('convention-a', '2027', '2027-01-01T00:00:00.000Z')).toBe(
      '/convention-a/2027/shop?at=2027-01-01T00%3A00%3A00.000Z',
    )
    expect(shopPath('convention-a', '2027', null)).toBe('/convention-a/2027/shop')
  })

  it("puts the shop's checkout, with what it starts from and when, and an order's result under the shop", () => {
    expect(checkoutPath('convention-a', '2027', { ticketType: 'standard' })).toBe(
      '/convention-a/2027/shop/checkout?ticketType=standard',
    )
    expect(
      checkoutPath('convention-a', '2027', {
        ticketType: 'standard',
        at: '2027-01-01T00:00:00.000Z',
      }),
    ).toBe('/convention-a/2027/shop/checkout?ticketType=standard&at=2027-01-01T00%3A00%3A00.000Z')
    expect(checkoutPath('convention-a', '2027', { extends: 'order-1' })).toBe(
      '/convention-a/2027/shop/checkout?extends=order-1',
    )
    expect(resultPath('convention-a', '2027', 'order-1')).toBe(
      '/convention-a/2027/shop/result/order-1',
    )
  })
})

describe("an account's addresses", () => {
  it('puts an order of the account under its orders, by its convention', () => {
    expect(myOrderPath('convention-a', 'order-1')).toBe('/account/orders/convention-a/order-1')
  })
})
