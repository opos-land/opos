---
name: e2e-scenario
description: How a Playwright scenario is written in OPOS - the fixtures that make a scenario's own tenant and accounts, the sign-in and URL helpers, locators by role, the BFF boundary every scenario checks, the phone viewport and the accessibility check of the shop. Use when writing or changing a scenario in e2e/specs.
---

# e2e-scenario

A new flow across screens gets a scenario in `e2e/specs`
([ARCHITECTURE.md, Adding a feature](../../../docs/ARCHITECTURE.md#adding-a-feature), step 11). The
scenarios run the panel, the portal and the admin application against the full local stack: the
API built as production runs it, Supabase Auth, Mailpit. `e2e/specs/discount-codes.spec.ts` shows
the shape.

## The fixtures

A scenario imports `test` and `expect` from `e2e/fixtures/index.ts`, never from
`@playwright/test`:

```ts
import { expect, test } from '../fixtures'
import { notification, panelUrl, signInToPanel } from '../fixtures/ui'
```

Scenarios share no data: each makes its own tenant and accounts and only reads the seed
([ARCHITECTURE.md, Tests](../../../docs/ARCHITECTURE.md#tests)). The fixtures remove what a scenario
made after it, rows, accounts and mail alike:

- `accounts.create()` makes a confirmed account in English (`email`, `password`, `id`);
  `accounts.freshEmail('buyer')` an address for a sign-up through the UI.
- `tenants` (`TenantFactory` of `e2e/fixtures/tenants.ts`) writes the rows directly, as the seed
  does: `create({ headEmail })`, `addEdition`, `addOrg`, `addEditionAccess`, `setUpShop`,
  `addCatalog`, `addDiscountCode`, and reads back what a flow wrote, such as `orders(tenantId)`.
  `selling(tenants, accounts)` of `e2e/fixtures/buying.ts` makes a convention whose shop sells.
- `admins.create()` makes an account holding the admin role, with two-factor authentication on.
- `newContext()` opens another browser of the scenario, a visitor's or a phone's, in the same
  language as the first.
- `visitorLocale` is `en`: the scenarios are written in the English source messages. A file that
  tests the language sets `test.use({ visitorLocale: null })` and reads Polish through `pl()` of
  `e2e/fixtures/catalog.ts`.
- `boundary` runs on its own in every scenario and fails it when a page requests anything outside
  the applications and the API (the BFF boundary of AGENTS.md): nothing to call.

`waitForMail(address)` of `e2e/fixtures/mailpit.ts` waits for an email in Mailpit;
`confirmLinkIn` and `invitationLinkIn` read its link.

## The UI helpers

`e2e/fixtures/ui.ts` holds what a person does on the screens:

- `signInToPanel(page, email, password)`, `signInToPortal(...)`, and
  `signInToAdmin(page, admin)`, which also types the code of the second factor; `signOutOfPanel`,
  `signOutOfPortal`.
- `panelUrl(path)`, `portalUrl(path)`, `adminUrl(path)`: the address of a page of each application.
- `switchPanelArea`, `followFolderLink`, `openPanelAccountPage`: the panel's sidebar, its sheet on a
  narrow screen included.
- `notification(page, 'success' | 'warning' | 'error', text)`: the notification of a write's outcome.
- `typeDate(scope, label, '2027-06-01T10:00')`: a panel date field typed segment by segment.
- `expectAccessible(page)`: the page as it stands meets WCAG 2.1 AA as far as axe tells.

A helper two scenarios need goes into the fixtures, with a unit test beside it when it has logic of
its own, as `e2e/fixtures/boundary.test.ts`.

## Locators and waits

- By role and accessible name first, as a person and a screen reader find things:
  `page.getByRole('button', { name: 'Add the code' })`, a form field by `getByLabel`, a row by
  `getByRole('row').filter({ hasText })`. The suite holds no test id. A CSS locator only where no
  role exists: the map's canvas (`e2e/specs/edition-map.spec.ts`), the head of a server-rendered
  page (`e2e/specs/head.spec.ts`), the `lang` of `html`.
- Wait on what the screen shows, through `expect(...).toBeVisible()` and the other web-first
  assertions. `page.waitForTimeout` only with a comment saying what it waits for, as the once a
  second limit of Supabase Auth's emails in `e2e/specs/registration.spec.ts`.

## The phone and the shop

- A flow of the portal also runs on a phone: tag it, and the `mobile` project of
  `e2e/playwright.config.ts` runs it on a Pixel 7 viewport.

  ```ts
  test('a guest checks out with a 100% code', { tag: '@mobile' }, async ({ page, tenants }) => {
  ```

- The shop's pages and the buyer's pages meet WCAG 2.1 AA
  ([PRODUCT.md 8](../../../docs/PRODUCT.md#8-design-and-public-image)): a scenario through them calls
  `expectAccessible(page)` on each state it reaches, an error shown included.

## Running

```sh
pnpm stack:up                       # after pnpm stack:init, once per checkout
pnpm db:migrate && pnpm db:seed
pnpm --filter @opos/e2e exec playwright install chromium   # once
pnpm test:e2e
```

`pnpm test:e2e` compiles the catalogs and starts the API and the three frontends itself; after it,
one file runs with `pnpm --filter @opos/e2e test:e2e specs/faq.spec.ts`. It never runs beside the
API tests ([AGENTS.md](../../../AGENTS.md#working-with-code)).
