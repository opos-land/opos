import { i18n } from '@lingui/core'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useNavigate } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { toast, Toaster } from '../shared/ui'
import { NewVersionNotice } from './new-version-notice'

const page = (build: string) =>
  `<!doctype html><html><head><script type="module" src="/assets/index-${build}.js"></script></head></html>`

/** The page runs build A; the server deploys A when the page starts, then B. */
function deployLater() {
  document.head.innerHTML = '<script type="module" src="/assets/index-A.js"></script>'
  const builds = ['A', 'B']
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(new Response(page(builds.length > 1 ? builds.shift()! : builds[0]!))),
    ),
  )
}

/** A way to another address of the panel, as a link of a screen would lead there. */
function GoTo({ to }: { to: string }) {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => void navigate(to)}>
      Go to {to}
    </button>
  )
}

const setupUser = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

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
  document.head.innerHTML = ''
})

describe('NewVersionNotice', () => {
  it('tells that a new version is out and refreshes the page on request', async () => {
    const reload = vi.fn()
    const user = setupUser()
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
    await user.click(within(notification).getByRole('button', { name: 'Refresh' }))
    expect(reload).toHaveBeenCalledOnce()
  })

  it('holds the notice back on the scanner and shows it once the scanner is left', async () => {
    const user = setupUser()
    renderWithProviders(
      <Toaster>
        <NewVersionNotice />
        <GoTo to="/con-a/editions" />
      </Toaster>,
      { url: '/scanner' },
    )

    await waitForDeployment()
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Go to /con-a/editions' }))
    expect(
      await screen.findByRole('dialog', { name: 'A new version of the panel is out.' }),
    ).toBeDefined()
  })

  it('takes the notice away on entering the scanner', async () => {
    const user = setupUser()
    renderWithProviders(
      <Toaster>
        <NewVersionNotice />
        <GoTo to="/scanner" />
      </Toaster>,
      { url: '/con-a/editions' },
    )
    await waitForDeployment()
    await screen.findByRole('dialog', { name: 'A new version of the panel is out.' })

    await user.click(screen.getByRole('button', { name: 'Go to /scanner' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
