import * as Sentry from '@sentry/node'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reportError, startErrorTracking } from './error-tracking'
import { scrubEvent } from './scrub'

vi.mock('@sentry/node', async (importOriginal) => {
  const original = await importOriginal<typeof import('@sentry/node')>()
  return {
    ...original,
    init: vi.fn(),
    captureException: vi.fn(),
  }
})

const env = {
  ERRORS_DSN_API: 'https://key@errors.example.com/1',
  SOURCE_COMMIT: 'afcc435f75d2b50ee45b1e9cc353302cfead1dbc',
  OPOS_ENV: 'production',
} as const

beforeEach(() => {
  vi.mocked(Sentry.init).mockClear()
  vi.mocked(Sentry.captureException).mockClear()
})

describe('startErrorTracking', () => {
  it('starts nothing without a DSN', () => {
    expect(startErrorTracking({ ...env, ERRORS_DSN_API: undefined })).toBe(false)
    expect(Sentry.init).not.toHaveBeenCalled()
  })

  it('starts the SDK quiet: no default integrations, no trail, no personal data', () => {
    expect(startErrorTracking(env)).toBe(true)
    expect(Sentry.init).toHaveBeenCalledOnce()
    const options = vi.mocked(Sentry.init).mock.calls[0]![0]!
    expect(options).toMatchObject({
      dsn: env.ERRORS_DSN_API,
      release: env.SOURCE_COMMIT,
      environment: env.OPOS_ENV,
      defaultIntegrations: false,
      maxBreadcrumbs: 0,
      sendClientReports: false,
    })
    expect(options.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
    })
  })

  it('keeps exactly the integrations that report an error and its stack', () => {
    startErrorTracking(env)
    const options = vi.mocked(Sentry.init).mock.calls[0]![0]!
    const names = (options.integrations as { name: string }[]).map(({ name }) => name)
    expect(names).toEqual(['OnUncaughtException', 'LinkedErrors', 'Dedupe', 'ContextLines'])
  })

  // A listener of unhandledRejection would keep Node from ending the process, as it does without
  // the tracker: Node raises the rejection as an uncaught exception instead, which the tracker
  // reports before it ends the process
  it('leaves an unhandled rejection to end the process, as it does without the tracker', () => {
    startErrorTracking(env)
    const options = vi.mocked(Sentry.init).mock.calls[0]![0]!
    const rejection = process.listeners('unhandledRejection')
    const exception = process.listeners('uncaughtException')
    const client = { getOptions: () => ({}) }
    try {
      for (const integration of options.integrations as { setup?: (client: unknown) => void }[]) {
        integration.setup?.(client)
      }
      expect(process.listeners('unhandledRejection')).toEqual(rejection)
      expect(process.listeners('uncaughtException')).toHaveLength(exception.length + 1)
    } finally {
      for (const listener of process.listeners('uncaughtException')) {
        if (!exception.includes(listener)) process.off('uncaughtException', listener)
      }
      for (const listener of process.listeners('unhandledRejection')) {
        if (!rejection.includes(listener)) process.off('unhandledRejection', listener)
      }
    }
  })

  it('scrubs every event before it is sent', () => {
    startErrorTracking(env)
    const options = vi.mocked(Sentry.init).mock.calls[0]![0]!
    const event = {
      type: undefined,
      message: 'No account for jan@example.com',
      user: { id: 'u1' },
    } as const
    const sent = options.beforeSend!(event, {})
    expect(sent).toEqual(scrubEvent(event))
    expect(sent).toEqual({ message: 'No account for [redacted]' })
  })
})

describe('reportError', () => {
  it('captures the error under its route', () => {
    const error = new Error('boom')
    reportError(error, 'POST /orders')
    expect(Sentry.captureException).toHaveBeenCalledWith(error, {
      tags: { route: 'POST /orders' },
    })
  })
})
