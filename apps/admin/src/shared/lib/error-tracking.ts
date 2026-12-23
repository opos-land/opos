import * as Sentry from '@sentry/react'
import { env } from '../config/env'

/** The application's name in the tunnel's path: the API sends its errors to this project. */
const APP = 'admin'

/**
 * Sends the admin application's errors to the error tracker through the API's tunnel
 * (docs/ARCHITECTURE.md, Frontends): the ones nothing caught, and those the error view shows.
 * The browser holds no address or key of the tracker: the DSN below is a placeholder the API
 * replaces with the project's. Nothing else of the SDK runs: no trail of what came before, no
 * page address, no user and nothing of a request. Only a production build starts it.
 */
export function startErrorTracking(enabled: boolean = import.meta.env.PROD): boolean {
  if (!enabled) return false
  Sentry.init({
    dsn: 'https://opos@errors.invalid/0',
    tunnel: `${env.VITE_API_URL}/errors/${APP}`,
    release: env.VITE_COMMIT,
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
    integrations: [
      Sentry.globalHandlersIntegration(),
      Sentry.browserApiErrorsIntegration(),
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
    ],
    maxBreadcrumbs: 0,
    sendClientReports: false,
  })
  return true
}

/** Reports an error a screen ended with; dropped while the tracker is not started. */
export function reportError(error: unknown): void {
  Sentry.captureException(error)
}

/**
 * Reports what React could not render, given to `createRoot`; it takes the place of React's own
 * handler, so it logs the error to the console as that one would.
 */
export const onUncaughtError = Sentry.reactErrorHandler((error, errorInfo) => {
  console.error(error, errorInfo.componentStack)
})
