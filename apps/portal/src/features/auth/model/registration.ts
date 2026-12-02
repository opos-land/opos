import { isPlainLine, newPasswordSchema } from '@opos/contract'
import { z } from 'zod'

/**
 * The registration form: the address and the public name, which follows the account's limits in
 * `PATCH /me` and may stay empty (docs/specs/0017-public-name.md, G1). It asks for no first or
 * last name, and no password, which is chosen once the link proves the address.
 */
export const registrationSchema = z.object({
  email: z.email(),
  publicName: z.string().trim().max(50).refine(isPlainLine),
})

export type Registration = z.infer<typeof registrationSchema>

/** The password chosen after the confirmation, typed twice; the API's limit of 72 bytes applies. */
export const passwordSchema = z
  .object({ password: newPasswordSchema.min(8), repeat: z.string() })
  .refine((value) => value.password === value.repeat, { path: ['repeat'] })
