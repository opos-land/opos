import { type NestApplicationOptions } from '@nestjs/common'
import { type NestExpressApplication } from '@nestjs/platform-express'
import { contract } from '@opos/contract'
import { setupDocs } from './common/docs/setup-docs'
import {
  applicationFromOrigin,
  applicationOrigins,
  requireOriginForSession,
  restrictAdminOrigin,
} from './common/http/application'
import { portalRoutes, restrictPortalOrigin } from './common/http/portal-origin'
import { ACCESS_TOKEN_VERIFIER } from './common/guards/access-token'
import { requireJsonBody, requireParsedBody } from './common/json-body'
import { RouteRateLimiter } from './common/rate-limit/route-rate-limit'
import { type Env } from './config/env'
import { uploadAdmission } from './modules/files/upload-admission'
import { servedFileSlots } from './modules/files/served-files'
import { uploadBodyParser } from './modules/files/upload-body'
import { errorTunnel } from './modules/errors/tunnel'

/** Options for creating the application, in main.ts and in the tests alike. */
export const APP_OPTIONS = {
  // The send-email hook verifies its signature over the exact bytes Supabase Auth sent.
  rawBody: true,
  // configureApp places the parser itself, before the check that every body was read.
  bodyParser: false,
} satisfies NestApplicationOptions

export async function configureApp(app: NestExpressApplication, env: Env) {
  app.set('trust proxy', 1)
  // Which commit answers, readable from any response, an error included.
  app.use(
    (_req: unknown, res: { setHeader(name: string, value: string): unknown }, next: () => void) => {
      res.setHeader('X-Opos-Commit', env.SOURCE_COMMIT)
      next()
    },
  )
  // Every response depends on the Origin whether or not CORS names it, and `cors` varies only for the
  // origins it allows.
  app.use((_req: unknown, res: { vary(field: string): unknown }, next: () => void) => {
    res.vary('Origin')
    next()
  })
  // The frontends' tunnel to the error tracker, answered before the rules of the API's routes,
  // which it needs none of: it reads no session and takes the SDK's text envelope.
  app.use(errorTunnel(env, app.get(RouteRateLimiter)))
  // These read the headers alone, so they refuse a request before any body is read.
  app.use(requireJsonBody)
  app.use(requireOriginForSession(env))
  app.use(restrictAdminOrigin(env))
  app.use(restrictPortalOrigin(env, portalRoutes(contract)))
  // Before the default parser, which leaves a body already parsed alone.
  app.use(
    uploadBodyParser(
      contract,
      uploadAdmission(env, app.get(ACCESS_TOKEN_VERIFIER), app.get(RouteRateLimiter)),
    ),
  )
  // A compressed body is refused by requireJsonBody already; neither parser inflates one either.
  app.useBodyParser('json', { inflate: false })
  app.use(requireParsedBody)
  app.use(servedFileSlots(contract))
  // The credentials header goes out for the applications' origins only: `cors` sets it for any
  // request when `credentials` is fixed, so the options are chosen per request.
  app.enableCors((req, callback) => {
    const allowed =
      applicationFromOrigin((req as { headers: { origin?: unknown } }).headers.origin, env) !== null
    callback(null, {
      origin: allowed ? applicationOrigins(env) : false,
      allowedHeaders: [
        'Authorization',
        'Content-Type',
        'X-Tenant-Slug',
        'Accept-Language',
        // The result token of an order, which travels in no path and no query.
        'X-Result-Token',
      ],
      // Not CORS-safelisted: without this an application cannot read Retry-After on a 429, nor
      // the name a file an org exports is served under.
      exposedHeaders: ['Retry-After', 'Content-Disposition'],
      // The session travels in the API's cookies, for these origins only.
      credentials: allowed,
    })
  })
  app.enableShutdownHooks()
  await setupDocs(app)
  return app
}
