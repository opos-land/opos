import {
  type EmailContent,
  emailChangeCurrentEmail,
  emailChangeNewEmail,
  recoveryEmail,
  signupEmail,
} from '@opos/i18n/emails'
import { z } from 'zod'

/** The part of Supabase Auth's send-email hook payload the API reads; the rest is ignored. */
export const sendEmailHookPayload = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.string().min(1),
    new_email: z.string().optional(),
    user_metadata: z.record(z.string(), z.unknown()).optional(),
  }),
  email_data: z.object({
    token_hash: z.string().min(1),
    token_hash_new: z.string().optional(),
    redirect_to: z.string().optional(),
    email_action_type: z.string(),
  }),
})

export type SendEmailHookPayload = z.infer<typeof sendEmailHookPayload>

export interface HookEmail {
  to: string
  content: EmailContent
  link: string
}

/** The addresses a link can lead to: the two applications'. */
export interface HookUrls {
  portalUrl: string
  panelUrl: string
}

const CONFIRM_PATH = '/auth/confirm'

/**
 * The link of an email. `redirect_to` is `/auth/confirm` of the portal or the panel, and the link
 * goes there with `token_hash` and `type` after the hash, which the browser never sends, so no
 * server's log holds them: opening it spends nothing. Any other address becomes the portal's
 * `/auth/confirm`; no link is built from the rest of the redirect list, and none names Supabase
 * Auth.
 */
export function confirmLink(urls: HookUrls, tokenHash: string, type: string, redirectTo?: string) {
  const target = parseUrl(redirectTo)
  const applications = [urls.portalUrl, urls.panelUrl].map((url) => new URL(url).origin)
  const confirming =
    target !== undefined && applications.includes(target.origin) && target.pathname === CONFIRM_PATH
  const origin = confirming ? target.origin : new URL(urls.portalUrl).origin
  const fragment = new URLSearchParams({ token_hash: tokenHash, type })
  return `${origin}${CONFIRM_PATH}#${fragment.toString()}`
}

function parseUrl(value: string | undefined) {
  try {
    return value ? new URL(value) : undefined
  } catch {
    return undefined
  }
}

/**
 * The emails one hook call sends, or `undefined` for an `email_action_type` OPOS does not send:
 * those flows are disabled.
 *
 * An email change asks both addresses to confirm when Supabase Auth's secure email change is on:
 * the payload then carries `token_hash_new` for the current address and `token_hash` for the new
 * one. The names are swapped on Supabase Auth's side, not here.
 */
export function hookEmails(payload: SendEmailHookPayload, urls: HookUrls): HookEmail[] | undefined {
  const { user, email_data: data } = payload
  const link = (tokenHash: string) =>
    confirmLink(urls, tokenHash, data.email_action_type, data.redirect_to)

  switch (data.email_action_type) {
    case 'signup':
      return [{ to: user.email, content: signupEmail, link: link(data.token_hash) }]
    case 'recovery':
      return [{ to: user.email, content: recoveryEmail, link: link(data.token_hash) }]
    case 'email_change': {
      if (!user.new_email) return undefined
      const toNew = {
        to: user.new_email,
        content: emailChangeNewEmail(user.new_email),
        link: link(data.token_hash),
      }
      if (!data.token_hash_new) return [toNew]
      const toCurrent = {
        to: user.email,
        content: emailChangeCurrentEmail(user.email, user.new_email),
        link: link(data.token_hash_new),
      }
      return [toCurrent, toNew]
    }
    default:
      return undefined
  }
}
