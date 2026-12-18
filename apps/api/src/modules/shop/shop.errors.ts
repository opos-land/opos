import {
  type AgeBand,
  MAX_DOCUMENT_VERSIONS,
  MAX_EDITION_CONSENTS,
  MAX_EDITION_DOCUMENTS,
  type ShopCondition,
  type VerificationCondition,
} from '@opos/contract'
import { ApiError } from '../../common/errors/api-error'

/** A change that an open shop of the convention forbids: the shop is closed first. */
export const shopOpen = () => new ApiError(409, 'shop.open', 'A shop of the convention is open')

/**
 * A shop of the convention is in test mode: its test account stays connected and ready
 * (docs/specs/0023-test-a-shop-with-a-test-account.md, T5).
 */
export const shopTesting = () =>
  new ApiError(409, 'shop.testing', 'A shop of the convention is in test mode')

/** A test starts only once the convention's test account is ready to sell (S1). */
export const testAccountNotReady = () =>
  new ApiError(409, 'shop.test-account-not-ready', 'The test account is not ready to sell')

/**
 * A payment of the convention is under way: an order awaits payment, expired a short while ago
 * with a payment attempt nobody confirmed, or has such an attempt started a short while ago. It
 * is confirmed with the account it started with, which is not disconnected until then, and gives
 * way to new credentials only where the payment loses nothing by it.
 */
export const paymentsUnderWay = () =>
  new ApiError(409, 'shop.payments-under-way', 'A payment of the convention is under way')

/**
 * The provider refused the credentials it was given: nothing of them is stored. Its `reason` goes
 * to the log alone.
 */
export const credentialsRefused = (reason: string) =>
  new ApiError(
    422,
    'provider.credentials-refused',
    'The provider refused the credentials',
    undefined,
    undefined,
    { reason },
  )

/** The provider did not answer: nothing is stored, and the org tries again. */
export const providerUnavailable = (reason: string) =>
  new ApiError(
    503,
    'provider.unavailable',
    'The payment provider is unavailable',
    undefined,
    { 'Retry-After': '30' },
    { expected: true, reason },
  )

/** The activation of an account is confirmed with an account connected (docs/specs/0031-confirm-a-provider-accounts-activation.md, A2). */
export const providerNotConnected = () =>
  new ApiError(409, 'provider.not-connected', 'No provider account is connected')

/** The provider's module asks no confirmation of its account's activation (docs/specs/0031-confirm-a-provider-accounts-activation.md, A1). */
export const activationNotAsked = () =>
  new ApiError(
    409,
    'provider.activation-not-asked',
    'The provider asks no confirmation that it activated the account',
  )

/** The account was connected again after the org saw the one it confirms (docs/specs/0031-confirm-a-provider-accounts-activation.md, A2). */
export const providerAccountChanged = () =>
  new ApiError(
    409,
    'provider.account-changed',
    'The provider account was connected again since the confirmation was read',
  )

/** Opening is refused while a condition is missing: the params name each one that is. */
export const shopNotReady = (missing: readonly ShopCondition[]) =>
  new ApiError(
    409,
    'shop.not-ready',
    'The shop cannot be opened yet',
    Object.fromEntries(missing.map((condition) => [condition, 'missing'])),
  )

/**
 * A verification link is issued only once what it needs is there: the params name each condition
 * that is missing (docs/specs/0030-shop-verification-link.md, I2).
 */
export const shopVerificationNotReady = (missing: readonly VerificationCondition[]) =>
  new ApiError(
    409,
    'shop.verification-not-ready',
    'The verification link cannot be issued yet',
    Object.fromEntries(missing.map((condition) => [condition, 'missing'])),
  )

/**
 * A first issue is refused while the shop has a link that opens: ending one is asked for with
 * `replace` (docs/specs/0030-shop-verification-link.md, I3).
 */
export const shopVerificationLinkExists = () =>
  new ApiError(
    409,
    'shop.verification-link-exists',
    'The shop already has a verification link: issue it with replace to end that one',
  )

/** A document a consent links stays until the consent lets go of it. */
export const documentInUse = () =>
  new ApiError(409, 'document.in-use', 'A consent links the document')

export const tooManyDocuments = () =>
  new ApiError(409, 'document.too-many', 'The edition holds the most documents it can', {
    limit: MAX_EDITION_DOCUMENTS,
  })

export const tooManyVersions = () =>
  new ApiError(409, 'document.too-many-versions', 'The document holds the most versions it can', {
    limit: MAX_DOCUMENT_VERSIONS,
  })

export const tooManyConsents = () =>
  new ApiError(409, 'consent.too-many', 'The edition holds the most consents it can', {
    limit: MAX_EDITION_CONSENTS,
  })

/**
 * The sentence of a consent an order accepted stays as that order's buyer saw it: another
 * sentence is a new consent. Not the refusal of a deletion, which is `consent.in-use`.
 */
export const consentAccepted = () =>
  new ApiError(409, 'consent.accepted', 'An order accepted the consent: its sentence stays')

/**
 * A band some ticket types still allow is blocked: no ticket type allows a blocked band
 * (docs/specs/0026-age-band-messages-and-blocks.md, A5). The params name the band and the ticket
 * types, hidden ones too, and count them for the plural of the message.
 */
export const ageBandAllowed = (band: AgeBand, ticketTypes: readonly string[]) =>
  new ApiError(409, 'shop.age-band-allowed', 'Ticket types still allow the age band', {
    band,
    count: ticketTypes.length,
    ticketTypes: ticketTypes.join(', '),
  })
