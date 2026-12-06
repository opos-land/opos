---
name: unit-test
description: How a unit test is written in OPOS - the render helper and the tenant fixture of the frontends, Testing Library by role, the convention tests that fail a screen breaking a rule, and the API tests on the local stack. Use when writing or changing a unit test in apps/panel, apps/portal or apps/admin, or a test of apps/api.
---

# unit-test

The rules live in [AGENTS.md](../../../AGENTS.md#tests-first): every change of code starts with
its test, watched failing for the reason the change addresses, and a test sits by what it needs (a
unit test next to its file as `<name>.test.ts(x)`, an integration test in the package's `test/`,
an e2e scenario in `e2e`). The hooks refuse code whose area has no changed test. This skill is how
such a test is written here.

## A test of a screen

The frontends run Vitest in jsdom with no globals: import `describe`, `it`, `expect`, `vi` and the
hooks from `vitest`, and end each file's tests with `afterEach(cleanup)`, since Testing Library
cleans up by itself only where `afterEach` is a global. The tests read the English source
messages, so a file activates them once:

```tsx
beforeAll(() => {
  i18n.loadAndActivate({ locale: 'en', messages: {} })
})
```

### Render through `renderWithProviders`

Each application has `test/render.tsx` (`apps/panel/test/render.tsx`, `apps/portal/test/render.tsx`,
`apps/admin/test/render.tsx`, the same file in each). It renders an element inside the query
client, Lingui and a memory router, and returns Testing Library's result with the `client`:

```ts
interface ProvidersOptions { url?: string; path?: string; client?: QueryClient }
renderWithProviders(ui: ReactElement, options?: ProvidersOptions): RenderResult & { client: QueryClient }
createWrapper(options?: ProvidersOptions): { wrapper: ComponentType<{ children: ReactNode }>; client: QueryClient }
```

- `url`: the address the router starts at, `/` when unset.
- `path`: the route pattern the element is the page of, so that `useParams` reads `url`. For more
  than one route, leave it out and pass a `<Routes>` of your own as the element: the page under test
  beside the pages its links and redirects lead to.
- `client`: a client the test fills before rendering (`client.setQueryData(...)`). Unset, a fresh
  one that retries no query, so a failed request shows at once.

```tsx
const view = () =>
  renderWithProviders(<DiscountCodesPage />, {
    url: '/convention-a/editions/2026/discount-codes',
    path: '/:tenantSlug/editions/:editionSlug/discount-codes',
  })
```

The providers are Testing Library's `wrapper`, so `rerender(<Page />)` draws the page again inside
the same client and router; a test hands `rerender` the element alone, never the providers again.
A test of a hook passes the same providers to `renderHook`, a fresh `createWrapper()` for each call
so that no two share a client:

```tsx
renderHook(() => usePreviewEditions('convention-a'), { wrapper: createWrapper().wrapper })
```

Two mistakes would leave the screen empty and let a test that something is not shown pass on it,
so the helper throws on both: a `path` that does not match the pathname of `url` (react-router's
`matchPath`), and a render before any Lingui locale is active, before which `I18nProvider` renders
nothing. A test that reads no message still activates one in `beforeAll`.

Only what must stay outside these providers renders by hand: a page run by a router of its own
(`RouterProvider`, as `confirm-page.test.tsx`), or a component tested without a query client on
purpose (the theme toggle and the language switcher before sign-in).

The client is a bare one, not the application's `createQueryClient`: the notification of a write's
outcome is tested once, not on each page, by `src/app/query-client.test.ts`, which fails when the
query client stops notifying a mutation's outcome. A test that needs a user creates one after
rendering: `const user = userEvent.setup()`.

### Mock the feature's API module

A page test replaces the query and mutation options of its feature's `api/` module with `vi.fn()`
created in `vi.hoisted`, and other features through their `index.ts`, as
`apps/panel/src/features/discounts/pages/discount-codes-page.test.tsx` does:

```tsx
const readCodes = vi.hoisted(() => vi.fn())
vi.mock('../api/discount-codes', () => ({
  discountCodesOptions: () => ({ queryKey: ['discount-codes', 'list'], queryFn: readCodes }),
  createDiscountCodeOptions: () => ({ mutationFn: createCode }),
}))
```

A test of the API link itself (`*.link.test.tsx`, `account-page.cache.test.tsx`) stubs `fetch`
alone and keeps every helper of the feature real.

### The panel's tenant: `tenantsMock`

A panel screen inside the tenant layout reads `useCurrentTenant` and `useTenantTime`.
`apps/panel/test/tenant.ts` builds that module for a `vi.mock` factory: Convention A, the member's
levels, the real `atLeast`, and dates written plainly (`format` gives `at <ISO>`, the time zone is
`Europe/Warsaw`). A factory is hoisted above the imports, so it imports the fixture itself:

```tsx
import { type Levels } from '../../../../test/tenant'

const state = vi.hoisted<Partial<Levels>>(() => ({ tickets: 'none' }))
vi.mock('../../tenants', async () =>
  (await import('../../../../test/tenant')).tenantsMock({
    access: state,
    time: { timeZone: 'UTC' },
  }),
)

beforeEach(() => {
  state.tickets = 'write'
})
```

- `access`: the levels (`isHead`, `settings`, `branding`, `shop`, and an edition's `program`,
  `websiteContent`, `editionPage`, `tickets`); unset ones are `none`. The object is read on every
  render, so a test changes the access by assigning to it.
- `time`: functions of `useTenantTime` the test needs other than the defaults.
- The access holds the levels alone: a screen that reads `seesEdition` or `settingsEntry` mocks
  them itself. A factory that needs more members spreads the fixture:
  `({ ...tenantsMock({ access }), RequireAccess: ... })`.

## Queries and interaction

- Find an element as a person does, by its role and accessible name first:
  `getByRole('button', { name: 'End the code' })`, `findByRole` for what arrives later, `within(row)`
  for a part of the screen. A form field by its label (`getByLabelText`), text by `getByText`. No
  test id on the screen under test: a missing role or name is a finding about the screen. A
  stand-in the test renders for a mocked module, such as the map in
  `apps/portal/src/features/conventions/components/place-map.test.tsx`, or a probe of the router's
  location may carry one.
- Interact through `user-event` (`userEvent.setup()`), which types and clicks as a person does, as
  `apps/panel/src/features/edition-map/pages/entry-pages.test.tsx` does. Older tests still press
  with `fireEvent`; `fireEvent` stays for what user-event does not model, such as the paste of a
  whole date.
- A panel date field is React Aria's segments, never a native input: `apps/panel/test/date-field.ts`
  has `dateField`, `pasteDate`, `clearDate` and `shownDate`, each by the field's label.

## Convention tests

These tests read the sources and fail a screen that breaks a rule of AGENTS.md; they run with the
application's tests, so a new screen is checked by them with no step of its own.

| Test                               | In                   | Fails                                                                                                                                                                             |
| ---------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/pages.test.ts`            | panel, portal, admin | a page without `usePageTitle`; in the panel and the admin application a `create…Options` mutation outside a page routed at `new`; in the panel an entity's form on any other page |
| `src/app/tables.test.ts`           | panel, admin         | a plain link in a table cell, a `RowLink` outside a `LinkRow` opening the same page                                                                                               |
| `src/app/date-fields.test.ts`      | panel                | a native date or time input                                                                                                                                                       |
| `src/app/third-party.test.ts`      | panel, portal, admin | a script or iframe added outside the portal's consent feature, anything `index.html` or a stylesheet loads from another origin                                                    |
| `src/app/terminology.test.ts`      | panel, portal, admin | the word "address" standing alone for anything but a physical address                                                                                                             |
| `src/styles.test.ts`               | panel, portal, admin | a token named otherwise than shadcn/ui reads it, a font without the Polish letters, text under 4.5:1, a utility the sources name and the build lacks                              |
| `src/server/routes.router.test.ts` | portal               | a route of the router missing from `src/server/routes.ts`, which holds its head, or one there the router lacks                                                                    |
| `src/server/boundary.test.ts`      | portal               | the browser importing `src/server`, or the server importing a module that needs a browser                                                                                         |

A failure there is fixed in the screen, never by an exception in the test.

## A test of the API

- A unit test sits beside its file in `apps/api/src`; an integration test in `apps/api/test`, on
  the local stack, mocking neither the database nor Supabase Auth
  ([ARCHITECTURE.md, Tests](../../../docs/ARCHITECTURE.md#tests)).
- An integration test starts the API with `createApp()` of `apps/api/test/app.ts` and calls it
  with supertest. It makes its own rows and accounts through `apps/api/test/tenants.ts`
  (`tenantWithHead`, `addEdition`, …) and `apps/api/test/auth.ts` (`session`, `createAccount`), and
  removes them in `afterAll` (`deleteCreatedTenants`, `deleteCreatedAccounts`, `closeTenantDb`).
  `apps/api/test/discount-codes.test.ts` shows the shape.
- A new route's need goes into `tenantRequirements` of `apps/api/test/route-needs.ts`, or
  `publicRoutes` of `apps/api/test/route-requirements.test.ts`; a write route also goes in `writes`
  of `apps/api/test/write-races.ts`, its table in `tenantState` of `apps/api/test/tenants.ts`. Its
  module's test tries it with another tenant's and edition's identifiers: the steps are in
  [ARCHITECTURE.md, Adding a feature](../../../docs/ARCHITECTURE.md#adding-a-feature).

## Running

- One application, beside other work on the machine:
  `VITEST_MAX_WORKERS=2 pnpm --filter @opos/panel test`, or a file after it:
  `pnpm --filter @opos/panel test src/features/discounts/pages/discount-codes-page.test.tsx`. The same
  for `@opos/portal` and `@opos/admin`. A fresh checkout compiles the catalogs first:
  `pnpm --filter @opos/i18n --filter @opos/panel i18n:compile`.
- The API: `pnpm stack:init` once, `pnpm stack:up`, then `pnpm --filter @opos/api test`, never beside
  `pnpm test:e2e`.
- Before a PR the application's `typecheck`, `lint` and `test` are green.
