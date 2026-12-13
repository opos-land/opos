import { randomBytes } from 'node:crypto'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { type Account, type Me } from '@opos/contract'
import { detectLocale } from '@opos/i18n'
import { AuthApiError, type GoTrueClient, isAuthError, type Session } from '@supabase/auth-js'
import { TenantContextService } from '../../common/als/tenant-context.service'
import { ApiError, mfaRequired, originDenied, unauthenticated } from '../../common/errors/api-error'
import { isAal2, meOf, signInMethodsOf } from '../../common/guards/access-token'
import { atLeast } from '../../common/http/at-least'
import {
  type Application,
  applicationFromOrigin,
  applicationUrl,
} from '../../common/http/application'
import { RouteRateLimiter } from '../../common/rate-limit/route-rate-limit'
import { ENV, type Env } from '../../config/env'
import { RECENT_SIGN_IN_SECONDS } from '../accounts/account-deletion.service'
import { AccountsRepository } from '../accounts/accounts.repository'
import { AuthAdminClient } from './auth-admin.client'
import { isAnswered5xx, isHookFailure, toApiError } from './auth-refusal'
import { bindSession } from './bound-session'
import { SupabaseAuthFactory } from './supabase-auth.factory'
import {
  clearSessionCookies,
  type CookieRequest,
  type CookieResponse,
  readSessionCookies,
  setSessionCookies,
  setSignedInCookie,
} from './session-cookies'

/** What the service reads of the request and writes to its response. */
export interface AuthRequest extends CookieRequest {
  res: CookieResponse
}

/** Supabase Auth reports a refusal in `error`, and auth-js returns it instead of throwing. */
export function unwrap<T>(result: { data: T; error: Error | null }): T {
  if (result.error) throw result.error
  return result.data
}

/**
 * How long sign-up, resending and a password reset take at least, longer than Supabase Auth takes
 * for an address it mails: their time then tells nothing of whether an address has an account.
 */
export const MAIL_ROUTE_MS = 1000

/** A password nobody knows: the API never returns or keeps it. */
const randomPassword = () => randomBytes(32).toString('base64url')

/** Supabase Auth refuses a sign-up of an address it knows with one of these on some versions. */
const REGISTERED = new Set(['user_already_exists', 'email_exists'])

/**
 * What a refresh token refused means for the session. A cookie whose value is not even a token
 * answers `validation_failed`, and is as dead as one Supabase Auth has forgotten.
 */
const refreshRefusal = (error: unknown) =>
  isAuthError(error) && error.code === 'validation_failed' ? unauthenticated() : toApiError(error)

/**
 * What Supabase Auth refused on a route that takes an address. The contract already refuses a
 * malformed one, so a remaining `validation_failed` is an address Supabase Auth judges otherwise.
 */
const addressRefusal = (error: unknown) =>
  isAuthError(error) && error.code === 'validation_failed'
    ? toApiError(new AuthApiError(error.message, 422, 'email_address_invalid'))
    : toApiError(error)

/**
 * Whether a recovery link found the address already confirmed, by the two stamps of Supabase Auth's
 * own clock in its answer. Otherwise the link is what confirmed it, which is also the
 * answer for a stamp absent or unparsable: `NaN` compares false.
 */
export const confirmedBeforeItsLink = (
  user: { email_confirmed_at?: string; recovery_sent_at?: string } | null,
) => Date.parse(user?.email_confirmed_at ?? '') <= Date.parse(user?.recovery_sent_at ?? '')

/**
 * The `auth` endpoints: the API calls Supabase Auth for the person and keeps the
 * session in cookies, one pair for the portal and the panel and another for the admin
 * application. No token reaches a response body.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly auth: SupabaseAuthFactory,
    private readonly admin: AuthAdminClient,
    private readonly accounts: AccountsRepository,
    private readonly context: TenantContextService,
    private readonly limiter: RouteRateLimiter,
  ) {}

  /** The calling application is the `Origin`; anything else is refused. */
  private application(req: CookieRequest): Application {
    const app = applicationFromOrigin(req.headers.origin, this.env)
    if (!app) throw originDenied()
    return app
  }

  /** The application of a route that mails `email`, which spends that address's limit too. */
  private async mailRoute(req: CookieRequest, email: string): Promise<Application> {
    const app = await this.publicRoute(req)
    await this.limiter.consume('authMails', `email:${email.trim().toLowerCase()}`)
    return app
  }

  /** The application of a request that spends the shared limit of the six public routes. */
  private async publicRoute(req: CookieRequest): Promise<Application> {
    const app = this.application(req)
    await this.limiter.consume('authentication', `ip:${this.context.clientAddress()}`)
    return app
  }

  /** `<app URL>/auth/confirm`, where the links of the emails lead. */
  private confirmUrl(app: Application) {
    // The admin application has no such page, and none of the routes that email a link serve it.
    const base = app === 'admin' ? undefined : applicationUrl(app, this.env)
    if (!base) throw originDenied()
    return `${new URL(base).origin}/auth/confirm`
  }

  private async accountOf(session: Session): Promise<Account> {
    const account = await this.accounts.findForToken(session.user.id)
    if (!account) throw unauthenticated('No account for this session')
    return account
  }

  /**
   * Sets the cookies of a session just issued and answers the account it belongs to. On an account
   * with two-factor authentication the cookies are set all the same, at `aal1`, and the answer is
   * `session.mfa-required`: the person finishes signing in on the code screen.
   */
  private async signedIn(req: AuthRequest, app: Application, session: Session | null): Promise<Me> {
    if (!session) throw new ApiError(500, 'server.error', 'Supabase Auth issued no session')
    const account = await this.accountOf(session)
    setSessionCookies(req.res, app, session, this.env)
    setSignedInCookie(req.res, app, session.access_token, this.env)
    if (account.mfaEnabled && !isAal2(session.access_token)) throw mfaRequired()
    return meOf(account, signInMethodsOf(session.user))
  }

  /**
   * The three routes that mail an address promise to reveal nothing about it. An
   * empty mail bucket is a `202` for that reason: Supabase Auth's window per address exists only
   * for an address it knows, and the code cannot tell it from the project's bucket. A `5xx`
   * Supabase Auth answered itself is a `202` too, and so is a failed hook (`hook_*`, a `422` while
   * the send-email hook is out of reach): only an address it knows gets as far as a failed send. A
   * transport failure and a gateway's `5xx` stay `503`, since they do not depend on the address.
   */
  private mailRefused(error: unknown, route: string): void {
    if (isAuthError(error) && error.code === 'over_email_send_rate_limit') {
      // Nobody gets a link until the window passes, and the answer cannot say so: an error, which
      // an alert of the log watches for.
      this.logger.error(`Supabase Auth refused a mail for ${route}: over_email_send_rate_limit`)
      return
    }
    if (isAnswered5xx(error)) {
      // The message is callAuth's own, the status and the code, never Supabase Auth's text.
      this.logger.error(`Supabase Auth failed a mail for ${route}: ${error.message}`)
      return
    }
    if (isHookFailure(error)) {
      this.logger.error(`Supabase Auth failed a mail for ${route}: ${error.code}`)
      return
    }
    throw addressRefusal(error)
  }

  async signUp(
    req: CookieRequest,
    body: { email: string; publicName?: string },
    acceptLanguage: string | undefined,
  ): Promise<void> {
    const app = await this.mailRoute(req, body.email)
    await atLeast(MAIL_ROUTE_MS, async () => {
      // The person chooses the password after the link proves the address.
      const { error } = await this.auth.forRequest().signUp({
        email: body.email,
        password: randomPassword(),
        options: {
          emailRedirectTo: this.confirmUrl(app),
          data: {
            ...(body.publicName ? { public_name: body.publicName } : {}),
            locale: detectLocale({ acceptLanguage }),
          },
        },
      })
      // The same answer for an address already registered, so the form reveals nothing about it.
      if (error && !(error.code && REGISTERED.has(error.code))) this.mailRefused(error, 'sign-up')
    })
  }

  async resend(req: CookieRequest, email: string): Promise<void> {
    const app = await this.mailRoute(req, email)
    await atLeast(MAIL_ROUTE_MS, async () => {
      const { error } = await this.auth.forRequest().resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: this.confirmUrl(app) },
      })
      if (error) this.mailRefused(error, 'resend')
    })
  }

  async forgotPassword(req: CookieRequest, email: string): Promise<void> {
    const app = await this.mailRoute(req, email)
    await atLeast(MAIL_ROUTE_MS, async () => {
      const { error } = await this.auth
        .forRequest()
        .resetPasswordForEmail(email, { redirectTo: this.confirmUrl(app) })
      if (error) this.mailRefused(error, 'password reset')
    })
  }

  async verify(
    req: AuthRequest,
    body: { tokenHash: string; type: 'signup' | 'recovery' },
  ): Promise<Me> {
    const app = await this.publicRoute(req)
    const client = this.auth.forRequest()
    const result = await client.verifyOtp({ token_hash: body.tokenHash, type: body.type })
    if (result.error) throw toApiError(result.error)
    const keepsPassword = body.type === 'recovery' && confirmedBeforeItsLink(result.data.user)
    if (!keepsPassword) await this.replacePassword(client, result.data.user?.id)
    return this.signedIn(req, app, result.data.session)
  }

  /**
   * Whoever registered the address first chose its password before the owner confirmed it, so
   * the confirmation replaces it with a random one nobody knows, whether a sign-up
   * link or a recovery link confirmed it. A recovery link on an address confirmed before it leaves
   * the password alone: the person may never use the link's form, and an account with two-factor
   * authentication could not change it at `aal1` anyway. The session the confirmation opened is
   * not handed out while the old password may still work: when the session cannot replace it the
   * admin API does, which ends that session too, and the request answers the failure with no
   * cookies, so the person gets back in through a new link.
   */
  private async replacePassword(client: GoTrueClient, userId: string | undefined): Promise<void> {
    try {
      const { error } = await client.updateUser({ password: randomPassword() })
      if (error) throw error
    } catch (error) {
      this.logger.warn('Could not replace the password of an account at its confirmation')
      await this.replacePasswordAsAdmin(userId)
      throw toApiError(error)
    }
  }

  /** The last resort of `replacePassword`, whose failure the caller answers either way. */
  private async replacePasswordAsAdmin(userId: string | undefined): Promise<void> {
    try {
      if (!userId) throw new Error('Supabase Auth answered no user')
      await this.admin.setPassword(userId, randomPassword())
    } catch (error) {
      this.logger.error(
        `The admin API did not replace the password of an account at its confirmation either, so it may still work: ${
          error instanceof Error ? error.message : 'unknown failure'
        }`,
      )
    }
  }

  /**
   * A wrong password counts against the email address it was tried for, from whatever client
   * address (docs/adr/0143-count-wrong-passwords-against-the-email-address-they-were-tried-for.md);
   * an address that used its tries up is refused before Supabase Auth is asked.
   */
  async signIn(req: AuthRequest, body: { email: string; password: string }): Promise<Me> {
    const app = await this.publicRoute(req)
    try {
      const session = await this.limiter.counting(
        'signInFailures',
        `email:${body.email.trim().toLowerCase()}`,
        async () => {
          const result = await this.auth.forRequest().signInWithPassword(body)
          if (result.error) throw result.error
          return result.data.session
        },
        (error) => isAuthError(error) && error.code === 'invalid_credentials',
      )
      return await this.signedIn(req, app, session)
    } catch (error) {
      throw toApiError(error)
    }
  }

  /**
   * Rotates the pair. Only a dead session ends the browser's: `session.invalid` clears the
   * cookies, an outage or any other refusal keeps them.
   */
  async refresh(req: AuthRequest): Promise<void> {
    const app = this.application(req)
    try {
      const { refresh } = readSessionCookies(req, app, this.env)
      if (!refresh) throw unauthenticated('No refresh cookie')
      const { session } = unwrap(
        await this.auth.forRequest().refreshSession({ refresh_token: refresh }),
      )
      if (!session) throw new ApiError(500, 'server.error', 'Supabase Auth issued no session')
      setSessionCookies(req.res, app, session, this.env)
    } catch (error) {
      const refusal = refreshRefusal(error)
      if (refusal.code === 'session.invalid') clearSessionCookies(req.res, app, this.env)
      throw refusal
    }
  }

  /**
   * Ends this session only. The cookies go once Auth ends the session or finds it gone.
   * Keep the credentials on an outage so the browser can retry ending the same session.
   */
  async signOut(req: AuthRequest): Promise<void> {
    const app = this.application(req)
    const { access, refresh } = readSessionCookies(req, app, this.env)
    try {
      const client = this.auth.forRequest()
      let needsRefresh = !access
      if (access) {
        const { error } = await client.admin.signOut(access, 'local')
        if (error && error.code !== 'bad_jwt') throw error
        needsRefresh = Boolean(error)
      }
      if (needsRefresh && refresh) {
        const { session } = unwrap(await client.refreshSession({ refresh_token: refresh }))
        if (!session) throw new ApiError(500, 'server.error', 'Supabase Auth issued no session')
        unwrap(await client.admin.signOut(session.access_token, 'local'))
      }
    } catch (error) {
      const refusal = refreshRefusal(error)
      if (refusal.code !== 'session.invalid') throw refusal
    }
    clearSessionCookies(req.res, app, this.env)
  }

  /**
   * Sets the password of the signed-in account and ends every other session. A `same_password`
   * refusal still ends them, so a retry after a failed sign-out completes the change.
   */
  async changePassword(req: AuthRequest, password: string): Promise<void> {
    const app = this.application(req)
    if (!this.context.signedInWithin(RECENT_SIGN_IN_SECONDS)) {
      throw new ApiError(
        401,
        'session.reauthentication-required',
        'Changing the password needs a sign-in from the last 5 minutes',
      )
    }
    const { access, refresh } = readSessionCookies(req, app, this.env)
    if (!access || !refresh) throw unauthenticated('No session cookies')

    const client = this.auth.forRequest()
    try {
      await bindSession(client, access, refresh)
      const { error } = await client.updateUser({ password })
      if (error && error.code !== 'same_password') throw error
      const { error: othersError } = await client.signOut({ scope: 'others' })
      if (othersError) throw othersError
      if (error) throw error
    } catch (error) {
      const refusal = toApiError(error)
      if (refusal.code === 'session.invalid') clearSessionCookies(req.res, app, this.env)
      throw refusal
    }
  }
}
