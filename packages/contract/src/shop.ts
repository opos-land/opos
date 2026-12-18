import { z } from 'zod'
import { tenantRoute, timestamp, uuid } from './common'
import { consentRoutes, documentRoutes, editionShopRoutes } from './edition-shop'

// What a convention sets before an edition sells anything (docs/specs/0002-shop-setup.md): the
// seller's details and the convention's own payment provider account, behind the shop permission.
// What each edition sets, behind its tickets permission, is in edition-shop.ts.

/** The payment providers OPOS has a module of; the fake one is loaded on local and dev alone. */
export const PAYMENT_PROVIDERS = ['fake', 'przelewy24', 'stripe'] as const

export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number]

/**
 * The condition of readiness an account that needs the org's confirmation that its provider
 * activated it misses until it is given (docs/specs/0031-confirm-a-provider-accounts-activation.md, A3).
 */
export const ACTIVATION_UNCONFIRMED = 'provider.activation-unconfirmed'

/** The one currency a convention sells in: every amount of its shop is of it. */
export const SHOP_CURRENCY = 'PLN'

/** A part of the seller's details: text when given, null to clear it, never an empty text. */
const part = (max: number) => z.string().trim().min(1).max(max).nullable()

/**
 * The seller's details: the legal entity that runs the convention and sells its tickets, and the
 * address a buyer writes to. They are complete once every part is set.
 */
export const putSellerSchema = z.strictObject({
  sellerName: part(200),
  sellerAddress: part(500),
  sellerRegistrationNumber: part(50),
  contactEmail: z.email().max(254).nullable(),
})

export type SellerDetails = z.infer<typeof putSellerSchema>

export const sellerSchema = z.object({
  sellerName: z.string().nullable(),
  sellerAddress: z.string().nullable(),
  sellerRegistrationNumber: z.string().nullable(),
  contactEmail: z.string().nullable(),
  /** The one currency the convention sells in. */
  currency: z.literal(SHOP_CURRENCY),
  complete: z.boolean(),
})

export type Seller = z.infer<typeof sellerSchema>

/** The most fields a provider's credentials have, and the longest a name and a value may be. */
const MAX_CREDENTIAL_FIELDS = 20

/**
 * The credentials of the convention's own account, as the fields its provider's module asks for.
 * They are checked with the provider, sealed and never answered again.
 */
export const putProviderAccountSchema = z.strictObject({
  provider: z.enum(PAYMENT_PROVIDERS),
  credentials: z.record(z.string().min(1).max(50), z.string().min(1).max(500)).refine(
    (fields) => {
      const count = Object.keys(fields).length
      return count >= 1 && count <= MAX_CREDENTIAL_FIELDS
    },
    { message: `Between 1 and ${MAX_CREDENTIAL_FIELDS} fields` },
  ),
})

/**
 * A connected account as the panel shows it: its provider, when it was connected, whether it is
 * ready to sell, and the conditions its provider's module names as missing while it is not.
 */
export const providerAccountSchema = z.object({
  provider: z.enum(PAYMENT_PROVIDERS),
  connectedAt: timestamp,
  /** Names this account: a replacement of it, even in the same moment, has another. */
  version: uuid(),
  ready: z.boolean(),
  missing: z.array(z.string()),
  /**
   * Whether the account needs the org's confirmation that its provider activated it, and when it
   * was given (docs/specs/0031-confirm-a-provider-accounts-activation.md); an account that needs
   * none is stored confirmed from when it was connected.
   */
  activationNeeded: z.boolean(),
  activationConfirmedAt: timestamp.nullable(),
})

/**
 * Gives or takes back the confirmation that the provider activated the live account, as the org
 * saw it: `version` names that account, and the confirmation of another, connected since, is
 * refused (docs/specs/0031-confirm-a-provider-accounts-activation.md, A2).
 */
export const putActivationSchema = z.strictObject({
  confirmed: z.boolean(),
  version: uuid(),
})

export type ProviderAccount = z.infer<typeof providerAccountSchema>

/**
 * The convention's account, or none while it has connected none; the providers this environment
 * has a module of, those an account may be connected to here; the address the API calls a
 * provider from, for a provider that answers only to the addresses entered in its panel; and the
 * address a provider sends its notifications to, for a provider that sends every notification of
 * an account to the one address entered in its dashboard.
 */
export const providerAccountStateSchema = z.object({
  account: providerAccountSchema.nullable(),
  providers: z.array(z.enum(PAYMENT_PROVIDERS)),
  callsFrom: z.string().nullable(),
  notificationAddresses: z.partialRecord(z.enum(PAYMENT_PROVIDERS), z.string()),
})

export type ProviderAccountState = z.infer<typeof providerAccountStateSchema>

export const shopContract = {
  seller: {
    get: tenantRoute
      .route({
        method: 'GET',
        path: '/shop/seller',
        summary: "The seller's details of the convention; needs shop>=read",
      })
      .output(sellerSchema),
    put: tenantRoute
      .route({
        method: 'PUT',
        path: '/shop/seller',
        summary:
          "Set the seller's details; needs shop=write, and they stay complete while a shop of the convention is open",
      })
      .input(z.object({ body: putSellerSchema }))
      .output(sellerSchema),
  },
  providerAccount: {
    get: tenantRoute
      .route({
        method: 'GET',
        path: '/shop/provider-account',
        summary:
          "The convention's payment provider account, without its credentials; needs shop>=read",
      })
      .output(providerAccountStateSchema),
    put: tenantRoute
      .route({
        method: 'PUT',
        path: '/shop/provider-account',
        summary:
          "Connect the convention's own payment provider account, in place of the one it had: the credentials are checked with the provider first; needs shop=write",
      })
      .input(z.object({ body: putProviderAccountSchema }))
      .output(providerAccountStateSchema),
    confirmActivation: tenantRoute
      .route({
        method: 'PUT',
        path: '/shop/provider-account/activation',
        summary:
          "Give or take back the org's confirmation that the provider verified the shop and activated the live account, for a provider whose module asks it (refused with provider.not-connected, provider.account-changed when the account was connected again since the org saw it, provider.activation-not-asked, and shop.open when taking it back while a shop is open); needs shop=write",
      })
      .input(z.object({ body: putActivationSchema }))
      .output(providerAccountStateSchema),
    remove: tenantRoute.route({
      method: 'DELETE',
      path: '/shop/provider-account',
      successStatus: 204,
      summary:
        'Disconnect the payment provider account and remove its credentials, while no shop of the convention is open; needs shop=write',
    }),
  },
  /**
   * The test account beside it, which takes no money: the fake provider's or a Przelewy24
   * sandbox's (docs/specs/0023-test-a-shop-with-a-test-account.md, T1-T5).
   */
  testProviderAccount: {
    get: tenantRoute
      .route({
        method: 'GET',
        path: '/shop/test-provider-account',
        summary: "The convention's test account, without its credentials; needs shop>=read",
      })
      .output(providerAccountStateSchema),
    put: tenantRoute
      .route({
        method: 'PUT',
        path: '/shop/test-provider-account',
        summary:
          "Connect the convention's test account, which takes no money, in place of the one it had: the credentials are checked with the provider first, and an account that takes money is refused; needs shop=write",
      })
      .input(z.object({ body: putProviderAccountSchema }))
      .output(providerAccountStateSchema),
    remove: tenantRoute.route({
      method: 'DELETE',
      path: '/shop/test-provider-account',
      successStatus: 204,
      summary:
        'Disconnect the test account and remove its credentials, while no shop of the convention is in test mode; needs shop=write',
    }),
  },
  edition: editionShopRoutes,
  documents: documentRoutes,
  consents: consentRoutes,
}
