import { type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { type PaymentProvider } from '@opos/contract'

/** A field of the credentials a provider's module asks for. */
export interface CredentialField {
  name: string
  label: MessageDescriptor
  hint?: MessageDescriptor
  /**
   * How it is asked: a secret, typed blind, unless it says otherwise; a text shown as it is
   * typed; or a choice, an answer of the org that is a yes once ticked and a no until then.
   */
  kind?: 'secret' | 'text' | 'choice'
  /** What a test account always gives: the field is then not asked of it. */
  inTest?: string
}

/** The convention's real account, which takes money, or its test account, which takes none. */
export type AccountMode = 'live' | 'test'

/**
 * The providers as the panel shows them: a name and the fields of their credentials. Which of
 * them an account may be connected to is the API's to say, by environment.
 */
export const PROVIDERS: Record<
  PaymentProvider,
  {
    name: MessageDescriptor
    fields: CredentialField[]
    /** Whether it answers only to the addresses entered in its panel: the org is shown which. */
    needsAddress?: boolean
    /**
     * What an account ready to sell is told, where the provider's check of the credentials does
     * not cover all of them.
     */
    readyNote?: MessageDescriptor
  }
> = {
  fake: {
    name: msg`Fake provider (no real payments)`,
    fields: [
      {
        name: 'account',
        label: msg`Account`,
        hint: msg`Any text connects an account that is ready. The fake provider refuses “refused”, reports “not-ready” as not ready, and does not answer for “unavailable”.`,
      },
    ],
  },
  przelewy24: {
    name: msg`Przelewy24`,
    needsAddress: true,
    // Its access test takes the point of sale's identifier and the API key alone. The merchant
    // and the point of sale are the account: other ones wait until no payment is under way.
    readyNote: msg`The CRC key and the merchant ID are confirmed only by the first payment a buyer starts. You can correct the API key and the CRC key of this account at any time. A different merchant ID or point of sale ID is a different account: like any other account, you can give it only when no payment is under way.`,
    fields: [
      {
        name: 'merchantId',
        kind: 'text',
        label: msg`Merchant ID`,
        hint: msg`The number of the account, as Przelewy24’s panel shows it.`,
      },
      {
        name: 'posId',
        kind: 'text',
        label: msg`Point of sale ID`,
        hint: msg`The same number as the merchant ID, unless Przelewy24 gave the shop one of its own.`,
      },
      { name: 'crc', label: msg`CRC key` },
      {
        name: 'apiKey',
        label: msg`API key`,
        hint: msg`Przelewy24’s panel calls it the reports key.`,
      },
      {
        name: 'sandbox',
        kind: 'choice',
        label: msg`This is a sandbox account`,
        hint: msg`A sandbox account takes no real money, and connects only where none is taken.`,
        // A test account takes no money (docs/specs/0023-test-a-shop-with-a-test-account.md, T1).
        inTest: 'true',
      },
      {
        name: 'abandonedPaymentEmailOff',
        kind: 'choice',
        label: msg`Przelewy24’s own email with a link to finish an abandoned payment is off for this account`,
        hint: msg`It is off unless Przelewy24’s account manager turned it on. With it on, a buyer could pay for an order after its time ran out, so the account is ready to sell only once you confirm it is off.`,
      },
    ],
  },
  stripe: {
    name: msg`Stripe`,
    // Its check reads the account with the key alone. The key is the account: another key waits
    // until no payment is under way (docs/specs/0032-stripe.md, A4 and A5).
    readyNote: msg`The signing secret and the key’s other permissions are confirmed only by the first payment a buyer starts: try them with a test account before the shop opens. You can correct the signing secret of this account at any time. A different API key is a different account: like any other account, you can give it only when no payment is under way.`,
    fields: [
      {
        name: 'apiKey',
        label: msg`Restricted API key`,
        hint: msg`A restricted key from Stripe’s dashboard, which starts with rk_live_, or rk_test_ for a sandbox, which takes no real money. It needs write access to Checkout Sessions and PaymentIntents, and read access to charges and the balance. A full-access secret key is refused. In the same account, turn on cards and BLIK in its payment methods settings: Stripe’s page offers only those of the two that are on.`,
      },
      {
        name: 'webhookSecret',
        label: msg`Webhook signing secret`,
        hint: msg`In Stripe’s dashboard, add a webhook endpoint at the web address above, listening to the events checkout.session.completed and payment_intent.payment_failed, and paste its signing secret here. It starts with whsec_.`,
      },
    ],
  },
}

export const emptyCredentials = (provider: PaymentProvider): Record<string, string> =>
  Object.fromEntries(
    PROVIDERS[provider].fields.map((field) => [field.name, field.kind === 'choice' ? 'false' : '']),
  )

/** The fields an account of the mode is asked for. */
export const askedFields = (provider: PaymentProvider, mode: AccountMode): CredentialField[] =>
  PROVIDERS[provider].fields.filter((field) => mode === 'live' || field.inTest === undefined)

/** The body that connects an account, or null while a field of the provider is empty. */
export function credentialsBody(
  provider: PaymentProvider,
  values: Record<string, string>,
  mode: AccountMode = 'live',
) {
  const credentials: Record<string, string> = {}
  for (const { name, kind, inTest } of PROVIDERS[provider].fields) {
    // An answer of the org is a yes once ticked and a no until then: never an empty field.
    const value =
      mode === 'test' && inTest !== undefined
        ? inTest
        : kind === 'choice'
          ? values[name] === 'true'
            ? 'true'
            : 'false'
          : values[name]?.trim()
    if (!value) return null
    credentials[name] = value
  }
  return Object.keys(credentials).length > 0 ? { provider, credentials } : null
}

const MISSING: Record<string, MessageDescriptor> = {
  'fake.not-ready': msg`The fake provider reports this account as not ready.`,
  'provider.not-loaded': msg`This environment cannot reach the provider of this account.`,
  'credentials.unreadable': msg`The stored credentials can no longer be read. Give them again.`,
  'przelewy24.abandoned-payment-email-on': msg`It is not confirmed that Przelewy24’s own email for an abandoned payment is off. Give the credentials again once it is.`,
  'provider.activation-unconfirmed': msg`It is not confirmed that the provider verified the shop’s web address and activated the account. Confirm it below once it has.`,
  'przelewy24.credentials-invalid': msg`The stored credentials do not name a Przelewy24 account. Give them again.`,
  'stripe.credentials-invalid': msg`The stored credentials do not name a Stripe account. Give them again.`,
}

/** What a condition of readiness says, or null for one this panel does not know yet. */
export const missingMessage = (code: string): MessageDescriptor | null =>
  Object.hasOwn(MISSING, code) ? MISSING[code]! : null
