import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { isAuthSessionMissingError } from '@supabase/auth-js'
import { type JWTPayload } from 'jose'
import { ENV } from '../../config/env'
import { AccountsRepository } from '../../modules/accounts/accounts.repository'
import { toApiError } from '../../modules/auth/auth-refusal'
import {
  clearSessionCookies,
  type CookieRequest,
  type CookieResponse,
  readSignedIn,
} from '../../modules/auth/session-cookies'
import { SupabaseAuthFactory } from '../../modules/auth/supabase-auth.factory'
import { TenantContextService } from '../als/tenant-context.service'
import { ALLOW_MFA_PENDING } from '../decorators/allow-mfa-pending.decorator'
import { applicationFromOrigin } from '../http/application'
import { mfaRequired, unauthenticated, unavailable } from '../errors/api-error'
import {
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenVerifier,
  lastSignInAt,
  signInMethodsOf,
} from './access-token'
import { type CredentialEnv, credentialOf, verifyOnce } from './request-credential'

/**
 * Verifies the access cookie and checks that Supabase Auth still has its session before
 * putting the account into the request store. The JWT holds no tenant.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(ACCESS_TOKEN_VERIFIER) private readonly verifier: AccessTokenVerifier,
    private readonly accounts: AccountsRepository,
    private readonly context: TenantContextService,
    @Inject(ENV) private readonly env: CredentialEnv,
    private readonly reflector: Reflector,
    private readonly auth: SupabaseAuthFactory,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<CookieRequest & { res: CookieResponse }>()
    const token = credentialOf(req, this.env)
    if (!token) throw unauthenticated('Missing session')

    const check = await verifyOnce(req, this.verifier, token)
    if (check.status === 'unavailable') throw unavailable()
    if (check.status === 'invalid') {
      throw unauthenticated('Invalid or expired token, or no account id in it')
    }

    // A refresh response may arrive after sign-out cleared its cookies. A valid signature
    // and expiry do not show that the session still exists.
    const { data, error } = await this.auth.forRequest().getUser(token)
    if (error) {
      if (isAuthSessionMissingError(error) || error.code === 'session_not_found') {
        const app = applicationFromOrigin(req.headers.origin, this.env)
        if (app) clearSessionCookies(req.res, app, this.env)
      }
      throw toApiError(error)
    }
    if (data.user?.id !== check.payload.sub) throw unauthenticated('No user for this session')

    const account = await this.accounts.findForToken(check.payload.sub)
    if (!account) throw unauthenticated('No account for this token')
    // Read from the mirror, not from Supabase Auth: a token issued before `enable` loses access
    // at once. The routes that finish a sign-in carry @AllowMfaPending.
    if (account.mfaEnabled && check.payload.aal !== 'aal2' && !this.mfaPendingAllowed(ctx)) {
      throw mfaRequired()
    }
    this.context.setAccount(
      account,
      this.signInFor(req, check.payload),
      signInMethodsOf(check.payload),
      check.payload.aal === 'aal2',
    )
    return true
  }

  /**
   * The time of the sign-in the token records, as it counts for the application that asks. The
   * portal shares its session with the panel, and its pages are the weaker of the two: a sign-in
   * is recent to the portal only when it was made in the portal, so a sign-in at the panel opens
   * no change of the account's credentials to a page of the portal (docs/ARCHITECTURE.md,
   * Sessions and sign-in). The token says when and not where; the cookie of the sign-in says
   * where, and counts only for the session and the sign-in it names, never for another session
   * whose cookies reached the browser after it.
   */
  private signInFor(
    req: { headers: Record<string, string | string[] | undefined> },
    payload: JWTPayload,
  ): number | undefined {
    const at = lastSignInAt(payload)
    if (applicationFromOrigin(req.headers.origin, this.env) !== 'portal') return at
    const made = readSignedIn(req, this.env)
    return made?.app === 'portal' && made.sessionId === payload.session_id && made.at === at
      ? at
      : undefined
  }

  private mfaPendingAllowed(ctx: ExecutionContext) {
    // The handler alone: metadata on a controller would open every route of it.
    return this.reflector.get<boolean | undefined>(ALLOW_MFA_PENDING, ctx.getHandler()) === true
  }
}
