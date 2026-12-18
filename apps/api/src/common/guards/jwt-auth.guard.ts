import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { type JWTPayload } from 'jose'
import { ENV } from '../../config/env'
import { AccountsRepository } from '../../modules/accounts/accounts.repository'
import { readSignedIn } from '../../modules/auth/session-cookies'
import { TenantContextService } from '../als/tenant-context.service'
import { GlobalDbService } from '../database/global-db.service'
import { ALLOW_MFA_PENDING } from '../decorators/allow-mfa-pending.decorator'
import { TENANT_REQUIREMENT } from '../decorators/tenant-requirement'
import { applicationFromOrigin } from '../http/application'
import { mfaRequired, unauthenticated, unavailable } from '../errors/api-error'
import { type Requirement } from '../permissions/permissions'
import {
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenVerifier,
  lastSignInAt,
  signInMethodsOf,
} from './access-token'
import { type CredentialEnv, credentialOf, verifyOnce } from './request-credential'

/**
 * Verifies the Supabase Auth access token, from the application's access cookie
 * alone, and puts its account into the request store. The JWT holds no tenant; `locale` and the names come from `accounts`, not the token.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(ACCESS_TOKEN_VERIFIER) private readonly verifier: AccessTokenVerifier,
    private readonly accounts: AccountsRepository,
    private readonly context: TenantContextService,
    @Inject(ENV) private readonly env: CredentialEnv,
    private readonly reflector: Reflector,
    private readonly global: GlobalDbService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | string[] | undefined> }>()
    const token = credentialOf(req, this.env)
    if (!token) throw unauthenticated('Missing session')

    const check = await verifyOnce(req, this.verifier, token)
    if (check.status === 'unavailable') throw unavailable()
    if (check.status === 'invalid') {
      throw unauthenticated('Invalid or expired token, or no account id in it')
    }

    this.startTenantLookup(ctx, req)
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

  /**
   * Starts the lookup of the tenant the request names, for a route that asks one, so that it
   * waits beside the lookup of the account on the other pool and not behind it; the interceptor
   * of the tenant transaction awaits it. Only once the token has been verified, and it decides
   * nothing here: an account refused below answers before anyone reads the tenant.
   */
  private startTenantLookup(
    ctx: ExecutionContext,
    req: { headers: Record<string, string | string[] | undefined> },
  ) {
    const slug = req.headers['x-tenant-slug']
    const asksTenant = this.reflector.getAllAndOverride<Requirement | undefined>(
      TENANT_REQUIREMENT,
      [ctx.getHandler(), ctx.getClass()],
    )
    if (!asksTenant || typeof slug !== 'string' || !slug) return
    const found = this.global.tenantBySlug(slug)
    // Whoever awaits it hears of its failure; nobody may, when the account is refused first.
    found.catch(() => {})
    this.context.setTenantLookup(slug, found)
  }

  private mfaPendingAllowed(ctx: ExecutionContext) {
    // The handler alone: metadata on a controller would open every route of it.
    return this.reflector.get<boolean | undefined>(ALLOW_MFA_PENDING, ctx.getHandler()) === true
  }
}
