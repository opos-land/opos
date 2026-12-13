import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { type JWTPayload } from 'jose'
import { ENV } from '../../config/env'
import { AccountsRepository } from '../../modules/accounts/accounts.repository'
import { readSignedIn } from '../../modules/auth/session-cookies'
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

    const found = await this.accounts.findForAccessToken(check.payload.sub)
    if (!found) throw unauthenticated('No account for this token')
    const { account, mfaProofCutoff } = found
    const aal2 = check.payload.aal === 'aal2'
    // Refresh changes iat but not the time of the TOTP proof. A proof in the cutoff second
    // cannot be ordered against the removal. Return session.invalid so the client refreshes
    // before trying an MFA route with a session Supabase may already have downgraded.
    if (aal2 && mfaProofCutoff && !totpAfter(check.payload, mfaProofCutoff)) {
      throw unauthenticated('The token no longer proves two-factor authentication')
    }
    // Read from the mirror, not from Supabase Auth: a token issued before `enable` loses access
    // at once. The routes that finish a sign-in carry @AllowMfaPending.
    if (account.mfaEnabled && !aal2 && !this.mfaPendingAllowed(ctx)) {
      throw mfaRequired()
    }
    this.context.setAccount(
      account,
      this.signInFor(req, check.payload),
      signInMethodsOf(check.payload),
      aal2,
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

function totpAfter({ amr }: JWTPayload, cutoff: Date): boolean {
  return (
    Array.isArray(amr) &&
    amr.some((claim: unknown) => {
      if (!claim || typeof claim !== 'object') return false
      const { method, timestamp } = claim as { method?: unknown; timestamp?: unknown }
      return (
        method === 'totp' &&
        typeof timestamp === 'number' &&
        Number.isSafeInteger(timestamp) &&
        timestamp > Math.floor(cutoff.getTime() / 1000)
      )
    })
  )
}
