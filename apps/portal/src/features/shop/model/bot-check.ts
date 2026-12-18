import { type BotCheckChallenge, botCheckToken } from '@opos/contract'

/** The bytes of a digest as hex, as the API writes the challenge. */
const hex = (digest: ArrayBuffer) =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')

/**
 * Solves the bot check's challenge in the browser (docs/adr/0190-check-for-bots-with-a-proof-of-work-the-api-issues.md):
 * tries each number from zero until the SHA-256 of the salt followed by it is the challenge, and
 * answers the token the order carries. Nothing is loaded from another origin and the buyer is
 * asked nothing: the check costs a moment of the device's work.
 */
export async function solveBotCheck(challenge: BotCheckChallenge): Promise<string> {
  const encoder = new TextEncoder()
  for (let number = 0; number <= challenge.maxNumber; number++) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(`${challenge.salt}${number}`),
    )
    if (hex(digest) === challenge.challenge) return botCheckToken(challenge, number)
  }
  throw new Error('The bot check has no solution')
}
