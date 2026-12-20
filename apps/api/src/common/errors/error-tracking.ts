import * as Sentry from '@sentry/node'
import { type Env } from '../../config/env'
import { scrubEvent } from './scrub'

/**
 * Sends the API's unexpected errors to the error tracker (docs/ARCHITECTURE.md, Environments):
 * the ones the exception filter logs as errors, and those that escape every request. Nothing
 * else of the SDK runs: no instrumentation of HTTP, the database or modules, no request data, no
 * trail of what came before, so an event holds the error, its stack, the route and the release.
 * Without ERRORS_DSN_API it starts nothing and every report is dropped. An unhandled rejection
 * ends the process with the tracker as without it: no listener of its own keeps Node from raising
 * it as an uncaught exception, which the tracker reports before the process ends.
 */
export function startErrorTracking(
  env: Pick<Env, 'ERRORS_DSN_API' | 'SOURCE_COMMIT' | 'OPOS_ENV'>,
): boolean {
  if (!env.ERRORS_DSN_API) return false
  Sentry.init({
    dsn: env.ERRORS_DSN_API,
    release: env.SOURCE_COMMIT,
    environment: env.OPOS_ENV,
    // Nothing of a request, a user or a frame's variables; the source lines around a frame stay
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    defaultIntegrations: false,
    enableRuntimeChannelInjection: false,
    integrations: [
      Sentry.onUncaughtExceptionIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
      Sentry.contextLinesIntegration(),
    ],
    maxBreadcrumbs: 0,
    sendClientReports: false,
    beforeSend: (event) => scrubEvent(event),
  })
  return true
}

/** Reports an error a request ended with, under its route: the method and the path, no query. */
export function reportError(exception: unknown, route: string): void {
  Sentry.captureException(exception, { tags: { route } })
}
