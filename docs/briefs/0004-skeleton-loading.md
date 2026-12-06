# Skeleton loading

2026-12-05. Source: the team, for the look of the panel, the portal and the admin application.
Working design toward one branch, `feat/skeleton-loading`; it binds nothing once the code holds it.

## Intent

While a screen reads what it shows, it shows the shape of what comes: grey blocks where the table,
the form, the heading or the cards will stand, instead of the word "Loading…". The team wants the
three applications to look more modern; a skeleton shaped like the content is how current
interfaces wait.

## Where it stands

- Every wait goes through one `LoadingView` per application, in `src/shared/ui/messages.tsx`: the
  text "Loading…" in a `role="status"` with `aria-busy`. The panel calls it in about 99 places in
  60 files, the portal in 18, the admin application in 10.
- The calls are of three kinds:
  - **gates**, before any frame stands: the session (`RequireSession`, the sign-in, MFA and
    confirmation pages), the panel's memberships and tenant (`MembershipsGate`, `TenantLayout`),
    the admin's `AdminGate`;
  - **a whole page**: `if (isPending) return <LoadingView />`, 71 times in the panel. The page's
    header goes with it, so the heading appears only with the data;
  - **a part of a drawn page**: a list inside a `Section`, the portal's edition directory; 28
    times in the panel.
- A few waits pass `LoadingView` by and show nothing until their data comes: the panel's edition
  menu in the sidebar and its convention switcher, the fields of the panel's account page (empty
  and disabled), the portal header's place for "Sign in" or "Account", the portal's own orders on
  a convention's page and the profile summary on the account page.
- shadcn/ui's `Skeleton` is in the panel's `shared/ui` alone (the sidebar and the catalog's
  pictures use it). The portal and the admin application have none.
- Nine test files find the text "Loading…"; no e2e test does.
- The portal's body is drawn in the browser alone: its server fills only the head, so the page is
  blank until the JavaScript runs whatever React draws.

## Goals

- Every wait in the three applications shows a skeleton shaped like what replaces it: a table's
  skeleton where a table comes, a form's where a form comes, the frame and its menu where the
  frame comes.
- A part outside `LoadingView` that comes in nearly every case gets its skeleton too: the
  panel's edition menu and convention switcher, the account page's form, the portal header's
  link. A part that usually ends empty, such as a visitor's own orders, stays as it is, since a
  skeleton that then vanishes would itself move the page. *(Decided by the team.)*
- What a page knows before its data stays drawn: a heading whose text does not come from the
  data is the real heading during the wait, so it does not jump when the data comes.
- When the data comes, the content takes the skeleton's place with little movement around it.
- A screen reader still hears that the screen is loading, once per wait.

## Non-goals

- No change to how data is read: no Suspense, no router loaders, no prefetching. Every
  `isPending` check stays where it is; only what it returns changes.
- No skeleton in the portal's `index.html` before the JavaScript runs.
- No change to the pending state of a button or a form while a write runs, to error screens or to
  empty states.
- No change to the pictures that already keep their place from the API's width and height.

## Anti-goals

- A skeleton that flashes for a wait too short to see.
- A skeleton whose shape is far from the content, so that the page jumps when the data comes.
- A pulse for someone whose system asks for reduced motion.
- A colour, radius or size outside the tokens of `src/styles.css`.
- Silence for a screen reader, or a skeleton it reads block by block.
- A new user-facing string without its `pl` translation.

## Approaches

| Approach                                 | What it is                                                                                                      | Trade-off                                                                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. One generic skeleton                  | `LoadingView` draws a few grey bars instead of its text                                                         | three components; every wait looks the same, and the heading still jumps                                                                                                  |
| **B. Skeletons shaped like the content** | a few shapes in each application's `shared/ui`; every call of `LoadingView` gets the shape of what it waits for | about 127 call sites, mechanical, no change to data reading; **chosen by the team**: it is the only one that gives each element its own skeleton and keeps headings still |
| C. Suspense and route loaders            | the reads move to `useSuspenseQuery` or React Router loaders, and a route's fallback is its skeleton            | rewrites the reading and the permission checks of every page: an architecture change for a change of look                                                                 |

## Design

### The pieces, in each application's `src/shared/ui`

- **`Skeleton`**: shadcn/ui's, added to the portal and the admin application by the CLI each
  application pins (`pnpm --dir apps/<app> exec shadcn add skeleton`), kept as the CLI writes it
  but for one class the design needs: its pulse stops under `prefers-reduced-motion`
  (`motion-reduce:animate-none`). The panel's gets the same class.
- **A loading region** (name the builder's): the one element per wait that a screen reader hears.
  `role="status"`, `aria-busy="true"`, the existing message `Loading…` in an `sr-only` span, and
  the skeleton blocks inside it `aria-hidden`. A shape inside another shape announces nothing of
  its own: one status per wait, however the shapes nest.
- **The appearance delay**: the blocks of the first wait become visible about 200 ms after its
  region mounts, by CSS (an animation delay on opacity), with no timer in JavaScript; the
  `sr-only` message is in the DOM at once, so the tests that find "Loading…" keep finding it.
  A wait that follows another, while that one still shows or right after it ended (a deep link
  into the panel passes the session, the memberships, the tenant, the edition and the section in
  turn), shows its blocks at once, so the skeleton does not blink between the steps: a little
  state shared by the regions, still no timer. *(Our call.)* Under reduced motion the blocks may
  appear at once.
- **Shapes**, each a composition of `Skeleton` blocks sized like what it stands for:
  - a table: the header row and a few body rows (5 by default), with the number of columns the
    table will have;
  - a form: a few fields (4 by default), each a label line over a control of the control height
    of `shared/ui`, and a button;
  - a page header: the real title when the page knows it before its data, else a heading-sized
    block; a line for the description when the description comes from the data;
  - lines of text, for a paragraph or a detail list;
  - the panel's and the admin's frame: the sidebar or the navigation with its items
    (`SidebarMenuSkeleton` in the panel), the top bar and an empty content area, for the gates;
  - the auth card of the panel's and the admin's `AuthLayout`, for the sign-in pages;
  - the portal's own shapes, from what its pages draw: the folder plate of `Page` with its heading,
    the edition directory's cards under a group heading, a profile (avatar, name, lines), the
    edition page (plate, picture, facts), the account's and the checkout's forms, the auth card.
- `LoadingView` is removed from each application once nothing calls it, so that the type checker
  refuses a new call.

### Where each kind of wait goes

- **A gate** in front of the frame (`RequireSession`, `MembershipsGate`, `AdminGate`) shows the
  frame's skeleton in the panel and the admin application; `TenantLayout`, already inside the
  real frame, shows the skeleton of its content. The portal's gates, whose layout already
  stands, show the shape of the page behind them.
- **A sign-in page** (sign-in, MFA, confirmation, invitation) waits in the shape of its auth
  card in all three applications, since the card is what it shows. *(Our call: the frame would
  be a shape far from the card.)*
- **A whole page** returns its header and the skeleton of its body: the real title where the page
  knows it, the actions left out while the member's permissions are unknown, and below it the
  shape of the page's main part (a table for a list page, a form for an entity's page, the tiles
  and the chart for the dashboard and the sales page).
- **A part of a drawn page** shows that part's shape in its place, inside its `Section`.
- **A part outside `LoadingView`** that nearly always comes shows its shape where it will stand:
  menu items under the sidebar's group, a switcher-sized block, a link-sized block in the
  portal's header, the account form's fields. Its test that found nothing in the slot during the
  wait now finds the skeleton.
- A page whose wait ends on "no permissions" or an error replaces its skeleton as it replaces
  "Loading…" today.

```
Discount codes                          (the real heading)
▒▒▒▒▒▒▒▒▒▒▒▒                            (the edition's name, from the data)
┌ Discount codes of the edition ───────────────────────┐
│ ▒▒▒▒▒▒   ▒▒▒▒    ▒▒▒▒    ▒▒▒▒▒▒▒▒     ▒▒▒▒           │
│ ▒▒▒▒▒▒▒  ▒▒▒     ▒▒▒▒▒   ▒▒▒▒▒▒▒▒▒    ▒▒▒▒           │
│ ▒▒▒▒▒    ▒▒▒▒    ▒▒▒▒    ▒▒▒▒▒▒▒      ▒▒▒▒           │
└──────────────────────────────────────────────────────┘
```

### Order of the work

One commit per application, each green on its own, tests first as the repository asks: the panel
(the most calls, `Skeleton` already there), then the admin application (the panel's pieces, few
calls), then the portal (its own shapes). Each commit adds the pieces with their unit tests and
moves every call of its application.

### Recording for the PR

The PR carries a recording of the waits, before and after, made in the running applications.
*(Asked by the team; the "before" is our call.)*

- A Playwright script outside the repository (the session's scratch directory), run against the
  local stack with `pnpm db:migrate && pnpm db:seed`, records the video of a browser context
  (`recordVideo`).
- It delays every answer of the API by about 1.5 s (`page.route`), so that each wait is long
  enough to see, and walks the same scenes twice: on `develop` for "before", on the branch for
  "after".
- The scenes: a deep link into a list page of the panel (the frame, the header, the table), an
  entity's page of the panel (the form), the portal's home page and an edition's page on a phone
  width, the admin's conventions; one of them in the dark theme.
- `ffmpeg` cuts the videos into short MP4 clips, which GitHub plays in a PR description, and a GIF
  where a clip has to play without a press.
- GitHub has no API for a PR description's attachments: the clips are handed over as files, and
  the person opening the PR drops them into its description in the browser. No clip enters the
  repository.

### Documents

The rule "a wait shows the skeleton of what comes" is a convention of every screen, like the
notification of a write: a bullet in `docs/ARCHITECTURE.md`, Frontends, and a decision record
beside it, in a last `docs(repo)` commit, through the `docs-sync` skill. *(Our call: the team may
hold it a matter of look, which needs no record.)*

### Checks before the PR

- Unit tests for the loading region (one status, the message, hidden blocks, the delay class,
  no delay for a wait that follows another)
  and for each shape (rows, columns, fields as asked).
- The existing tests of the three applications stay green, with no change to what they find
  but where they asserted the old text's element itself.
- Typecheck, lint, `pnpm format`; the `i18n-reviewer` agent, since the shapes may carry text.
- `pnpm test:e2e`: its specs find the status strictly, and a heading now stands before the data,
  so a spec that took a heading as the sign of a loaded page waits for the data instead.
- A look at each kind of wait in the running applications, light and dark theme, on a phone
  width for the portal, with the network slowed, a deep link into the panel among them.

## Left to the builder

- The names and the file of the pieces, and how a shape knows it is nested.
- The exact block sizes, row counts and column counts per page, read from each page's content.
- Which shape a page with mixed content gets: its main part decides.
- The exact delay, around 200 ms, and whether the reduced-motion case keeps it.
