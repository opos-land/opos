import { describe, expect, it } from 'vitest'
import {
  myOrderSchema,
  myOrdersContract,
  openedOrderLinkSchema,
  orderLinksContract,
  orderLinkTokenSchema,
} from './buyer-orders'
import { contract } from './index'
import { ORDER_EMAIL_KINDS, ORG_EMAIL_KINDS } from './orders'

// docs/specs/0009-buyer-self-service.md: the order link, K1-K4.

const order = {
  number: 'ABCDEFGHJK',
  status: 'paid',
  placedAt: '2027-05-01T10:00:00.000Z',
  convention: { slug: 'pyrkon', name: 'Pyrkon', timezone: 'Europe/Warsaw' },
  edition: {
    slug: '2027',
    name: 'Pyrkon 2027',
    startsAt: '2027-06-01T08:00:00.000Z',
    endsAt: '2027-06-03T18:00:00.000Z',
  },
  lines: [
    {
      kind: 'ticket',
      name: 'Standard',
      variant: [],
      quantity: 1,
      amountMinor: 12000,
      handedOutAt: null,
    },
  ],
  totalMinor: 12000,
  currency: 'PLN',
  qrCode: 'A'.repeat(32),
  pickupInformation: null,
  test: false,
  seller: null,
}

describe('the token of an order link', () => {
  it('is a text of 20 to 200 characters', () => {
    expect(orderLinkTokenSchema.safeParse('a'.repeat(43)).success).toBe(true)
    for (const token of ['', 'a'.repeat(19), 'a'.repeat(201), 42, null]) {
      expect(orderLinkTokenSchema.safeParse(token).success, String(token)).toBe(false)
    }
  })

  it('travels in the body of a request, never in an address of the API', () => {
    for (const route of Object.values(orderLinksContract)) {
      const { method, path } = route['~orpc'].route
      expect(method).toBe('POST')
      expect(path).not.toMatch(/[{?]/)
    }
    expect(contract.orderLinks).toBe(orderLinksContract)
  })
})

describe('what an order link opens', () => {
  it('is the order as its page shows it, or only that the link expired', () => {
    expect(openedOrderLinkSchema.parse({ state: 'valid', order })).toEqual({
      state: 'valid',
      order,
    })
    expect(openedOrderLinkSchema.parse({ state: 'expired' })).toEqual({ state: 'expired' })
  })

  // docs/specs/0025-account-orders-across-conventions.md, Q3 and Q9: each line tells when it was
  // handed out, or that it was not.
  it('tells of each line when it was handed out', () => {
    const [line] = order.lines
    const entered = { ...order, lines: [{ ...line, handedOutAt: '2027-06-01T08:15:00.000Z' }] }
    expect(openedOrderLinkSchema.parse({ state: 'valid', order: entered })).toEqual({
      state: 'valid',
      order: entered,
    })
    const untold = { ...order, lines: [{ ...line, handedOutAt: undefined }] }
    expect(openedOrderLinkSchema.safeParse({ state: 'valid', order: untold }).success).toBe(false)
  })

  // docs/specs/0029-seller-details-on-the-shops-pages.md, R6: the order names its seller, or none.
  it('tells the seller of the order, or that it names none', () => {
    const unnamed = { ...order, seller: undefined }
    expect(openedOrderLinkSchema.safeParse({ state: 'valid', order: unnamed }).success).toBe(false)
  })

  // K2 and the spec's tests: the page of a link carries no email address.
  it('carries nothing of the buyer or the ticket holder', () => {
    const opened = openedOrderLinkSchema.parse({
      state: 'valid',
      order: { ...order, email: 'buyer@example.test', holderName: 'Ada' },
    })

    expect(JSON.stringify(opened)).not.toMatch(/buyer@example\.test|Ada/)
    // An expired link shows nothing of the order.
    expect(openedOrderLinkSchema.parse({ state: 'expired', order })).toEqual({ state: 'expired' })
  })
})

describe('the email with a fresh order link', () => {
  it('is an email of an order, for its buyer', () => {
    expect(ORDER_EMAIL_KINDS).toContain('order-link')
    expect(ORG_EMAIL_KINDS).not.toContain('order-link')
    // And so is the reminder before the edition (docs/specs/0011-pre-edition-reminder.md).
    expect(ORDER_EMAIL_KINDS).toContain('pre-edition-reminder')
    expect(ORG_EMAIL_KINDS).not.toContain('pre-edition-reminder')
  })
})

// docs/specs/0009-buyer-self-service.md, U1-U4.
describe("an account's orders in a convention", () => {
  const mine = {
    id: '0198c1a0-0000-7000-8000-000000000001',
    number: 'ABCDEFGHJK',
    status: 'paid',
    placedAt: '2027-05-01T10:00:00.000Z',
    holdEndsAt: null,
    payable: false,
    holderName: 'Ada',
    edition: { id: '0198c1a0-0000-7000-8000-000000000002', slug: '2027', name: 'Pyrkon 2027' },
    lines: order.lines,
    totalMinor: 12000,
    currency: 'PLN',
    bought: {
      ticketTypeId: '0198c1a0-0000-7000-8000-000000000003',
      addOnIds: [],
      itemIds: [],
    },
    test: false,
    qrCode: null,
    pickupInformation: null,
    seller: null,
  }

  it('are listed with what each holds and what "Buy more" would add to', () => {
    expect(myOrderSchema.parse(mine)).toEqual(mine)
    // A test order is marked (docs/specs/0023-test-a-shop-with-a-test-account.md, O4).
    expect(myOrderSchema.safeParse({ ...mine, test: undefined }).success).toBe(false)
    // The order names its seller, or none (docs/specs/0029-seller-details-on-the-shops-pages.md, R6).
    expect(myOrderSchema.safeParse({ ...mine, seller: undefined }).success).toBe(false)
    // An order that is not paid adds to nothing.
    const awaiting = {
      ...mine,
      status: 'awaiting-payment',
      holdEndsAt: '2027-05-01T10:30:00.000Z',
      payable: true,
      bought: null,
    }
    expect(myOrderSchema.parse(awaiting)).toEqual(awaiting)
    // Whether "Pay now" would start an attempt is the shop's to say, by its own clock.
    expect(myOrderSchema.safeParse({ ...awaiting, payable: undefined }).success).toBe(false)
    // A paid order an org moved to another address is listed with no "Buy more".
    const passedOn = { ...mine, bought: null }
    expect(myOrderSchema.parse(passedOn)).toEqual(passedOn)
    // The QR code and the pick-up information are told, or told to be none
    // (docs/specs/0025-account-orders-across-conventions.md, Q1 and Q8).
    const held = { ...mine, qrCode: 'A'.repeat(32), pickupInformation: 'At the desk.' }
    expect(myOrderSchema.parse(held)).toEqual(held)
    for (const field of ['qrCode', 'pickupInformation']) {
      expect(myOrderSchema.safeParse({ ...mine, [field]: undefined }).success, field).toBe(false)
    }
    expect(JSON.stringify(myOrderSchema.parse({ ...mine, email: 'a@b.test' }))).not.toMatch(/a@b/)
  })

  it('are read and acted on under the tenant, by the account they belong to', () => {
    expect(contract.myOrders).toBe(myOrdersContract)
    expect(myOrdersContract.list['~orpc'].route).toMatchObject({
      method: 'GET',
      path: '/orders/mine',
    })
    // Its confirmation is not sent again at the account's asking
    // (docs/specs/0025-account-orders-across-conventions.md, A12).
    expect(Object.keys(myOrdersContract)).toEqual(['list'])
    for (const route of Object.values(myOrdersContract)) {
      expect(route['~orpc'].meta).toMatchObject({ tenant: true })
    }
  })
})
