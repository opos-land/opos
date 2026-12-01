import { type Account, isPlainLine, type UpdateAccount } from '@opos/contract'
import { z } from 'zod'

const line = (max: number) => z.string().trim().max(max).refine(isPlainLine)

/**
 * The names as the form edits them: the first and the last name, which only the conventions see,
 * and the public name everyone sees; an empty field clears its name (`PATCH /me`).
 */
export const nameSchema = z.object({
  firstName: line(100),
  lastName: line(100),
  publicName: line(50),
})

export type Name = z.infer<typeof nameSchema>

export const nameValues = (account: Account): Name => ({
  firstName: account.firstName ?? '',
  lastName: account.lastName ?? '',
  publicName: account.publicName ?? '',
})

/** The body of `PATCH /me` for the edited names: an emptied one is `null`. */
export const nameUpdate = (name: Name): UpdateAccount => ({
  firstName: name.firstName.trim() || null,
  lastName: name.lastName.trim() || null,
  publicName: name.publicName.trim() || null,
})

/**
 * What is wrong with a name, by the kind of its validation error: it is too long, or it holds a
 * control character or one that turns the direction of the text, which nobody sees in a field.
 */
export const nameProblem = (error: { type?: string | number } | undefined) =>
  error === undefined ? undefined : error.type === 'too_big' ? 'too-long' : 'hidden-character'
