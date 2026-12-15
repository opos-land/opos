import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openVerification, verificationPicture } from './verification'

const api = vi.hoisted(() => ({
  open: vi.fn(),
  merchandiseFile: vi.fn(),
  addOnFile: vi.fn(),
  partnerFile: vi.fn(),
}))

vi.mock('../../../shared/lib/api', () => ({
  accountApi: {
    shopVerification: Object.fromEntries(
      Object.entries(api).map(([route, call]) => [route, { call }]),
    ),
  },
}))

const TOKEN = 'a'.repeat(43)

beforeEach(() => vi.clearAllMocks())

// docs/specs/0030-shop-verification-link.md: the token goes in the body of every request.
describe('what a verification link asks of the API', () => {
  it('opens with the token in the body', async () => {
    api.open.mockResolvedValue({ expiresAt: 'x' })

    await openVerification(TOKEN)

    expect(api.open).toHaveBeenCalledWith({ body: { token: TOKEN } })
  })

  it.each([
    ['merchandise', 'merchandiseFile'],
    ['add-on', 'addOnFile'],
    ['partner', 'partnerFile'],
  ] as const)(
    'reads a %s picture with the token in the body, never in its address',
    async (kind, route) => {
      api[route].mockResolvedValue({ headers: {}, body: new Blob(['x']) })

      await verificationPicture(kind, TOKEN, 'file-1', 'small')

      expect(api[route]).toHaveBeenCalledWith({
        params: { fileId: 'file-1', variant: 'small' },
        body: { token: TOKEN },
      })
    },
  )
})
