import { describe, expect, it } from 'vitest'
import { Przelewy24Provider } from './przelewy24-provider'

const merchant = { merchantId: '1', posId: '1', crc: 'c', apiKey: 'k' }

// docs/specs/0031-confirm-a-provider-accounts-activation.md, A1: Przelewy24 activates an account
// only after it verified the shop, so only an account that is not a sandbox waits for the org.
describe('the confirmation Przelewy24 asks', () => {
  const module = new Przelewy24Provider()

  it('is asked of an account that is not a sandbox', () => {
    expect(module.needsActivationConfirmation({ ...merchant, sandbox: 'false' })).toBe(true)
  })

  it('is asked of credentials that do not say they are a sandbox, so that they are not taken as one', () => {
    expect(module.needsActivationConfirmation(merchant)).toBe(true)
  })

  it('is not asked of a sandbox account, which is active at once', () => {
    expect(module.needsActivationConfirmation({ ...merchant, sandbox: 'true' })).toBe(false)
  })
})
