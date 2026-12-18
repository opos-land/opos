import { describe, expect, it } from 'vitest'
import { errorCodes } from './errors'
import { editionShopSchema } from './edition-shop'
import { contract } from './index'
import {
  PAYMENT_PROVIDERS,
  providerAccountSchema,
  providerAccountStateSchema,
  putActivationSchema,
  putProviderAccountSchema,
  putSellerSchema,
  sellerSchema,
} from './shop'

const seller = {
  sellerName: 'Convention A Foundation',
  sellerAddress: 'ul. Przykładowa 1, 00-001 Warszawa',
  sellerRegistrationNumber: 'KRS 0000000000',
  contactEmail: 'shop@convention-a.test',
}

const refused = (result: { success: boolean }) => expect(result.success).toBe(false)

describe("the seller's details", () => {
  it('are the name, the address, the register or tax number and the contact address', () => {
    expect(Object.keys(putSellerSchema.shape).sort()).toEqual(Object.keys(seller).sort())
  })

  it('are trimmed, and a part is cleared with null', () => {
    expect(
      putSellerSchema.parse({
        ...seller,
        sellerName: '  Convention A Foundation ',
        contactEmail: null,
      }),
    ).toEqual({ ...seller, contactEmail: null })
  })

  it.each([
    ['a part left out', { sellerName: undefined }],
    ['an empty name', { sellerName: '' }],
    ['a name of spaces alone', { sellerName: '   ' }],
    ['a name over 200 characters', { sellerName: 'n'.repeat(201) }],
    ['an address over 500 characters', { sellerAddress: 'a'.repeat(501) }],
    ['a number over 50 characters', { sellerRegistrationNumber: '1'.repeat(51) }],
    ['a contact that is no email address', { contactEmail: 'shop' }],
    ['a currency of its own', { currency: 'EUR' }],
  ])('refuse %s', (_, change) => {
    refused(putSellerSchema.safeParse({ ...seller, ...change }))
  })

  it('answer whether they are complete, and the currency the convention sells in', () => {
    expect(Object.keys(sellerSchema.shape).sort()).toEqual(
      [...Object.keys(seller), 'complete', 'currency'].sort(),
    )
    refused(sellerSchema.safeParse({ ...seller, complete: true, currency: 'EUR' }))
  })
})

describe('the provider account', () => {
  it('names a provider OPOS has a module of', () => {
    expect([...PAYMENT_PROVIDERS]).toEqual(['fake', 'przelewy24', 'stripe'])
    refused(putProviderAccountSchema.safeParse({ provider: 'cash', credentials: { key: 'value' } }))
  })

  it('takes the credentials as the fields its provider asks for', () => {
    const body = { provider: 'fake', credentials: { account: 'demo' } }

    expect(putProviderAccountSchema.parse(body)).toEqual(body)
  })

  it.each([
    ['no credentials', { provider: 'fake' }],
    ['credentials with no field', { provider: 'fake', credentials: {} }],
    ['an empty value', { provider: 'fake', credentials: { account: '' } }],
    [
      'a value over 500 characters',
      { provider: 'fake', credentials: { account: 'x'.repeat(501) } },
    ],
    [
      'more than 20 fields',
      {
        provider: 'fake',
        credentials: Object.fromEntries(Array.from({ length: 21 }, (_, n) => [`f${n}`, 'v'])),
      },
    ],
    [
      'a field of its own beside them',
      { provider: 'fake', credentials: { account: 'a' }, ready: true },
    ],
  ])('refuses %s', (_, body) => {
    refused(putProviderAccountSchema.safeParse(body))
  })

  // The credentials are given and never answered: an answer names the provider, when the account
  // was connected and whether it is ready to sell.
  it('answers nothing of the credentials', () => {
    expect(Object.keys(providerAccountSchema.shape).sort()).toEqual([
      'activationConfirmedAt',
      'activationNeeded',
      'connectedAt',
      'missing',
      'provider',
      'ready',
      'version',
    ])
    const parsed = providerAccountSchema.parse({
      provider: 'fake',
      connectedAt: '2027-06-01T08:00:00.000Z',
      version: '0b7a3f55-6e2d-4a0e-9b1c-5d3c1f7e2a10',
      ready: true,
      missing: [],
      activationNeeded: false,
      activationConfirmedAt: '2027-06-01T08:00:00.000Z',
      credentials: { account: 'demo' },
    })
    expect(parsed).not.toHaveProperty('credentials')
  })
})

describe('the state of the provider account', () => {
  it('names the providers the environment has a module of, beside the account or none', () => {
    expect(Object.keys(providerAccountStateSchema.shape).sort()).toEqual([
      'account',
      'callsFrom',
      'notificationAddresses',
      'providers',
    ])
    const state = { account: null, providers: ['fake'], callsFrom: null, notificationAddresses: {} }
    expect(providerAccountStateSchema.parse(state)).toEqual(state)
    refused(providerAccountStateSchema.safeParse({ ...state, providers: ['cash'] }))
    refused(providerAccountStateSchema.safeParse({ account: null, callsFrom: null }))
    refused(providerAccountStateSchema.safeParse({ ...state, notificationAddresses: undefined }))
  })

  // A provider that answers only to the addresses entered in its panel: the org reads here which
  // one to enter, where the environment has one.
  it('tells the address the API calls a provider from, or none', () => {
    const state = {
      account: null,
      providers: ['przelewy24'],
      callsFrom: '203.0.113.7',
      notificationAddresses: {},
    }

    expect(providerAccountStateSchema.parse(state)).toEqual(state)
    refused(providerAccountStateSchema.safeParse({ account: null, providers: [] }))
  })

  // A provider that sends every notification of an account to the one address the org enters in
  // its dashboard (docs/specs/0032-stripe.md, A1): the org reads here which one.
  it('tells the address a provider sends its notifications to, for those that need one', () => {
    const state = {
      account: null,
      providers: ['fake', 'stripe'],
      callsFrom: null,
      notificationAddresses: { stripe: 'https://api.test/payments/stripe/notifications' },
    }

    expect(providerAccountStateSchema.parse(state)).toEqual(state)
    refused(
      providerAccountStateSchema.safeParse({
        ...state,
        notificationAddresses: { cash: 'https://api.test/payments/cash/notifications' },
      }),
    )
  })
})

// docs/specs/0031-confirm-a-provider-accounts-activation.md, A2.
describe("the confirmation of an account's activation", () => {
  const account = { confirmed: true, version: '0b7a3f55-6e2d-4a0e-9b1c-5d3c1f7e2a10' }

  it('is given or taken back with a yes or a no for the account version it was connected as, and nothing else', () => {
    expect(putActivationSchema.parse(account)).toEqual(account)
    refused(putActivationSchema.safeParse({ ...account, confirmed: 'yes' }))
    refused(putActivationSchema.safeParse({ confirmed: true }))
    refused(putActivationSchema.safeParse({ version: account.version }))
    refused(putActivationSchema.safeParse({ ...account, version: 'yesterday' }))
    refused(putActivationSchema.safeParse({ ...account, readyAt: null }))
  })

  it('is a route of the live account, and its refusals are listed', () => {
    const route = contract.shop.providerAccount.confirmActivation['~orpc'].route
    expect(`${route.method} ${route.path}`).toBe('PUT /shop/provider-account/activation')
    expect(errorCodes).toContain('provider.not-connected')
    expect(errorCodes).toContain('provider.activation-not-asked')
    expect(errorCodes).toContain('provider.account-changed')
  })
})

describe('the codes of the shop', () => {
  it.each(['shop.open', 'shop.not-ready', 'provider.credentials-refused', 'provider.unavailable'])(
    'list %s',
    (code) => {
      expect(errorCodes).toContain(code)
    },
  )
})

// docs/specs/0023-test-a-shop-with-a-test-account.md, T1-T2.
describe('the routes of the test account', () => {
  it('stand beside those of the real account, taking and answering the same', () => {
    const routes = Object.values(contract.shop.testProviderAccount).map(
      (procedure) => `${procedure['~orpc'].route.method} ${procedure['~orpc'].route.path}`,
    )

    expect(routes).toEqual([
      'GET /shop/test-provider-account',
      'PUT /shop/test-provider-account',
      'DELETE /shop/test-provider-account',
    ])
    expect(contract.shop.testProviderAccount.get['~orpc'].outputSchema).toBe(
      providerAccountStateSchema,
    )
  })
})

// docs/specs/0023-test-a-shop-with-a-test-account.md, S1 and T5.
describe('the test mode of a shop', () => {
  it('has codes of its own for a missing test account and for a shop that is testing', () => {
    expect(errorCodes).toContain('shop.test-account-not-ready')
    expect(errorCodes).toContain('shop.testing')
  })

  it('starts and ends on routes of its own, and the shop says how it stands', () => {
    const routes = [contract.shop.edition.startTesting, contract.shop.edition.endTesting].map(
      (procedure) => `${procedure['~orpc'].route.method} ${procedure['~orpc'].route.path}`,
    )

    expect(routes).toEqual([
      'POST /editions/{editionId}/shop/start-testing',
      'POST /editions/{editionId}/shop/end-testing',
    ])
    expect(Object.keys(editionShopSchema.shape)).toEqual(
      expect.arrayContaining(['testing', 'testingSince', 'testAccountReady', 'testOrders']),
    )
  })
})
