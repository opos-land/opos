import {
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto'
import { BOT_CHECK_STAND_IN, type BotCheckChallenge } from '@opos/contract'
import { type Env } from '../../config/env'

export const BOT_CHECK = Symbol('BOT_CHECK')

/**
 * The check that an order is placed by a person (docs/specs/0004-checkout-and-orders.md, O4, Q3):
 * the API issues a challenge, the portal solves it and hands over the token, and the API verifies
 * it. Verifying never runs inside a transaction.
 */
export interface BotCheck {
  challenge(): BotCheckChallenge
  verify(token: string, clientAddress: string): Promise<boolean>
}

/** The token the stand-in passes on local and dev; any other fails, so a failed check has a test. */
export const STAND_IN_TOKEN = BOT_CHECK_STAND_IN

/**
 * The largest number a challenge hides: a browser tries half as many hashes on average, under a
 * second on a phone. A script that hashes natively pays milliseconds: the check makes every order
 * fetch and solve a challenge of its own, and the limits on placing orders do the rest.
 */
export const BOT_CHECK_MAX_NUMBER = 50_000

/** How long a challenge can be solved and sent: the time of a buyer who opens the summary and waits. */
export const BOT_CHECK_TTL_MS = 10 * 60_000

const TOKEN = /^pow1\.([0-9a-f]{24}-(\d{10}))\.(\d{1,9})\.([0-9a-f]{64})$/

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

/**
 * The key that signs the challenges, derived from INVITE_SECRET under a label of its own: no
 * secret of the deployment is added, and nothing signed with one key passes for the other
 * (docs/adr/0190-check-for-bots-with-a-proof-of-work-the-api-issues.md).
 */
export const botCheckKey = (secret: string) =>
  Buffer.from(hkdfSync('sha256', secret, 'opos', 'opos bot check challenge', 32))

/**
 * A proof of work, as ALTCHA does it: a challenge is the SHA-256 of a random salt with a secret
 * number appended, signed with the API's key. Solving it costs the browser the hashes up to the
 * number; verifying costs the API two. Each process remembers the solutions spent until they
 * expire, so a solution places one order on each replica at most.
 */
export class ProofOfWorkBotCheck implements BotCheck {
  private readonly spent = new Map<string, number>()
  private readonly standIn: boolean
  private readonly maxNumber: number
  private readonly now: () => number

  constructor(
    private readonly key: Buffer,
    options: { standIn: boolean; maxNumber?: number; now?: () => number },
  ) {
    this.standIn = options.standIn
    this.maxNumber = options.maxNumber ?? BOT_CHECK_MAX_NUMBER
    this.now = options.now ?? Date.now
  }

  challenge(): BotCheckChallenge {
    const expires = Math.ceil((this.now() + BOT_CHECK_TTL_MS) / 1000)
    const salt = `${randomBytes(12).toString('hex')}-${expires}`
    const challenge = sha256(`${salt}${randomInt(0, this.maxNumber + 1)}`)
    return {
      algorithm: 'SHA-256',
      salt,
      challenge,
      signature: this.sign(challenge),
      maxNumber: this.maxNumber,
    }
  }

  verify(token: string): Promise<boolean> {
    return Promise.resolve(this.passes(token))
  }

  /** How many spent solutions the process still remembers. */
  spentCount() {
    return this.spent.size
  }

  private passes(token: string): boolean {
    if (this.standIn && token === STAND_IN_TOKEN) return true
    const match = TOKEN.exec(token)
    if (!match) return false
    const [, salt, expires, number, signature] = match as unknown as [
      string,
      string,
      string,
      string,
      string,
    ]
    const expiresAt = Number(expires) * 1000
    const now = this.now()
    this.forget(now)
    // A challenge is issued for the TTL alone: one that expires later was not signed here.
    if (expiresAt < now || expiresAt > now + BOT_CHECK_TTL_MS + 1000) return false
    const expected = Buffer.from(this.sign(sha256(`${salt}${number}`)), 'hex')
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return false
    if (this.spent.has(salt)) return false
    this.spent.set(salt, expiresAt)
    return true
  }

  /** Drops the solutions whose challenge expired: every one is refused by its time then. */
  private forget(now: number) {
    for (const [salt, expiresAt] of this.spent) {
      // In the order they were spent, not of their expiry: one waits behind a later one, a TTL at
      // most, and the map holds no more than the solutions of two TTLs.
      if (expiresAt >= now) break
      this.spent.delete(salt)
    }
  }

  private sign(challenge: string) {
    return createHmac('sha256', this.key).update(challenge).digest('hex')
  }
}

/** The same proof of work everywhere; local and dev also pass the stand-in token. */
export const botCheckOf = (env: Pick<Env, 'OPOS_ENV' | 'INVITE_SECRET'>): ProofOfWorkBotCheck =>
  new ProofOfWorkBotCheck(botCheckKey(env.INVITE_SECRET), {
    standIn: env.OPOS_ENV !== 'production',
  })
