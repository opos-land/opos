import { type Credentials, type FailureReason } from '../provider'

/** The fields of the credentials an org gives to connect a Stripe account. */
export const FIELDS = {
  /** A restricted API key of the account: never a full-access secret key. */
  apiKey: 'apiKey',
  /** The signing secret of the webhook endpoint the org created for the API's address. */
  webhookSecret: 'webhookSecret',
} as const

/** A Stripe account, as its credentials name it. */
export interface StripeAccount {
  apiKey: string
  webhookSecret: string
  /** Whether its key is a live one: a sandbox's takes no money. */
  live: boolean
}

const RESTRICTED_KEY = /^rk_(live|test)_[A-Za-z0-9]+$/
const SIGNING_SECRET = /^whsec_[A-Za-z0-9+/=_-]+$/

/**
 * Reads the credentials an org gave, or undefined when they do not name an account: a restricted
 * key and a signing secret (docs/specs/0032-stripe.md, A1).
 */
export function accountOf(credentials: Credentials): StripeAccount | undefined {
  const apiKey = credentials[FIELDS.apiKey]?.trim()
  const webhookSecret = credentials[FIELDS.webhookSecret]?.trim()
  const mode = apiKey === undefined ? undefined : RESTRICTED_KEY.exec(apiKey)?.[1]
  if (!apiKey || !mode || !webhookSecret || !SIGNING_SECRET.test(webhookSecret)) return undefined
  return { apiKey, webhookSecret, live: mode === 'live' }
}

/**
 * Whether an account of these credentials takes real money: unless its key is a sandbox's
 * (A3). Read from the key alone, so that credentials short of another field are refused for what
 * they miss.
 */
export const takesMoney = (credentials: Credentials) =>
  !(credentials[FIELDS.apiKey]?.trim().startsWith('rk_test_') ?? false)

/**
 * Whether two sets of credentials name one account: the same key (A5). A new key of the same
 * account cannot be told from another account's without a call, so it waits as another would.
 */
export function sameAccount(one: Credentials, other: Credentials): boolean {
  const [first, second] = [accountOf(one), accountOf(other)]
  return first !== undefined && second !== undefined && first.apiKey === second.apiKey
}

/**
 * The codes of Stripe the shop reads a reason from: a decline code of a card's bank, or an error
 * code of the payment (T9). Any other is the general failure, and Stripe's own code and message
 * stay on the attempt.
 */
const REASONS: Readonly<Record<string, FailureReason>> = {
  card_declined: 'declined',
  generic_decline: 'declined',
  do_not_honor: 'declined',
  expired_card: 'declined',
  lost_card: 'declined',
  stolen_card: 'declined',
  fraudulent: 'declined',
  payment_intent_authentication_failure: 'declined',
  insufficient_funds: 'insufficient-funds',
  incorrect_cvc: 'wrong-code',
  invalid_cvc: 'wrong-code',
  incorrect_pin: 'wrong-code',
  payment_intent_payment_attempt_expired: 'timed-out',
  // A BLIK payment's.
  code_invalid: 'wrong-code',
  code_expired: 'timed-out',
  payment_limit_exceeded: 'declined',
  partner_generic_decline: 'declined',
  customer_declined: 'canceled',
  payment_method_provider_timeout: 'timed-out',
}

export const reasonOf = (code: string): FailureReason =>
  Object.hasOwn(REASONS, code) ? REASONS[code]! : 'failed'
