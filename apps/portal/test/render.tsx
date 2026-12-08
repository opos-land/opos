import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { type ReactElement, type ReactNode } from 'react'
import { MemoryRouter, matchPath, parsePath, Route, Routes } from 'react-router'

export interface ProvidersOptions {
  /** The address the router starts at: `/` when unset. */
  url?: string
  /**
   * The route pattern the element is the page of, such as `/:tenantSlug/editions/:editionSlug`.
   * It has to match `url`, or the helper throws. Unset, the element renders as it is: a `<Routes>`
   * of its own when it needs several routes.
   */
  path?: string
  /** The query client, when the test fills it before rendering; a fresh one when unset. */
  client?: QueryClient
}

/**
 * The providers the application renders a page in, as a wrapper for Testing Library's `render`
 * and `renderHook`: the query client, Lingui and a memory router. The wrapper keeps its client and
 * its router across a `rerender`. The test activates its Lingui locale itself, in `beforeAll`: the
 * wrapper refuses to render before. A fresh client retries no query, so a failed request shows at
 * once.
 */
export function createWrapper({
  url,
  path,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
}: ProvidersOptions = {}) {
  // A page whose pattern misses its address renders nothing, and so does I18nProvider before a
  // locale is active: either way a test that something is not shown would pass on an empty screen.
  if (path !== undefined && matchPath(path, parsePath(url ?? '/').pathname ?? '/') === null) {
    throw new Error(`The route pattern ${path} does not match the address ${url ?? '/'}.`)
  }
  function Providers({ children }: { children: ReactNode }) {
    if (!i18n.locale) throw new Error('Activate a Lingui locale in beforeAll before rendering.')
    return (
      <QueryClientProvider client={client}>
        <I18nProvider i18n={i18n}>
          <MemoryRouter initialEntries={url === undefined ? undefined : [url]}>
            {path === undefined ? (
              children
            ) : (
              <Routes>
                <Route path={path} element={children} />
              </Routes>
            )}
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>
    )
  }
  return { wrapper: Providers, client }
}

/**
 * Renders an element as the application does, inside the providers of `createWrapper`, and gives
 * back Testing Library's result with the query client. A `rerender` keeps the providers.
 */
export function renderWithProviders(ui: ReactElement, options: ProvidersOptions = {}) {
  const { wrapper, client } = createWrapper(options)
  return { ...render(ui, { wrapper }), client }
}
