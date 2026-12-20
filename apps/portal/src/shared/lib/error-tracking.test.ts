import * as Sentry from '@sentry/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '../config/env'
import { onUncaughtError, reportError, startErrorTracking } from './error-tracking'

vi.mock('@sentry/react', async (original) => ({
  ...(await original<typeof Sentry>()),
  init: vi.fn(),
  captureException: vi.fn(),
}))

describe('startErrorTracking', () => {
  beforeEach(() => {
    vi.mocked(Sentry.init).mockClear()
  })

  it('sends through the tunnel of the API, with nothing of the visitor', () => {
    expect(startErrorTracking(true)).toBe(true)
    const [options] = vi.mocked(Sentry.init).mock.calls[0] ?? []
    expect(options).toMatchObject({
      // The API puts in the tracker's DSN: the browser holds no address or key of it
      dsn: 'https://opos@errors.invalid/0',
      tunnel: `${env.VITE_API_URL}/errors/portal`,
      defaultIntegrations: false,
      maxBreadcrumbs: 0,
      sendClientReports: false,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
    })
    // Only these four run; a fifth (breadcrumbs, browser tracing, replay) needs a decision
    const integrations = (options?.integrations as { name: string }[]).map(({ name }) => name)
    expect(integrations.sort()).toEqual([
      'BrowserApiErrors',
      'Dedupe',
      'GlobalHandlers',
      'LinkedErrors',
    ])
  })

  it('starts nothing outside a production build', () => {
    expect(startErrorTracking(false)).toBe(false)
    expect(Sentry.init).not.toHaveBeenCalled()
  })
})

describe('reportError', () => {
  it('hands the error to the SDK', () => {
    const error = new Error('The screen broke')
    reportError(error)
    expect(Sentry.captureException).toHaveBeenCalledWith(error)
  })
})

describe('onUncaughtError', () => {
  // It stands in for React's own handler, which logs what it could not render
  it('still logs what React could not render to the console', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('The providers broke')
    onUncaughtError(error, { componentStack: '\n    at Providers' })
    expect(logged).toHaveBeenCalledWith(error, '\n    at Providers')
    logged.mockRestore()
  })
})
