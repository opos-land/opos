# Skeleton loading: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** every wait in the panel, the portal and the admin application shows a skeleton shaped
like what replaces it, instead of the text "Loading…".

**Architecture:** each application gets `src/shared/ui/loading.tsx`: a `Loading` status (one per
wait), `Blocks` (hidden, appearing late on a first wait) and shapes built from shadcn/ui's
`Skeleton`. Every `isPending` check stays; only what it returns changes. `LoadingView` is deleted
once its application calls it nowhere.

**Tech Stack:** React 19, TypeScript, Tailwind 4 with `tw-animate-css`, shadcn/ui on Base UI,
Lingui, TanStack Query, Vitest with Testing Library, Playwright, ffmpeg.

**Spec:** [0004-skeleton-loading.md](0004-skeleton-loading.md)

## Global Constraints

- Work in `.claude/worktrees/skeleton-loading` on `feat/skeleton-loading`; run `pnpm i18n:compile`
  once before the first test run there (compiled catalogs are not in the repository).
- Tests first: the test of an area changes before its code; the Claude Code hook refuses an edit
  of `apps/<app>` code while no test of that application changed. Never work around the hook.
- English everywhere but the `pl` catalog. The only user-facing message is the existing `Loading…`;
  any new one sits in a Lingui macro with its `pl` translation in the same commit.
- Colours, radii and sizes come from the tokens of `src/styles.css` (`bg-muted`, `rounded-md`,
  the control heights of `shared/ui`): panel and admin controls `h-8.5`, portal controls `h-11`.
- shadcn components come from the pinned CLI only:
  `pnpm --dir apps/<app> exec shadcn add <name>`, never `npx shadcn@latest`.
- One `role="status"` per wait. A skeleton in a slot outside `LoadingView` (menu, switcher,
  header link, profile summary) is silent: no status of its own.
- The blocks of a first wait appear about 200 ms after it mounts (CSS only); a wait that mounts
  while another shows, or within 300 ms after one ended, shows its blocks at once.
- The pulse stops under `prefers-reduced-motion` (`motion-reduce:animate-none`).
- Widths of skeleton blocks are deterministic (a fixed cycle, never `Math.random`), so tests and
  recordings repeat; the existing `SidebarMenuSkeleton` keeps its own.
- Every page keeps `usePageTitle` before its first `return`; a skeleton returns where
  `LoadingView` returned.
- Commits: Conventional Commits, scopes `panel`, `admin`, `portal`, `repo`, header up to 72
  characters, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Each commit
  green. Nothing is pushed without asking the user.

## Review Focus

- **Two statuses at once.** The e2e specs call `page.getByRole('status')` strictly; a page with a
  notice beside a silent slot skeleton must still hold one status. Pinned by the "silent" tests of
  Tasks 2 and 8.
- **The heading read inside the status.** A real heading inside `role="status"` or under
  `aria-hidden` is read wrongly or not at all. Pinned by Task 1's `PageSkeleton` test.
- **A blink between chained waits.** A deep link passes up to five waits; each must not restart the
  delay. Pinned by Task 1's "follows another" tests.
- **A skeleton heading that differs from the page's.** The skeleton's title must be the same
  message the loaded page shows, or the heading changes as the data comes. Pinned by Task 3's and
  Task 4's page tests, which compare the heading during and after the wait.
- **Horizontal scrolling at 360 px in the portal.** A fixed-width block wider than a phone breaks
  the portal's mobile-first rule. Pinned by Task 8's test that no portal shape uses a fixed width
  above `w-72` outside `max-w-full`.

---

### Task 1: Panel loading pieces

**Files:**

- Modify: `apps/panel/src/shared/ui/skeleton.tsx` (add `motion-reduce:animate-none`)
- Create: `apps/panel/src/shared/ui/loading.tsx`
- Modify: `apps/panel/src/shared/ui/index.ts` (`export * from './loading'`)
- Test: `apps/panel/src/shared/ui/loading.test.tsx`

**Interfaces:**

- Produces, all from `apps/panel/src/shared/ui`:
  - `Loading({ children }: { children: ReactNode }): ReactNode`: an `sr-only`
    `<span role="status" aria-busy="true">Loading…</span>` (the `Trans` message), then
    `children`; inside another `Loading` it renders `children` alone.
  - `Blocks({ className, children }: { className?: string; children: ReactNode })`: a `div` with
    `aria-hidden="true"`, `data-slot="skeleton-blocks"`, and the appearance classes
    `animate-in fade-in fill-mode-backwards delay-200 duration-300 motion-reduce:animate-none`
    unless its `Loading` follows another wait. Outside any `Loading` it is always delayed.
  - `TableSkeleton({ columns, rows = 5 }: { columns: number; rows?: number })`: the `Table` of
    `shared/ui` inside `Blocks` with `data-slot="skeleton-table"`: `columns` header cells and
    `rows` body rows of `columns` cells, each a `Skeleton` line.
  - `FormSkeleton({ fields = 4, action = true }: { fields?: number; action?: boolean })`: inside
    `Blocks` with `data-slot="skeleton-form"`: `fields` × (`data-slot="skeleton-field"`: a label
    line `h-4` over an `h-8.5` control, `max-w-md`), then an `h-8.5` button block with
    `data-slot="skeleton-action"` when `action`.
  - `TextSkeleton({ lines = 3 }: { lines?: number })`: `lines` lines `h-4`, the last at two
    thirds, `data-slot="skeleton-text"`.
  - `TilesSkeleton({ count = 3 }: { count?: number })`: a responsive grid of `count` tile blocks
    `h-24`, `data-slot="skeleton-tiles"`.
  - `ChartSkeleton()`: one block `h-64 w-full rounded-xl`, `data-slot="skeleton-chart"`.
  - `PageSkeleton({ title, description = false, children }: { title?: ReactNode; description?: boolean; children?: ReactNode })`:
    a `Loading` holding the real `PageHeader` with `title` when given, else a heading block
    `data-slot="skeleton-heading"`; a description line when `description`; then `children`.
  - `ShellSkeleton()`: a `Loading` holding a static picture of `PanelFrame` (no sidebar context
    needed): a `w-64` sidebar column `data-slot="skeleton-sidebar"` with a switcher block and
    menu lines, hidden under `md`; a `h-16` top bar; a content area with a heading block and a
    `TextSkeleton`.
  - Module constant `FOLLOW_WINDOW_MS = 300`; the follow state (regions mounted now, `Date.now()`
    of the last unmount) lives in `loading.tsx`, decided once when a region mounts.

- [ ] **Step 1: Write the failing tests** in `loading.test.tsx`, each starting with
      `vi.useFakeTimers({ toFake: ['Date'] })` and `vi.setSystemTime(start + 10_000 * n)` so that
      no test follows the previous one:

```tsx
it('announces one status with the loading message', () => {
  render(<Loading><TableSkeleton columns={3} /></Loading>)
  const [status, ...more] = screen.getAllByRole('status')
  expect(more).toHaveLength(0)
  expect(status.getAttribute('aria-busy')).toBe('true')
  expect(status.textContent).toBe('Loading…')
})
it('nests without a second status', () => {
  render(<Loading><Loading><TextSkeleton /></Loading></Loading>)
  expect(screen.getAllByRole('status')).toHaveLength(1)
})
it('hides its blocks from assistive technology', () => {
  const { container } = render(<Loading><TextSkeleton /></Loading>)
  expect(container.querySelector('[data-slot=skeleton-blocks]')?.getAttribute('aria-hidden')).toBe('true')
})
it('shows the blocks of a first wait late', () => {
  const { container } = render(<Loading><TextSkeleton /></Loading>)
  expect(container.querySelector('[data-slot=skeleton-blocks]')?.className).toContain('delay-200')
})
it('shows the blocks of a wait that replaces another at once', () => {
  const { container, rerender } = render(<Loading key="a"><TextSkeleton /></Loading>)
  rerender(<Loading key="b"><TextSkeleton /></Loading>)
  expect(container.querySelector('[data-slot=skeleton-blocks]')?.className).not.toContain('delay-200')
})
it('shows the blocks of a wait within 300 ms of another at once, and late after that', () => {
  // unmount one, advance 299 ms, render another: no delay; unmount, advance 301 ms: delay again
})
it('draws a table of the asked columns and rows', () => {
  const { container } = render(<TableSkeleton columns={4} rows={2} />)
  expect(container.querySelectorAll('thead th')).toHaveLength(4)
  expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
  expect(container.querySelectorAll('tbody tr:first-child td')).toHaveLength(4)
})
it('draws a form of the asked fields, with its button unless left out', () => {
  // fields={3} → 3 [data-slot=skeleton-field] and one [data-slot=skeleton-action];
  // action={false} → no [data-slot=skeleton-action]
})
it('keeps a known page title a real heading outside the status and the hidden blocks', () => {
  render(<PageSkeleton title="Discount codes"><TableSkeleton columns={2} /></PageSkeleton>)
  const heading = screen.getByRole('heading', { level: 1, name: 'Discount codes' })
  expect(heading.closest('[role=status],[aria-hidden=true]')).toBeNull()
  expect(screen.getAllByRole('status')).toHaveLength(1)
})
it('draws a heading block when the page title comes with the data', () => {
  // no title → no heading role, one [data-slot=skeleton-heading]
})
it('draws the frame with its sidebar for the gates', () => {
  // ShellSkeleton → one status, one [data-slot=skeleton-sidebar]
})
it('stops the pulse for reduced motion', () => {
  const { container } = render(<Skeleton />)
  expect(container.firstElementChild?.className).toContain('motion-reduce:animate-none')
})
```

- [ ] **Step 2: Run** `pnpm --filter @opos/panel exec vitest run src/shared/ui/loading.test.tsx`;
      expected: FAIL, `loading` cannot be resolved.
- [ ] **Step 3: Implement** the interfaces above in `loading.tsx`, the class in `skeleton.tsx`,
      the export in `index.ts`. The nesting and the follow decision go through one React context
      that `Loading` provides with `{ delayed: boolean }`.
- [ ] **Step 4: Run** the same test, then `pnpm --filter @opos/panel exec vitest run
      src/styles.test.ts src/shared/ui`; expected: PASS (the styles test fails on a class Tailwind
      cannot build).
- [ ] **Step 5: Commit** `feat(panel): add skeletons shaped like the content`.

### Task 2: Panel gates, frame and sign-in pages

**Files:**

- Modify: `apps/panel/src/features/auth/components/require-session.tsx` (`ShellSkeleton`)
- Modify: `apps/panel/src/features/tenants/components/memberships-gate.tsx` (`ShellSkeleton`)
- Modify: `apps/panel/src/features/tenants/components/tenant-layout.tsx` (`PageSkeleton` with a
  `TextSkeleton`, inside the real `PanelFrame`)
- Modify: `apps/panel/src/features/editions/pages/convention-entry-page.tsx` (`PageSkeleton` with a
  `TextSkeleton`)
- Modify: `apps/panel/src/features/auth/pages/{login,mfa,confirm,invitation}-page.tsx` and
  `apps/panel/src/features/auth/components/accept-invitation.tsx`: `AuthLayout` with the page's
  real title, its card holding `<Loading><FormSkeleton fields={n} /></Loading>`, `n` the fields
  the page then shows (sign-in 2, MFA 1; a page that then shows only a button: `fields={0}`)
- Modify: `apps/panel/src/features/tenants/components/area-frame.tsx`: a prop
  `menuPending?: boolean` drawing, in place of the menu, a `SidebarGroup` with five
  `SidebarMenuSkeleton showIcon` items inside `Blocks` (silent)
- Modify: `apps/panel/src/features/editions/components/edition-layout.tsx`: `menuPending` while
  `useEditionBySlug(...).isPending`
- Modify: `apps/panel/src/features/tenants/components/area-switcher.tsx`: on an edition's route
  while `editions.isPending`, the switcher's title and subtitle are `span`s with the `Skeleton`
  classes and `aria-hidden` (a `div` is not allowed inside its button)
- Test: `require-session.test.tsx`, `memberships-gate.test.tsx` (new), `tenant-layout.test.tsx`,
  `login-page.test.tsx`, `edition-layout.test.tsx`, `area-switcher.test.tsx`, each beside its file

**Interfaces:**

- Consumes: `Loading`, `Blocks`, `FormSkeleton`, `TextSkeleton`, `PageSkeleton`, `ShellSkeleton`
  (Task 1); `SidebarMenuSkeleton` of `shared/ui/sidebar.tsx`.
- Produces: `AreaFrame({ menu, menuPending })`.

- [ ] **Step 1: Write the failing tests**:
  - `require-session.test.tsx`: "shows the frame's skeleton while the session is read":
    `[data-slot=skeleton-sidebar]` present; the existing aria-busy assertion stays.
  - `memberships-gate.test.tsx`: same, while the memberships are read; the children appear
    after.
  - `tenant-layout.test.tsx`: while the tenant is read, `[data-slot=skeleton-heading]` present
    inside the frame.
  - `login-page.test.tsx`: "waits in the shape of its card": while the session is read,
    `getByRole('heading', { name: 'Sign in' })` and two `[data-slot=skeleton-field]`.
  - `edition-layout.test.tsx`: while the edition is read, `[data-sidebar=menu-skeleton]` items
    present, **no `role="status"` among them**, and no `nav`.
  - `area-switcher.test.tsx`: on an edition's route while the editions are read, the convention's
    name is not shown as the title, and **no `role="status"`** is in the switcher.
- [ ] **Step 2: Run** `pnpm --filter @opos/panel exec vitest run src/features/auth
      src/features/tenants src/features/editions`; expected: the new cases FAIL.
- [ ] **Step 3: Implement** the changes listed under Files.
- [ ] **Step 4: Run** the same command; expected: PASS, the existing tests unchanged.
- [ ] **Step 5: Commit** `feat(panel): wait in the frame's and the card's skeletons`.

### Task 3: Panel list pages

The page-level wait returns `<PageSkeleton title={…the page's heading message…} description>`
with, as its children, the page's first `Section` (its real title) holding `<TableSkeleton
columns={…the table's columns…} />`. A wait inside a drawn page becomes
`<Loading><TableSkeleton columns={…} /></Loading>` in its place. The actions of the header are left
out while the member's permissions are unknown.

**Files:** Modify the waits of

- `apps/panel/src/features/catalog/pages/{add-ons,merchandise,ticket-holders,ticket-types}-page.tsx`
- `apps/panel/src/features/discounts/pages/discount-codes-page.tsx`
- `apps/panel/src/features/edition-map/pages/map-page.tsx`
- `apps/panel/src/features/editions/pages/editions-page.tsx`
- `apps/panel/src/features/faq/pages/faq-page.tsx`
- `apps/panel/src/features/orders/pages/{emails,orders,production-numbers}-page.tsx`
- `apps/panel/src/features/partners/pages/partners-page.tsx`
- `apps/panel/src/features/scanner/pages/{scanners,edition-scanner}-page.tsx`
- `apps/panel/src/features/shop/pages/edition-documents-page.tsx`
- `apps/panel/src/features/team/pages/{edition-access,team}-page.tsx`
- Test: `discount-codes-page.test.tsx`, `orders-page.test.tsx`

**Interfaces:** Consumes `Loading`, `PageSkeleton`, `TableSkeleton` (Task 1), `Section` of
`shared/ui/page.tsx`.

- [ ] **Step 1: Write the failing tests**: in `discount-codes-page.test.tsx`, "shows its heading
      and a table's skeleton while the codes load": `readCodes` returns `new Promise(() => {})`;
      expect `getByRole('heading', { level: 1, name: 'Discount codes' })`, one
      `[data-slot=skeleton-table]` with 7 header cells for a member who may write, and one
      status; once `readCodes` resolves, the same heading still stands. The same case in
      `orders-page.test.tsx` with the orders table's columns.
- [ ] **Step 2: Run** `pnpm --filter @opos/panel exec vitest run src/features/discounts
      src/features/orders`; expected: the new cases FAIL.
- [ ] **Step 3: Implement** the waits of every file listed, reading each table's columns from the
      page.
- [ ] **Step 4: Run** `pnpm --filter @opos/panel test`; expected: PASS.
- [ ] **Step 5: Commit** `feat(panel): wait in the table's skeleton on list pages`.

### Task 4: Panel entity pages and forms

The page-level wait returns `<PageSkeleton title={…} description>` with the page's first
`Section` (its real title) holding `<FormSkeleton fields={…} />`; an entity's own page whose
heading is the entity's name uses no `title`. A detail page with little to fill (an email, an
order) takes `TextSkeleton` and, where its main part is a table, `TableSkeleton`.

**Files:** Modify the waits of

- `apps/panel/src/features/catalog/pages/{add-on,custom-field,merchandise-item,new-add-on,new-custom-field,ticket-type}-page.tsx`
- `apps/panel/src/features/discounts/pages/{discount-code,new-discount-code}-page.tsx`
- `apps/panel/src/features/edition-map/pages/{new-spot,new-travel-option,spot,travel-option}-page.tsx`
- `apps/panel/src/features/editions/pages/edition-settings-page.tsx`
- `apps/panel/src/features/faq/pages/{new-question,question}-page.tsx`
- `apps/panel/src/features/orders/pages/{email,manual-order,order}-page.tsx`
- `apps/panel/src/features/partners/pages/{new-partner,new-section,partner,section}-page.tsx`
- `apps/panel/src/features/scanner/pages/new-scanner-page.tsx`
- `apps/panel/src/features/shop/pages/{consent,document,edition-shop,new-consent,new-document}-page.tsx`
  and `apps/panel/src/features/shop/components/{provider-account-section,seller-section}.tsx`
- `apps/panel/src/features/team/pages/member-page.tsx`
- `apps/panel/src/features/branding/pages/branding-page.tsx`
- `apps/panel/src/features/link-previews/pages/edition-link-preview-page.tsx` and
  `apps/panel/src/features/link-previews/components/link-preview-editor.tsx`
- `apps/panel/src/features/tenants/pages/settings-page.tsx` if it waits
- `apps/panel/src/features/account/pages/account-page.tsx`: while the account is read, its form
  becomes `<Loading><FormSkeleton fields={…} /></Loading>` instead of disabled empty fields
- Test: `discount-code-page.test.tsx`, `account-page.test.tsx`

**Interfaces:** Consumes `Loading`, `PageSkeleton`, `FormSkeleton`, `TextSkeleton`,
`TableSkeleton` (Task 1).

- [ ] **Step 1: Write the failing tests**: `discount-code-page.test.tsx`: "shows its heading and a
      form's skeleton while the code loads": `[data-slot=skeleton-form]` present, one status, no
      textbox, and the heading during the wait equals the heading after it.
      `account-page.test.tsx`: while the account is read, `[data-slot=skeleton-form]` present and
      no textbox (the old disabled fields are gone); after, the fields hold the account's values.
- [ ] **Step 2: Run** `pnpm --filter @opos/panel exec vitest run src/features/discounts
      src/features/account`; expected: the new cases FAIL.
- [ ] **Step 3: Implement** the waits of every file listed.
- [ ] **Step 4: Run** `pnpm --filter @opos/panel test`; expected: PASS.
- [ ] **Step 5: Commit** `feat(panel): wait in the form's skeleton on entity pages`.

### Task 5: Panel dashboard and sales, and `LoadingView` gone

**Files:**

- Modify: `apps/panel/src/features/editions/pages/edition-dashboard-page.tsx` (`PageSkeleton`
  with `TilesSkeleton` and what the dashboard draws below)
- Modify: `apps/panel/src/features/sales/pages/sales-page.tsx` (`TilesSkeleton`,
  `ChartSkeleton`, `TableSkeleton` as the page draws them)
- Modify: `apps/panel/src/shared/ui/messages.tsx` (delete `LoadingView`)
- Test: `edition-dashboard-page.test.tsx`, `sales-page.test.tsx`

- [ ] **Step 1: Write the failing tests**: each page, while its data loads, shows
      `[data-slot=skeleton-tiles]` (and `[data-slot=skeleton-chart]` on the sales page) and one
      status.
- [ ] **Step 2: Run** `pnpm --filter @opos/panel exec vitest run src/features/editions
      src/features/sales`; expected: the new cases FAIL.
- [ ] **Step 3: Implement** both pages, then delete `LoadingView`.
- [ ] **Step 4: Run** `pnpm --filter @opos/panel typecheck && pnpm --filter @opos/panel lint &&
      pnpm --filter @opos/panel test`; expected: no error (the type checker proves nothing calls
      `LoadingView`), all tests PASS. `grep -rn LoadingView apps/panel/src` prints nothing.
- [ ] **Step 5: Commit** `feat(panel): wait in skeletons on the dashboard and sales`.

### Task 6: Admin loading pieces

**Files:**

- Create: `apps/admin/src/shared/ui/skeleton.tsx` by
  `pnpm --dir apps/admin exec shadcn add skeleton`, then `motion-reduce:animate-none`
- Create: `apps/admin/src/shared/ui/loading.tsx`: `Loading`, `Blocks`, `TableSkeleton`,
  `FormSkeleton`, `TextSkeleton`, `PageSkeleton` as in Task 1, on the admin's own `Table`,
  `PageHeader` and control height; `ShellSkeleton()` pictures `AdminFrame`: the `max-w-5xl`
  column, its bordered header row with a label block and the account's line, a row of navigation
  blocks `data-slot="skeleton-navigation"`, a heading block and a `TextSkeleton`
- Modify: `apps/admin/src/shared/ui/index.ts`
- Test: `apps/admin/src/shared/ui/loading.test.tsx` (Task 1's cases that apply, the shell's
  asserting `[data-slot=skeleton-navigation]`), and `components.test.ts` if it lists the CLI's
  components

**Interfaces:** Produces the same names and signatures as Task 1 in `apps/admin/src/shared/ui`,
without `TilesSkeleton` and `ChartSkeleton`.

- [ ] **Step 1: Write the failing tests** in `loading.test.tsx`.
- [ ] **Step 2: Run** `pnpm --filter @opos/admin exec vitest run src/shared/ui/loading.test.tsx`;
      expected: FAIL.
- [ ] **Step 3: Implement**: the CLI first, then `loading.tsx` and the export.
- [ ] **Step 4: Run** `pnpm --filter @opos/admin exec vitest run src/shared/ui src/styles.test.ts`;
      expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): add skeletons shaped like the content`.

### Task 7: Admin waits, and `LoadingView` gone

**Files:**

- Modify: `apps/admin/src/features/auth/components/require-session.tsx` (`ShellSkeleton`)
- Modify: `apps/admin/src/features/auth/pages/{login,mfa}-page.tsx` (the admin's `AuthLayout`
  with its real title and `<Loading><FormSkeleton fields={2 | 1} /></Loading>`)
- Modify: `apps/admin/src/features/access/components/admin-gate.tsx` (inside the real frame: a
  `Loading` with the navigation row's blocks, a heading block and a `TextSkeleton`; the same for
  the sign-in grown too old)
- Modify: `apps/admin/src/features/conventions/pages/convention-page.tsx` (`PageSkeleton`, no
  title, with `FormSkeleton`)
- Modify: `apps/admin/src/features/log/pages/log-page.tsx` (`PageSkeleton` with its title and
  `TableSkeleton`)
- Modify: `apps/admin/src/features/profiles/pages/{profile-reports,taken-down-profiles}-page.tsx`
  (`<Loading><TableSkeleton /></Loading>` in place)
- Modify: `apps/admin/src/features/profiles/pages/{profile,profile-report}-page.tsx`
  (`PageSkeleton` with `TextSkeleton`)
- Modify: `apps/admin/src/shared/ui/messages.tsx` (delete `LoadingView`)
- Test: `require-session.test.tsx`, `admin-gate.test.tsx`, `log-page.test.tsx`,
  `convention-page.test.tsx`

- [ ] **Step 1: Write the failing tests**: the session wait shows
      `[data-slot=skeleton-navigation]` and keeps `aria-busy`; the gate's wait shows the
      navigation row's blocks with one status; the log page shows its heading and
      `[data-slot=skeleton-table]`; the convention page shows `[data-slot=skeleton-form]`.
- [ ] **Step 2: Run** `pnpm --filter @opos/admin test`; expected: the new cases FAIL.
- [ ] **Step 3: Implement** every file listed, then delete `LoadingView`.
- [ ] **Step 4: Run** `pnpm --filter @opos/admin typecheck && pnpm --filter @opos/admin lint &&
      pnpm --filter @opos/admin test`; expected: PASS; `grep -rn LoadingView apps/admin/src`
      prints nothing.
- [ ] **Step 5: Commit** `feat(admin): wait in skeletons shaped like the content`.

### Task 8: Portal loading pieces

**Files:**

- Create: `apps/portal/src/shared/ui/skeleton.tsx` by
  `pnpm --dir apps/portal exec shadcn add skeleton`, then `motion-reduce:animate-none`
- Create: `apps/portal/src/shared/ui/loading.tsx`: `Loading`, `Blocks`, `TextSkeleton`,
  `FormSkeleton` (controls `h-11`, full width) as in Task 1, and:
  - `PageSkeleton({ title, width = 'text', children }: { title?: ReactNode; width?: 'text' | 'wide'; children?: ReactNode })`:
    a `Loading` holding the folder plate of `Page`: a back-link block, the real heading when
    `title` is given, else a heading block on the plate `data-slot="skeleton-heading"`, then
    `children` in the screen's column at `width`
  - `LinkSkeleton()`: a silent `span` (no status) with the `Skeleton` classes, the height and
    width of a header link, `data-slot="skeleton-link"`, for the header
- Modify: `apps/portal/src/shared/ui/index.ts`
- Test: `apps/portal/src/shared/ui/loading.test.tsx`: Task 1's cases that apply, plus "draws no
  block wider than a phone": every element under each shape rendered has no class matching
  `/\bw-(7[6-9]|[89]\d|\d{3,})\b|\bw-\[/` (fixed widths above `w-72`) unless it also has
  `max-w-full`; and `LinkSkeleton` renders **no `role="status"`**

**Interfaces:** Produces `Loading`, `Blocks`, `TextSkeleton`, `FormSkeleton`, `PageSkeleton`,
`LinkSkeleton` in `apps/portal/src/shared/ui`.

- [ ] **Step 1: Write the failing tests.**
- [ ] **Step 2: Run** `pnpm --filter @opos/portal exec vitest run
      src/shared/ui/loading.test.tsx`; expected: FAIL.
- [ ] **Step 3: Implement**: the CLI first, then `loading.tsx` and the export.
- [ ] **Step 4: Run** `pnpm --filter @opos/portal exec vitest run src/shared/ui
      src/styles.test.ts`; expected: PASS.
- [ ] **Step 5: Commit** `feat(portal): add skeletons shaped like the content`.

### Task 9: Portal account, sign-in, profile and shop waits

**Files:**

- Modify: `apps/portal/src/features/auth/components/require-session.tsx` (`PageSkeleton` with a
  `TextSkeleton`: the layout already stands)
- Modify: `apps/portal/src/features/auth/pages/{login,register,mfa,confirm}-page.tsx` (the page's
  own frame with its real title and `<Loading><FormSkeleton fields={…} /></Loading>`)
- Modify: `apps/portal/src/features/account/pages/account-page.tsx` (`PageSkeleton` with its title
  and `FormSkeleton`)
- Modify: `apps/portal/src/features/profile/pages/{my-profile,profile,report-profile}-page.tsx`
  and a new shape in the profile feature, `ProfileSkeleton()` (an avatar circle, a name line, a
  `TextSkeleton`) in `apps/portal/src/features/profile/components/profile-skeleton.tsx`
- Modify: `apps/portal/src/features/profile/components/profile-summary.tsx`: while read, a silent
  `Blocks` with the small avatar circle, one line and the link's line, in place of `null`
- Modify: `apps/portal/src/features/shop/pages/{checkout,order-link,result,shop}-page.tsx`
  (`PageSkeleton` with `FormSkeleton` for the checkout and the shop, `TextSkeleton` for the
  order link and the result)
- `apps/portal/src/features/shop/components/my-orders.tsx` stays as it is (decided: it usually
  ends empty)
- Test: `login-page.test.tsx`, `account-page.test.tsx`, `profile-summary.test.tsx`,
  `profile-skeleton.test.tsx` (new)

- [ ] **Step 1: Write the failing tests**: the sign-in page waits with its heading and two
      `[data-slot=skeleton-field]`; the account page waits with its heading and
      `[data-slot=skeleton-form]`; the profile summary, while read, shows its blocks and **no
      `role="status"`**; `ProfileSkeleton` draws one circle and a `[data-slot=skeleton-text]`.
- [ ] **Step 2: Run** `pnpm --filter @opos/portal exec vitest run src/features/auth
      src/features/account src/features/profile`; expected: the new cases FAIL.
- [ ] **Step 3: Implement** every file listed.
- [ ] **Step 4: Run** `pnpm --filter @opos/portal test`; expected: PASS.
- [ ] **Step 5: Commit** `feat(portal): wait in skeletons on account and shop pages`.

### Task 10: Portal conventions and header, and `LoadingView` gone

**Files:**

- Modify: `apps/portal/src/features/conventions/components/edition-directory.tsx`: while the list
  is read, `<Loading>` with a new `EditionDirectorySkeleton` in
  `apps/portal/src/features/conventions/components/edition-directory-skeleton.tsx`: a group
  heading block and three blocks shaped like the directory's edition entries, read from `Groups`
- Modify: `apps/portal/src/features/conventions/pages/convention-page.tsx` (both waits:
  `PageSkeleton` with a `TextSkeleton`; the editions part with `EditionDirectorySkeleton`)
- Modify: `apps/portal/src/features/conventions/pages/edition-page.tsx` (`PageSkeleton
  width="wide"` with a picture block of the edition page's picture ratio and a `TextSkeleton`)
- Modify: `apps/portal/src/app/layout.tsx`: while the session is read, `LinkSkeleton` in the
  header's link place
- Modify: `apps/portal/src/shared/ui/messages.tsx` (delete `LoadingView`)
- Test: `edition-directory.test.tsx`, `edition-page.test.tsx`, `layout.test.tsx`

- [ ] **Step 1: Write the failing tests**: the directory, while read, shows its skeleton with one
      status; the edition page shows `[data-slot=skeleton-heading]`; the layout, while the session
      is read, shows `[data-slot=skeleton-link]` in the header, neither "Sign in" nor "Account",
      and **no `role="status"`** in the header (the existing case that found the place empty
      changes to this).
- [ ] **Step 2: Run** `pnpm --filter @opos/portal exec vitest run src/features/conventions
      src/app/layout.test.tsx`; expected: the new cases FAIL.
- [ ] **Step 3: Implement** every file listed, then delete `LoadingView`.
- [ ] **Step 4: Run** `pnpm --filter @opos/portal typecheck && pnpm --filter @opos/portal lint &&
      pnpm --filter @opos/portal test`; expected: PASS; `grep -rn LoadingView apps/portal/src`
      prints nothing.
- [ ] **Step 5: Commit** `feat(portal): wait in skeletons on conventions and the header`.

### Task 11: Documents

**Files:**

- Modify: `docs/ARCHITECTURE.md`, Frontends: one bullet, the rule as the target state: a wait
  shows the skeleton of what comes, through the `Loading` and the shapes of `shared/ui`, one
  status per wait, a silent skeleton in a slot that nearly always fills, nothing in one that
  usually ends empty
- Create: `docs/adr/0150-show-a-wait-as-a-skeleton-of-what-comes.md`, linked from that bullet
  (the context, A and C turned down, the consequences: the delay, reduced motion, the one status)
- Delete: `docs/briefs/0004-skeleton-loading.md`, this plan, and their rows in
  `docs/briefs/README.md`, since nobody works from them once the code and the record hold them
  *(our call)*

- [ ] **Step 1:** Run the `docs-sync` skill on the branch's diff; it writes the bullet and the
      record and checks the links, anchors and glossary.
- [ ] **Step 2: Run** `pnpm format && node scripts/markdown-tables.mjs docs/ARCHITECTURE.md
      docs/briefs/README.md && pnpm test:scripts`; expected: no error
      (`.claude/agent-docs.test.mjs` checks the cited paths).
- [ ] **Step 3: Commit** `docs(repo): record the skeleton as the shape of a wait`.

### Task 12: Checks before the PR

- [ ] **Step 1: Run** `pnpm typecheck && pnpm lint && pnpm format` and the three applications'
      tests; expected: all green.
- [ ] **Step 2:** Run the `i18n-reviewer` agent on the branch; fix what it reports.
- [ ] **Step 3:** With the stack up (`pnpm stack:up`, `pnpm db:migrate && pnpm db:seed`), run
      `pnpm test:e2e`; expected: green. A spec that took a heading as the sign of a loaded page
      waits for the data instead, in a `test(e2e)` commit.
- [ ] **Step 4:** Look at each kind of wait in the running applications, light and dark theme,
      the portal at 360 px, with the network slowed: the blocks visible on the card surfaces in
      both themes, no horizontal scroll, no jump when the data comes.

### Task 13: The recording for the PR

Nothing of this task enters the repository; everything lives in the session's scratch directory.

- [ ] **Step 1:** `git worktree add --detach <scratch>/before origin/develop`, then
      `pnpm install --frozen-lockfile && pnpm i18n:compile` there.
- [ ] **Step 2:** Write `<scratch>/record.mjs`: Playwright Chromium, a context with
      `recordVideo: { dir, size: { width: 1280, height: 800 } }` (the portal's scenes at
      `{ width: 390, height: 844 }`), every request to the API's origin held 1.5 s by
      `context.route` before `route.continue()`, sign-in as the e2e fixtures do. Scenes: a deep
      link to the panel's discount codes, a discount code's page, the portal's home page and an
      edition's page, the admin's conventions, the panel's orders in the dark theme. One video per
      scene, named by it.
- [ ] **Step 3:** Run the applications from `<scratch>/before`, record into
      `<scratch>/recordings/before`; stop them; run them from the branch, record into
      `<scratch>/recordings/after`.
- [ ] **Step 4:** Convert each video:
      `ffmpeg -i in.webm -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart out.mp4`, and a
      GIF of the panel's deep link through `palettegen`/`paletteuse` at 12 fps.
- [ ] **Step 5:** `git worktree remove <scratch>/before`; hand the user the absolute paths of the
      clips to drop into the PR's description.
