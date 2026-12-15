import { describe, expect, it, vi } from 'vitest'
import { pictureSourceOf, verifyCheckoutPath, verifyPath, verifyShopPath } from './links'

const api = vi.hoisted(() => ({ picture: vi.fn() }))

vi.mock('../api/verification', () => ({ verificationPicture: api.picture }))

// A made-up token with little entropy, so that no secret scanner mistakes it for a key.
const TOKEN = 'verify-token-'.repeat(3)

// docs/specs/0030-shop-verification-link.md, V9: the address of each page carries the token.
describe('the addresses under a verification link', () => {
  it('carry the token after the # of each page', () => {
    expect(verifyPath(TOKEN)).toBe(`/verify#${TOKEN}`)
    expect(verifyShopPath(TOKEN)).toBe(`/verify/shop#${TOKEN}`)
    expect(verifyCheckoutPath(TOKEN, 'standard')).toBe(
      `/verify/checkout?ticketType=standard#${TOKEN}`,
    )
  })

  it('keep the token out of the path and the query', () => {
    for (const address of [
      verifyPath(TOKEN),
      verifyShopPath(TOKEN),
      verifyCheckoutPath(TOKEN, 'x'),
    ]) {
      const [before] = address.split('#')
      expect(before).not.toContain(TOKEN)
    }
  })
})

describe('the pictures under a verification link', () => {
  it('are read with the token, kept under a scope of their own', async () => {
    api.picture.mockResolvedValue({ body: new Blob(['x']) })
    const source = pictureSourceOf(TOKEN)

    await source.read('add-on', { fileId: 'f-1', variant: 'small' })

    expect(api.picture).toHaveBeenCalledWith('add-on', TOKEN, 'f-1', 'small')
    expect(source.scope[0]).toBe('shop-verification')
  })
})
