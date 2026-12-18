import { createHash } from 'node:crypto'
import {
  BOT_CHECK_STAND_IN,
  botCheckChallengeSchema,
  botCheckToken,
  type BotCheckChallenge,
} from '@opos/contract'
import { describe, expect, it } from 'vitest'
import {
  BOT_CHECK_MAX_NUMBER,
  BOT_CHECK_TTL_MS,
  botCheckKey,
  botCheckOf,
  ProofOfWorkBotCheck,
  STAND_IN_TOKEN,
} from './bot-check'

const key = botCheckKey('s'.repeat(64))

/** Finds the number the way the portal does: by trying each one from zero. */
const solve = (challenge: BotCheckChallenge) => {
  for (let number = 0; number <= challenge.maxNumber; number++) {
    const digest = createHash('sha256').update(`${challenge.salt}${number}`).digest('hex')
    if (digest === challenge.challenge) return number
  }
  throw new Error('unsolved')
}

/** A check whose clock the test moves, and a solved token of a challenge it issued. */
function checked(options: { standIn?: boolean; maxNumber?: number } = {}) {
  let now = Date.UTC(2026, 11, 18, 12)
  const check = new ProofOfWorkBotCheck(key, {
    standIn: options.standIn ?? false,
    maxNumber: options.maxNumber ?? 200,
    now: () => now,
  })
  return {
    check,
    solved: () => {
      const challenge = check.challenge()
      return { challenge, token: botCheckToken(challenge, solve(challenge)) }
    },
    pass: (ms: number) => {
      now += ms
    },
  }
}

describe('the bot check', () => {
  // The API tests and the e2e fixtures place orders with it on local and dev.
  it('takes the stand-in token the contract names', () => {
    expect(STAND_IN_TOKEN).toBe(BOT_CHECK_STAND_IN)
  })

  it('issues a challenge the contract takes, with a number the portal can find', () => {
    const { check } = checked()
    const challenge = check.challenge()

    expect(botCheckChallengeSchema.parse(challenge)).toEqual(challenge)
    expect(challenge.maxNumber).toBe(200)
    expect(solve(challenge)).toBeLessThanOrEqual(200)
    expect(check.challenge().salt).not.toBe(challenge.salt)
  })

  it('passes a solved challenge it issued, once', async () => {
    const { check, solved } = checked()
    const { token } = solved()

    expect(await check.verify(token)).toBe(true)
    // A solution is spent by its first order: a script cannot place many with one.
    expect(await check.verify(token)).toBe(false)
  })

  it('passes nothing once the challenge expired', async () => {
    const { check, solved, pass } = checked()
    const { token } = solved()

    pass(BOT_CHECK_TTL_MS + 1)

    expect(await check.verify(token)).toBe(false)
  })

  it('passes no wrong number, no other salt and no challenge another key signed', async () => {
    const { check, solved } = checked()
    const { challenge } = solved()
    const number = solve(challenge)
    const other = new ProofOfWorkBotCheck(botCheckKey('o'.repeat(64)), {
      standIn: false,
      maxNumber: 200,
    })
    const foreign = other.challenge()

    expect(await check.verify(botCheckToken(challenge, number + 1))).toBe(false)
    expect(
      await check.verify(botCheckToken({ ...challenge, salt: check.challenge().salt }, number)),
    ).toBe(false)
    expect(await check.verify(botCheckToken(foreign, solve(foreign)))).toBe(false)
    expect(await check.verify(botCheckToken(challenge, number))).toBe(true)
  })

  // The expiry is in the salt the signature covers; one later than a challenge lives is no
  // challenge this process issued, as from a clock far ahead.
  it('passes no challenge that expires later than a challenge lives', async () => {
    const { check } = checked()
    const ahead = new ProofOfWorkBotCheck(key, {
      standIn: false,
      maxNumber: 200,
      now: () => Date.UTC(2026, 11, 18, 12) + 2 * BOT_CHECK_TTL_MS,
    })
    const challenge = ahead.challenge()

    expect(await check.verify(botCheckToken(challenge, solve(challenge)))).toBe(false)
  })

  it('passes no token of another shape', async () => {
    const { check } = checked()

    for (const token of ['', 'pow1', 'pow1...', `pow1.${'a'.repeat(24)}-1.1.${'b'.repeat(64)}`]) {
      expect(await check.verify(token)).toBe(false)
    }
  })

  it('forgets a spent solution once it expired, and still refuses it', async () => {
    const { check, solved, pass } = checked()
    const first = solved().token
    await check.verify(first)

    pass(BOT_CHECK_TTL_MS + 1)
    const second = solved().token

    expect(await check.verify(second)).toBe(true)
    expect(await check.verify(first)).toBe(false)
    expect(check.spentCount()).toBe(1)
  })

  it('takes the stand-in token only where the stand-in is allowed', async () => {
    expect(await checked({ standIn: true }).check.verify(STAND_IN_TOKEN)).toBe(true)
    expect(await checked({ standIn: true }).check.verify(`${STAND_IN_TOKEN} `)).toBe(false)
    expect(await checked({ standIn: false }).check.verify(STAND_IN_TOKEN)).toBe(false)
  })

  // Production runs the same proof of work as local and dev, and takes no stand-in token there.
  it('is the proof of work everywhere, with the stand-in on local and dev alone', async () => {
    for (const [OPOS_ENV, standIn] of [
      ['local', true],
      ['dev', true],
      ['production', false],
    ] as const) {
      const check = botCheckOf({ OPOS_ENV, INVITE_SECRET: 's'.repeat(64) })
      const challenge = check.challenge()

      expect(check).toBeInstanceOf(ProofOfWorkBotCheck)
      expect(challenge.maxNumber).toBe(BOT_CHECK_MAX_NUMBER)
      expect(await check.verify(STAND_IN_TOKEN)).toBe(standIn)
    }
  })

  it('derives its key from the secret, and a key of its own', () => {
    expect(botCheckKey('s'.repeat(64))).toEqual(key)
    expect(botCheckKey('t'.repeat(64))).not.toEqual(key)
    expect(Buffer.from('s'.repeat(64)).includes(key)).toBe(false)
    expect(key).toHaveLength(32)
  })
})
