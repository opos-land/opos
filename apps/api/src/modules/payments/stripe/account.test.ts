import { describe, expect, it } from 'vitest'
import { accountOf, FIELDS, reasonOf, sameAccount, takesMoney } from './account'

// The credentials of a Stripe account (docs/specs/0032-stripe.md, A1, A3, A5) and the reasons a
// buyer reads (T9). Keys are built from their parts, so that no string here looks like one.

const key = (mode: string, rest = 'a1B2c3D4e5F6g7H8') => ['rk', mode, rest].join('_')
const secret = ['whsec', 'a1B2c3D4e5F6'].join('_')
const credentials = (apiKey: string, webhookSecret = secret) => ({
  [FIELDS.apiKey]: apiKey,
  [FIELDS.webhookSecret]: webhookSecret,
})

describe('the credentials of a Stripe account', () => {
  it('name an account by a restricted key and a signing secret, trimmed', () => {
    expect(accountOf(credentials(` ${key('live')} `, ` ${secret}\n`))).toEqual({
      apiKey: key('live'),
      webhookSecret: secret,
      live: true,
    })
    expect(accountOf(credentials(key('test')))).toMatchObject({ live: false })
  })

  it.each([
    ['a full-access secret key', credentials(['sk', 'live', 'a1B2c3D4e5F6g7H8'].join('_'))],
    ['a publishable key', credentials(['pk', 'live', 'a1B2c3D4e5F6g7H8'].join('_'))],
    ['a key of no mode', credentials(key('prod'))],
    ['a key with a space inside', credentials(key('live', 'a1B2 c3D4'))],
    ['a secret that is no signing secret', credentials(key('live'), 'a1B2c3D4e5F6')],
    ['no secret', { [FIELDS.apiKey]: key('live') }],
    ['nothing', {}],
  ])('name none with %s', (_case, given) => {
    expect(accountOf(given)).toBeUndefined()
  })

  it('take money unless the key is a sandbox’s, read from the key alone', () => {
    expect(takesMoney(credentials(key('live')))).toBe(true)
    expect(takesMoney(credentials(key('test')))).toBe(false)
    expect(takesMoney(credentials(key('test'), 'no secret'))).toBe(false)
    // Anything else is taken as money, and refused for what it misses.
    expect(takesMoney({})).toBe(true)
    expect(takesMoney(credentials(['sk', 'test', 'a1B2c3D4'].join('_')))).toBe(true)
  })

  it('are one account only with the same key, whatever the secret', () => {
    expect(
      sameAccount(credentials(key('live')), credentials(` ${key('live')}`, 'whsec_other')),
    ).toBe(true)
    expect(sameAccount(credentials(key('live')), credentials(key('live', 'z9Y8x7W6')))).toBe(false)
    expect(sameAccount(credentials(key('live')), credentials(key('test')))).toBe(false)
    expect(sameAccount({}, {})).toBe(false)
  })
})

describe('the reason a buyer reads of a payment Stripe reports failed', () => {
  it.each([
    ['card_declined', 'declined'],
    ['generic_decline', 'declined'],
    ['do_not_honor', 'declined'],
    ['expired_card', 'declined'],
    ['lost_card', 'declined'],
    ['stolen_card', 'declined'],
    ['fraudulent', 'declined'],
    ['payment_intent_authentication_failure', 'declined'],
    ['insufficient_funds', 'insufficient-funds'],
    ['incorrect_cvc', 'wrong-code'],
    ['invalid_cvc', 'wrong-code'],
    ['incorrect_pin', 'wrong-code'],
    ['payment_intent_payment_attempt_expired', 'timed-out'],
    ['payment_intent_payment_attempt_failed', 'failed'],
    // The decline codes of a BLIK payment.
    ['code_invalid', 'wrong-code'],
    ['code_expired', 'timed-out'],
    ['payment_limit_exceeded', 'declined'],
    ['partner_generic_decline', 'declined'],
    ['customer_declined', 'canceled'],
    ['payment_method_provider_timeout', 'timed-out'],
    // A code the module does not know is the general failure.
    ['something_new', 'failed'],
    ['', 'failed'],
  ])('reads %s as %s', (code, reason) => {
    expect(reasonOf(code)).toBe(reason)
  })
})
