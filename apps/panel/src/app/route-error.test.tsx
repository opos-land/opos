import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { reportError } from '../shared/lib/error-tracking'
import { RouteError } from './route-error'

vi.mock('../shared/lib/error-tracking', () => ({ reportError: vi.fn() }))

beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function Broken(): never {
  throw new Error('The screen broke')
}

describe('RouteError', () => {
  it('reports what a screen threw and shows the error view in its place', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = createMemoryRouter([
      { path: '/', element: <Broken />, errorElement: <RouteError /> },
    ])

    // The helper's wrapper holds a router of its own, which this test's RouterProvider cannot nest in
    render(
      <I18nProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nProvider>,
    )

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeTruthy()
    expect(reportError).toHaveBeenCalledWith(new Error('The screen broke'))
  })
})
