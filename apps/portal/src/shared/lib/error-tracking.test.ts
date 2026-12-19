import * as Sentry from '@sentry/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '../config/env'
import { startErrorTracking } from './error-tracking'

vi.mock('@sentry/react', async (original) => ({
  ...(await original<typeof Sentry>()),
  init: vi.fn(),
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
    expect(options?.integrations).toHaveLength(4)
  })

  it('starts nothing outside a production build', () => {
    expect(startErrorTracking(false)).toBe(false)
    expect(Sentry.init).not.toHaveBeenCalled()
  })
})
