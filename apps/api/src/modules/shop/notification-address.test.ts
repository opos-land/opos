import { describe, expect, it } from 'vitest'
import { notificationAddress } from './notification-address'

// docs/specs/0032-stripe.md, A1: the address an org enters in the provider's dashboard.
describe('the address a provider sends every notification of an account to', () => {
  it('follows the path of the API, with or without a slash at its end', () => {
    expect(notificationAddress('https://api.opos.test', 'stripe')).toBe(
      'https://api.opos.test/payments/stripe/notifications',
    )
    expect(notificationAddress('https://opos.test/api//', 'stripe')).toBe(
      'https://opos.test/api/payments/stripe/notifications',
    )
  })

  it('leaves out a query or a fragment of the API’s address, which would swallow the path', () => {
    expect(notificationAddress('https://api.opos.test/?from=env#setup', 'stripe')).toBe(
      'https://api.opos.test/payments/stripe/notifications',
    )
  })
})
