import { PAYMENT_PROVIDERS } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import {
  askedFields,
  credentialsBody,
  emptyCredentials,
  missingMessage,
  PROVIDERS,
} from './providers'

describe('the payment providers the panel knows', () => {
  it('describes every provider of the contract, each with a name', () => {
    expect(Object.keys(PROVIDERS).sort()).toEqual([...PAYMENT_PROVIDERS].sort())
    for (const provider of PAYMENT_PROVIDERS) expect(PROVIDERS[provider].name).toBeTruthy()
  })

  it('asks the fake provider for its one field', () => {
    expect(PROVIDERS.fake.fields.map((field) => field.name)).toEqual(['account'])
    expect(emptyCredentials('fake')).toEqual({ account: '' })
  })

  it('carries the fields of the chosen provider, trimmed, and nothing else', () => {
    expect(credentialsBody('fake', { account: ' demo ', merchant: 'left from another' })).toEqual({
      provider: 'fake',
      credentials: { account: 'demo' },
    })
  })

  it('carries nothing while a field is empty', () => {
    expect(credentialsBody('fake', { account: '  ' })).toBeNull()
    expect(credentialsBody('fake', {})).toBeNull()
  })

  // A restricted key and the signing secret of the endpoint (docs/specs/0032-stripe.md, A1),
  // both typed blind; whether it takes money is the key's prefix, so a test account asks the same.
  it('asks Stripe for a restricted key and a signing secret alone', () => {
    expect(PROVIDERS.stripe.fields.map((field) => [field.name, field.kind ?? 'secret'])).toEqual([
      ['apiKey', 'secret'],
      ['webhookSecret', 'secret'],
    ])
    expect(askedFields('stripe', 'test')).toEqual(askedFields('stripe', 'live'))
    expect(credentialsBody('stripe', { apiKey: ' key ', webhookSecret: 'secret' }, 'test')).toEqual(
      { provider: 'stripe', credentials: { apiKey: 'key', webhookSecret: 'secret' } },
    )
    // Stripe answers any address: none is entered in its dashboard for its calls.
    expect(PROVIDERS.stripe.needsAddress).toBeFalsy()
    expect(PROVIDERS.stripe.readyNote).toBeTruthy()
    expect(missingMessage('stripe.credentials-invalid')).not.toBeNull()
  })

  // The merchant's and the point of sale's identifiers, the two keys, and the org's two answers.
  it('asks Przelewy24 for its identifiers, its keys and two answers of the org', () => {
    expect(
      PROVIDERS.przelewy24.fields.map((field) => [field.name, field.kind ?? 'secret']),
    ).toEqual([
      ['merchantId', 'text'],
      ['posId', 'text'],
      ['crc', 'secret'],
      ['apiKey', 'secret'],
      ['sandbox', 'choice'],
      ['abandonedPaymentEmailOff', 'choice'],
    ])
    // An answer is a no until it is ticked; nothing else is filled in.
    expect(emptyCredentials('przelewy24')).toEqual({
      merchantId: '',
      posId: '',
      crc: '',
      apiKey: '',
      sandbox: 'false',
      abandonedPaymentEmailOff: 'false',
    })
    // Przelewy24 answers only to the addresses entered in its panel: the org is shown which.
    expect(PROVIDERS.przelewy24.needsAddress).toBe(true)
    expect(PROVIDERS.fake.needsAddress).toBeFalsy()
    // Its access test checks neither the CRC key nor the merchant: a ready account says so.
    expect(PROVIDERS.przelewy24.readyNote).toBeTruthy()
    expect(PROVIDERS.fake.readyNote).toBeUndefined()
  })

  it('carries an answer of the org as a yes or a no, ticked or not', () => {
    const typed = { merchantId: ' 123 ', posId: '123', crc: 'c', apiKey: 'k' }

    expect(credentialsBody('przelewy24', typed)).toEqual({
      provider: 'przelewy24',
      credentials: {
        merchantId: '123',
        posId: '123',
        crc: 'c',
        apiKey: 'k',
        sandbox: 'false',
        abandonedPaymentEmailOff: 'false',
      },
    })
    expect(
      credentialsBody('przelewy24', { ...typed, abandonedPaymentEmailOff: 'true' })?.credentials,
    ).toMatchObject({ sandbox: 'false', abandonedPaymentEmailOff: 'true' })
    expect(credentialsBody('przelewy24', { ...typed, crc: ' ' })).toBeNull()
  })

  // docs/specs/0023-test-a-shop-with-a-test-account.md, T1: a test account takes no money, so a
  // Przelewy24 one is a sandbox account, and is not asked whether it is one.
  it('carries a Przelewy24 test account as a sandbox one, whatever was ticked', () => {
    const typed = { merchantId: '123', posId: '123', crc: 'c', apiKey: 'k', sandbox: 'false' }

    expect(credentialsBody('przelewy24', typed, 'test')?.credentials).toMatchObject({
      sandbox: 'true',
    })
    expect(askedFields('przelewy24', 'test').map((field) => field.name)).not.toContain('sandbox')
    expect(askedFields('przelewy24', 'live').map((field) => field.name)).toContain('sandbox')
    expect(askedFields('fake', 'test')).toEqual(PROVIDERS.fake.fields)
  })

  it('words the conditions it knows, and leaves another to its code', () => {
    expect(missingMessage('fake.not-ready')).not.toBeNull()
    expect(missingMessage('provider.not-loaded')).not.toBeNull()
    expect(missingMessage('credentials.unreadable')).not.toBeNull()
    expect(missingMessage('przelewy24.abandoned-payment-email-on')).not.toBeNull()
    expect(missingMessage('przelewy24.credentials-invalid')).not.toBeNull()
    expect(missingMessage('provider.activation-unconfirmed')).not.toBeNull()
    expect(missingMessage('przelewy24.something-new')).toBeNull()
  })
})
