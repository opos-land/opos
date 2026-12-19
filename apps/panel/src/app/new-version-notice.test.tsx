import { i18n } from '@lingui/core'
import { act, cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { toast, Toaster } from '../shared/ui'
import { NewVersionNotice } from './new-version-notice'

/** The server deploys `abc123` when the page starts, then `def456`. */
function deployLater() {
  const commits = ['abc123', 'def456']
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(null, {
          headers: { 'x-opos-commit': commits.length > 1 ? commits.shift()! : commits[0]! },
        }),
      ),
    ),
  )
}

/** The first check, then the next one, every five minutes. */
async function waitForDeployment() {
  await act(() => vi.advanceTimersByTimeAsync(0))
  await act(() => vi.advanceTimersByTimeAsync(5 * 60_000))
}

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  deployLater()
})

afterEach(() => {
  act(() => toast.close())
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('NewVersionNotice', () => {
  it('tells that a new version is out and refreshes the page on request', async () => {
    const reload = vi.fn()
    renderWithProviders(
      <Toaster>
        <NewVersionNotice reload={reload} />
      </Toaster>,
      { url: '/con-a/editions' },
    )

    await waitForDeployment()

    const notification = await screen.findByRole('dialog', {
      name: 'A new version of the panel is out.',
    })
    await userEvent.click(within(notification).getByRole('button', { name: 'Refresh' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('stays out of the scanner', async () => {
    renderWithProviders(
      <Toaster>
        <NewVersionNotice />
      </Toaster>,
      { url: '/scanner' },
    )

    await waitForDeployment()

    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
