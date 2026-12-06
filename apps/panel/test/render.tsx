import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { type ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'

export interface ProvidersOptions {
  /** The address the router starts at: `/` when unset. */
  url?: string
  /**
   * The route pattern the element is the page of, such as `/:tenantSlug/editions/:editionSlug`.
   * Unset, the element renders as it is: a `<Routes>` of its own when it needs several routes.
   */
  path?: string
  /** The query client, when the test fills it before rendering; a fresh one when unset. */
  client?: QueryClient
}

/**
 * Renders an element as the application does: inside the query client, Lingui and a memory router.
 * The test activates its Lingui locale itself, in `beforeAll`. A fresh client retries no query, so
 * a failed request shows at once.
 */
export function renderWithProviders(
  ui: ReactElement,
  {
    url,
    path,
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  }: ProvidersOptions = {},
) {
  const view = render(
    <QueryClientProvider client={client}>
      <I18nProvider i18n={i18n}>
        <MemoryRouter initialEntries={url === undefined ? undefined : [url]}>
          {path === undefined ? (
            ui
          ) : (
            <Routes>
              <Route path={path} element={ui} />
            </Routes>
          )}
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  )
  return { ...view, client }
}
