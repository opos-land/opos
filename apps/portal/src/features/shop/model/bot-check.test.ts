import { createHash } from 'node:crypto'
import { type BotCheckChallenge } from '@opos/contract'
import { describe, expect, it } from 'vitest'
import { solveBotCheck } from './bot-check'

/** A challenge as the API issues one, hiding the number given. */
const challengeOf = (number: number, maxNumber = 1000): BotCheckChallenge => {
  const salt = `${'0f'.repeat(12)}-1797000000`
  return {
    algorithm: 'SHA-256',
    salt,
    challenge: createHash('sha256').update(`${salt}${number}`).digest('hex'),
    signature: 'e'.repeat(64),
    maxNumber,
  }
}

describe('the bot check', () => {
  it('finds the number the challenge hides and sends it with the salt and the signature', async () => {
    const challenge = challengeOf(737)

    expect(await solveBotCheck(challenge)).toBe(`pow1.${challenge.salt}.737.${'e'.repeat(64)}`)
  })

  it('finds the first and the last number it may hide', async () => {
    expect(await solveBotCheck(challengeOf(0))).toContain('.0.')
    expect(await solveBotCheck(challengeOf(1000))).toContain('.1000.')
  })

  // A challenge with nothing to find was not the API's: the order is not sent with a guess.
  it('fails a challenge whose number lies past its largest', async () => {
    await expect(solveBotCheck(challengeOf(1001))).rejects.toThrow()
  })
})
