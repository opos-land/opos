import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { passBotCheck } from './shop'

const api = vi.hoisted(() => ({ challenge: vi.fn() }))

vi.mock('../../../shared/lib/api', () => ({
  accountApi: { public: { botCheckChallenge: { call: api.challenge } } },
  tenantApi: () => ({}),
}))

beforeEach(() => vi.clearAllMocks())

describe('the bot check of placing an order', () => {
  it('asks the API for a challenge and answers the token of its solution', async () => {
    const salt = `${'0a'.repeat(12)}-1797000000`
    api.challenge.mockResolvedValue({
      algorithm: 'SHA-256',
      salt,
      challenge: createHash('sha256').update(`${salt}42`).digest('hex'),
      signature: 'f'.repeat(64),
      maxNumber: 100,
    })

    expect(await passBotCheck()).toBe(`pow1.${salt}.42.${'f'.repeat(64)}`)
    expect(api.challenge).toHaveBeenCalledTimes(1)
  })

  it('fails when no challenge can be had', async () => {
    api.challenge.mockRejectedValue(new Error('Failed to fetch'))

    await expect(passBotCheck()).rejects.toThrow('Failed to fetch')
  })
})
