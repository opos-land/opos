# AGENTS.md

Instructions for agents working in this repository.

## Response format

**Start every response with `--- OPOS LAND ---`.** No exceptions, regardless of topic or response length.
The prefix carries no meaning — it signals that the instructions in this file are still being
applied.

Write responses in the language the user writes in.

## Repository

OPOS — a multitenant platform for running fantasy conventions, free for conventions. `apps/api`, the
core of `apps/panel`, the account screens of `apps/portal`, `apps/admin`, and the shared packages
they need exist; deployment and the modules waiting for their domain owner are still to be built.
Everything in this repository is written in English.

| File                                         | Holds                                                                                                                                                                                                                               |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [docs/PRODUCT.md](docs/PRODUCT.md)           | what we build and for whom: glossary, tenant and edition, roles and permissions, URLs, modules, design, languages, personal data, MVP scope                                                                                         |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | the rules of the code that no single file shows: boundaries, tenant isolation, invariants, permissions, sessions, conventions, environments, the rules the modules waiting for their owner keep, the checklist for adding a feature |
| [docs/adr](docs/adr/README.md)               | decision records: one decision each, with its context, the alternatives turned down and its consequences                                                                                                                            |
| [docs/specs](docs/specs/README.md)           | feature specs: a feature's business rules, shape and tests, accepted before its code, frozen once it is built                                                                                                                       |
| [docs/briefs](docs/briefs/README.md)         | working material that binds nothing: briefs, reviews, research before a spec; everything above holds over it ([0028](docs/adr/0028-keep-non-binding-briefs-in-docs-briefs.md))                                                      |
| [CONTRIBUTORS.md](CONTRIBUTORS.md)           | who holds each role the documents name, such as each module's domain owner; the one file naming people ([0027](docs/adr/0027-name-the-holders-of-roles-in-contributors-md.md))                                                      |

## Documents hold rules, the code holds the rest

The code and its tests are the documentation of how things work: read them. The two documents keep
only what the code cannot say — the intent, the business rules and the rules whose breach is not
visible in one file. A detail the code holds (a column, a value, a screen's behaviour, a list of
files) never enters them.

- A change that alters a rule one of the documents states updates that document in the same change;
  a change of product behaviour also reads the other document for a sentence it makes untrue. The
  `docs-sync` skill is the procedure.
- Where a document and the code disagree, say so and ask which is right; never settle it silently.
- A code comment explains its code on its own; it cites a document only by file and heading
  (`docs/ARCHITECTURE.md, Tenant isolation`).

**Decisions get records, features get specs.** What is decided but not built, and why anything is
the way it is, lives beside the documents
([0001](docs/adr/0001-record-decisions-and-specify-features.md)):

- A decision that is hard to reverse or that the code does not explain — a part of the stack, a
  boundary, a security mechanism, a hosting choice, a way of working, an alternative turned down —
  gets a record in `docs/adr/` in the change that makes it. An accepted record is not rewritten: a
  new one supersedes it. The document that states the rule links the record.
- A new module, table, group of routes or flow across screens starts with a spec in `docs/specs/`,
  accepted by its domain owner and the team before its code. The PR that completes the feature
  carries its lasting rules into the documents and its decisions into records, and marks the spec
  `Implemented`; from then on it is frozen.
- A record and an implemented spec hold what was decided at their date: where they disagree with
  the documents or the code, those hold, and the disagreement needs no report. A record marked
  `reconstructed, to confirm` holds reasons inferred later; correct them when the user knows the
  real ones.

**Meeting decisions take precedence** over the documents, this file and the configuration. When the
user brings a meeting note, carry each decision into what it affects, as the target state; where the
note is ambiguous or contradicts itself, ask before writing. The note itself never enters the
repository, and personal names only in [CONTRIBUTORS.md](CONTRIBUTORS.md): roles instead. The one
exception is the business that runs OPOS, which the privacy policy and the terms name from
[operator.ts](apps/portal/src/features/landing/operator.ts)
([0199](docs/adr/0199-name-the-business-that-runs-opos-in-its-privacy-policy.md)).

**Business rules come from the domain owner.** Each module's rules are set by its domain owner
([PRODUCT.md 7](docs/PRODUCT.md#7-modules)). A module still waiting for its owner — today reviews
and attendee registrations — is not built, and its tables, routes, screens and flows are not
invented: the documents hold only the rules any shape of it keeps
([architecture](docs/ARCHITECTURE.md#modules-waiting-for-their-domain-owner)). Asked to build one,
say so and ask for the owner's rules first; they land in the module's spec before the code. The
tickets module has its owner's rules and is built from its specs, one at a time: what no spec
covers is asked of its owner, not invented.

## Document style

- **English everywhere** — documents, code, comments (`//`, `/* */`, `#`, `--`, JSDoc, TODO,
  including `lefthook.yml`, compose files, SQL migrations and `.env.example`), identifiers, route
  paths, source messages, branches and commits. The only Polish in the repository is the `pl`
  translation catalog, the demo data of the seed, its identifiers aside
  ([0080](docs/adr/0080-write-the-seeds-demo-data-in-polish.md)), the legal documents of the
  portal and the tests that quote them
  ([0201](docs/adr/0201-bind-the-legal-documents-in-polish-under-a-summary-in-plain-language.md)),
  and the renderings a brief quotes. No emoji.
- The documents and the specs state the target state only: no change history, no alternatives, no
  "why" chapters; those belong in a decision record. A short operational instruction is fine.
- Tables where the content has structure, spaced into aligned columns: every cell padded to its
  column's width, the dashes of the delimiter row filling it, the text of a cell unchanged.
  `pnpm format` spaces them, and [scripts/markdown-tables.mjs](scripts/markdown-tables.mjs) refuses
  an unspaced one in lefthook `pre-commit` and in CI
  ([0032](docs/adr/0032-space-markdown-tables-into-aligned-columns.md)).
- Anchors updated together with headings.
- Terminology strictly from the glossary: tenant, edition, programme item, speaker, like, review,
  ticket type, order, ticket, scanner, attendee, admin, org, head, user, core, module, booth,
  partner, partner section, question, travel option, spot, test mode, test account, test order.

## Commits

Conventional Commits, in English, atomic, enforced by commitlint in the `commit-msg` hook:
`<type>(<scope>): <subject>`, the subject imperative and lowercase with no trailing period, the
header up to 72 characters; an optional body says why.

| Type       | When                                       |
| ---------- | ------------------------------------------ |
| `feat`     | new feature or new endpoint                |
| `fix`      | bug fix                                    |
| `refactor` | structural change without behaviour change |
| `perf`     | optimisation                               |
| `test`     | integration tests, e2e, fixtures           |
| `docs`     | project documents, README                  |
| `chore`    | dependencies, configuration, tooling       |
| `build`    | Dockerfile, compose, bundlers              |
| `ci`       | GitHub Actions workflows                   |
| `revert`   | reverting a commit                         |

Scopes: `api`, `panel`, `portal`, `admin`, `cms`, `db`, `contract`, `i18n`, `e2e`, `infra` (the
deployment, compose, `infra/`, `supabase/`), `repo`. A new scope goes into `commitlint.config.mjs`
and this list.

- A Drizzle migration goes in the same commit as the schema change that produced it.
- `.po` catalogs with the `pl` translations go in the same commit as the code introducing the
  messages; compiled catalogs never enter the repository.
- A change in `packages/contract` that breaks consumers: `!` after the scope and a
  `BREAKING CHANGE:` footer.
- Every commit leaves the repository green; a refactor does not travel with a feature.

Branches follow the same scheme (`feat/tenant-rls`). They start from `develop` and their PRs target
`develop`; `main` changes only through a PR from `develop` ([CI](docs/ARCHITECTURE.md#ci)), which
the `release` skill ([.claude/skills/release/SKILL.md](.claude/skills/release/SKILL.md)) opens and
writes. Never push to `main` directly.

Only the team opens pull requests, while issues are open to everyone
([0205](docs/adr/0205-take-issues-from-everyone-and-code-from-the-team-alone.md)).

A PR into `develop` merges by squash
([0125](docs/adr/0125-merge-a-release-into-main-with-a-merge-commit-and-a-branch-into-develop-by-squash.md)):
its title becomes the one commit's header on `develop` and its body that commit's body, while the
branch's own commits are lost. So the title is a commit header that names everything the PR does,
under the same rules, and the body says why for each part; a commit pushed later that adds a part
updates both.

## Issues

Open work goes into a GitHub issue, never into a frozen spec or a brief. Its place depends on what
it tells ([0153](docs/adr/0153-keep-issues-about-unfixed-weaknesses-in-a-private-repository.md)):

- [opos-land/opos-internal](https://github.com/opos-land/opos-internal/issues), private: a
  weakness not yet fixed, a way to attack the platform, a security finding, or the details of a
  credential, an account or an operator's access.
- [opos-land/opos](https://github.com/opos-land/opos/issues), public: everything else, and the
  place for triage.

A public issue, commit, PR or document may link an internal issue but never restates it. An issue
filed in the wrong place is transferred, not copied; once its weakness is fixed and released, the
fix's PR may say what it closed.

A weakness in the code an open PR adds or changes is not an issue: it is a review comment on the
lines it is about, and the PR merges only once its branch fixes it or the team accepts the risk,
which then becomes an internal issue. An internal issue is for a weakness in code merged into
`develop` or `main`, or in an environment's infrastructure, even when a PR's review finds it
([0197](docs/adr/0197-report-a-weakness-of-unmerged-code-on-its-pull-request.md)).

Someone outside the organisation reports a vulnerability privately, through the channels
[SECURITY.md](SECURITY.md) names: its reporter is answered there, and its work goes into an
internal issue like any other weakness's
([0166](docs/adr/0166-take-vulnerability-reports-through-githubs-private-reporting-and-a-mail-address.md)).

Work on an issue names it. The PR's text says `Closes #N` when the work finishes the issue and
`Refs #N` when it is a part of it, and the squash carries the line into the commit on `develop`; a
commit pushed alone carries it in its body. An internal issue is named
`Closes opos-land/opos-internal#N`, a link that restates nothing. The release PR names, beside
each PR, the issues it closes ([release](.claude/skills/release/SKILL.md)).

A security risk the team accepts is an internal issue labelled `security` and `wontfix`, closed as
not planned, with its reason and what would reopen it; one left for later stays open with `later`
([0155](docs/adr/0155-keep-accepted-security-risks-as-closed-issues-in-opos-internal.md)).
Before reporting a security finding or checking one again, search the internal issues, open and
closed as `wontfix`: a finding one of them holds is not reported again, and an accepted one only
once what would reopen it has happened.

## Working with code

`mise install` installs Node, enables corepack for pnpm and runs `pnpm install`, which installs
dependencies and wires up the hooks. `mise tasks` lists the root commands with what each does; every
one also runs as `pnpm <name>`, the form the documents, CI and the hooks use
([0024](docs/adr/0024-list-the-root-commands-as-mise-tasks-that-run-the-pnpm-scripts.md)). An
agent runs a command that has a mise task as `mise run <name>` wherever mise is installed, and
names it so to the user, in a commit message, a pull request and an issue; `pnpm <name>` only
where mise is missing. Dependencies younger than 7 days are rejected by `minimumReleaseAge` — that
is policy, not a failure ([versions](docs/ARCHITECTURE.md#tooling-and-versions)). A dependency
under a licence outside
`ALLOWED` in [scripts/deps-licenses.mjs](scripts/deps-licenses.mjs) fails `pnpm deps:licenses`:
choose another package or ask the user, never widen the list without a decision record
([0088](docs/adr/0088-allow-dependencies-only-under-listed-licences.md)). The API tests need
the database, the bucket and imgproxy: `pnpm stack:init` once in a new checkout, then
`pnpm stack:up`. `pnpm test:e2e` also
needs `pnpm db:migrate && pnpm db:seed` and Chromium (`pnpm --filter @opos/e2e exec playwright
install chromium`), and does not run beside the API tests. Before every PR: typecheck, lint and
tests green.

Every user-facing string sits in a Lingui macro and is translated into `pl` in the same commit,
reusing the glossary renderings ([localization](docs/ARCHITECTURE.md#localization)).

**CI gates** ([CI](docs/ARCHITECTURE.md#ci)): a PR into `main` needs the jobs `static`, `check`,
`frontend`, `e2e` and `secrets` green, and every job but `secrets` waits for `static`, the
checks that need no stack; `secrets` scans the whole history of what it checks, so a secret in any commit a
branch carries fails it, while another branch's commits never fail it. An action is pinned by a full commit hash, and `${{ github.* }}` never appears in a `run` step: it goes through
`env`.

**The seed follows the schema.** A change that adds a table, a column without a default, a
permission or a role, or a data state the tests rely on updates
[packages/db/src/seed.ts](packages/db/src/seed.ts) in the same PR. Run `pnpm db:seed` twice before
the PR; `packages/db/test/seed.test.ts` fails when the second run changes a row count.

**Tests sit by what they need.** A unit test goes next to the file it tests as `<name>.test.ts`
(`.test.js` in `packages/eslint-config`); an integration test, which needs Postgres, Supabase Auth or
HTTP, goes into the `test/` directory of its package or application; an e2e test into `e2e`. New
code with logic of its own gets a unit test in the same commit. How a test is written here, with
the helpers of each application's `test/`, is in the `unit-test` skill
([.claude/skills/unit-test/SKILL.md](.claude/skills/unit-test/SKILL.md)), and a scenario in the
`e2e-scenario` skill ([.claude/skills/e2e-scenario/SKILL.md](.claude/skills/e2e-scenario/SKILL.md)).

### Tests first

Every change of code starts with its test: write or change the test, watch it fail for the reason
the change addresses, then change the code. A rule that already holds gets a test that passes at
once — break the code on purpose once to see the test catch it.

| Area                                               | Code                                                                                                                                                                                                              | Its tests                                                                |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `rls`                                              | `packages/db/drizzle/*.sql`, `packages/db/src/schema/`, `packages/db/src/{rls,verify,tenants,client,roles,migration-url}.ts`, `packages/db/src/scripts/roles.ts`                                                  | `packages/db/test/*.test.ts`                                             |
| `rbac`                                             | `apps/api/src/common/{permissions,als,guards,database,decorators}/`, `apps/api/src/modules/` but `mail/` and `health/`, `apps/api/src/app.module.ts`, `packages/contract/src/*.ts` but `errors.ts` and `index.ts` | `apps/api/test/*.test.ts`, `apps/api/src/**/*.test.ts`                   |
| `api`, `panel`, `portal`, `admin`                  | the rest of `apps/<name>/`                                                                                                                                                                                        | a `*.test.*` anywhere in the same application                            |
| `db`, `contract`, `i18n`, `eslint-config`, `theme` | the rest of `packages/<name>/`                                                                                                                                                                                    | a `*.test.*` anywhere in the same package                                |
| `scripts`, `claude`, `infra`                       | `scripts/`, `.claude/`, the JavaScript of `infra/`                                                                                                                                                                | a `*.test.*` in the same directory tree, run by `pnpm test:scripts`      |
| `unlisted`                                         | code anywhere else                                                                                                                                                                                                | none: a new directory of code gets its area here and in the script first |

Code is a script or SQL file. Tests and what serves them (`test/` helpers, `fixtures/`, the `e2e`
package), type declarations, tool configuration files, `locales/` catalogs and built output are not.
A file belongs to the first area that matches it. A deleted test, or a test file with no `describe`,
`it` or `test` call, is no test; deleted or moved-out code is a change of its area.

[scripts/tests-first.mjs](scripts/tests-first.mjs) holds this table and enforces it in the Claude
Code hooks ([.claude/settings.json](.claude/settings.json): an `Edit` or `Write` of an area's code is
refused while no test of that area changed; after a `Bash` command it reports such a change), in
lefthook `commit-msg` and in CI on every PR not into `main`, commit by commit. The hooks fail closed
and stand aside during a merge, rebase, cherry-pick or revert; a broken script is restored with
`! git restore scripts/tests-first.mjs`.

A change that needs no test — a rename, a comment, a moved import — says why in a
`No-Test-Reason: <reason>` trailer of its commit message. An agent the hook refuses asks the user
instead of working around it. A moved area path or a new directory of code changes the table here
and in the script together.

**Gates.** [.claude/hooks/migration-reminder.mjs](.claude/hooks/migration-reminder.mjs) hands the
rules of a migration as context after it is edited.
[.claude/hooks/lint-changed.mjs](.claude/hooks/lint-changed.mjs) lints the sources of the panel,
the portal and the admin application the working tree changed before the agent stops, and hands
what ESLint refuses back to it. The permissions in
[.claude/settings.json](.claude/settings.json) deny reading the real `.env` files and the Supabase
signing keys (the `.env.example` templates stay readable), running `deploy:secret:get`,
`tool:argo` and `tool:errors`, which print a secret, and the Supabase MCP server, which would reach the shared Dev
and production; they ask the user before an edit of the
settings, `.claude/agents`, `.claude/hooks`, `scripts/tests-first.mjs`, `scripts/check-migrations.mjs`,
`scripts/bff-boundary.mjs`, `lefthook.yml`, `.github/workflows` or `.github/rulesets`.
[.claude/agent-docs.test.mjs](.claude/agent-docs.test.mjs) checks that the paths this file and the
agent files cite exist and that the area names here equal those of the script.

**Reviewers.** Before a PR, run the `tenant-isolation-reviewer` agent when the change touches
`packages/db` or `apps/api`, the `i18n-reviewer` agent when it touches user-facing text, a `.po`
catalog or `packages/i18n`, the `ui-consistency-reviewer` agent when it touches `apps/panel`,
`apps/portal` or `apps/admin`, and the `test-reviewer` agent when it changes code or tests. They
only report; fix what they find first.

**The panel, the portal and the admin application never talk to Supabase.** The API is their only
backend: no `@supabase/*` package, no Supabase URL or key, no `VITE_*` variable naming Supabase.
The `react` ESLint preset and [scripts/bff-boundary.mjs](scripts/bff-boundary.mjs) refuse a breach
in a hook, in lefthook `pre-commit` and in CI
([boundary](docs/ARCHITECTURE.md#applications-and-packages)). A breach is fixed in the application,
never allowed by an exception.

**The portal and the panel share one session, and the portal's origin reaches only its own
routes**: the ones the contract marks `portal`, any other answering it `403`
([sessions](docs/ARCHITECTURE.md#sessions-and-sign-in),
[0161](docs/adr/0161-share-one-session-between-the-portal-and-the-panel-and-keep-the-portals-origin-to-its-own-routes.md)).
A route takes the mark, and its name in `reached` of
[portal-origin.test.ts](apps/api/src/common/http/portal-origin.test.ts), only when a screen of the
portal calls it; `src/app/api-routes.test.ts` of the portal refuses a call to a route without it.
Never mark a route of the panel to let a page of the portal reach it: a flaw in the portal would
then act as every org signed in. Asked for that, say what it opens and ask first.

**Every page names itself in the browser tab** through `usePageTitle` of `shared/lib/page-title.ts`,
called before the page's first `return`; `src/app/pages.test.ts` of each application fails on a page
that does not ([frontends](docs/ARCHITECTURE.md#frontends)).

**Every route of the portal has its head on the server.** The portal's document is answered with
the head of the page asked for, which a search engine and the preview of a shared link read
without running the portal. [apps/portal/src/server/routes.ts](apps/portal/src/server/routes.ts)
says what it holds for each route, with the messages the page itself uses: a route added to the
router is added there, and `src/server/routes.router.test.ts` fails until it is. A page that shows
a stranger nothing, such as one behind a sign-in, is added as `unlisted`, which asks search engines
to leave it out. That code runs in
Node beside the portal, with no session and no secret, from the API's public routes alone; nothing
the browser runs imports `src/server`, and it takes from the portal only modules that run without
a browser, which `src/server/boundary.test.ts` keeps so
([0091](docs/adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)).

**Every write tells its outcome in a notification**: a success, a warning for a refusal the member
can act on, an error for a failure. The query client of each application notifies every mutation; a
new one names its success in `meta.success` when "The changes are saved." says too little, and a
write outside a mutation calls `notifySuccess` or `notifyFailure` of `shared/lib/notify.ts`. Beside
a form stays only the validation of its fields
([0022](docs/adr/0022-tell-the-outcome-of-every-write-in-a-notification.md)).

**An action no screen can undo asks first in a modal** that names what goes, says what goes with it
and that it cannot be undone: `IrreversibleAction` of `shared/ui`, or its `alert-dialog` composed
the same way when the action needs more than one press. A change the same screen reverses asks
nothing ([0023](docs/adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md)).

**An entity is always added and changed on pages of its own**: a new one at `new` under the
address of its list, an existing one at its id there. That holds for a programme item, a ticket
type, an add-on, a discount code, a custom field, a document, a consent, a scanner and anything
else a list holds. The list shows the links to those pages, never a form and never a row that turns
into one; a page links back to the list, and after adding or deleting leads to the entity's own page
or to the list. What the list reverses by itself stays in the row: moving it, hiding it, ending a
discount code. A part saved with its entity (a price tier, a variant, a speaker) stays in that
entity's form. `src/app/pages.test.ts` of the panel refuses a `create…Options` mutation in a file
that is not a page routed at `new`, and an entity's form anywhere but on such a page and on the
entity's own; that of the admin application refuses the first
([0066](docs/adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md)).

**A list of entities is a table, and its row opens the entity's page from anywhere in it**: a row
an entity, a column each thing the list tells, never cards under each other. Where the entity has a
page of its own the row is `LinkRow` of `shared/ui` and the entity's name in it a `RowLink` to the
same page, never a plain link in one cell. The link stays for the keyboard and the screen reader,
and a button or another link inside the row keeps its own press. `src/app/tables.test.ts` of the
panel and of the admin application refuses a plain link in a table cell
([0067](docs/adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md)).

**A tracker runs only through the consent banner.** Anything the portal does not strictly need for
what the visitor asked is a tracker: analytics, an advertising pixel, a screen recorder, a
third-party embed, a script, stylesheet or font from another origin, and the cookies or browser
storage of such a tool. It becomes an entry of `TRACKERS` in
[apps/portal/src/features/consent/trackers.ts](apps/portal/src/features/consent/trackers.ts), its
script loaded in `load` through `loadScript`, its purpose in a Lingui macro with its `pl`
translation, its cookies named; the banner, the privacy settings and the withdrawal then cover it
with no change, and the banner shows only while the list holds an entry. Never a tag manager, which
loads tools out of the list's sight. The one exception is the tiles of the maps of the portal and
the panel, with their style, glyphs and sprites, from `tiles.openfreemap.org`
([0129](docs/adr/0129-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md)). The first tracker is a product decision: ask before adding it,
and change `docs/PRODUCT.md` 10 and the privacy page with it, in a decision record. **The panel and
the admin application hold no tracker**: the panel's map asks the same tiles alone. `src/app/third-party.test.ts` of each application refuses a
script or an iframe created outside the consent feature and anything loaded from another origin by
`index.html` or a stylesheet
([0026](docs/adr/0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)).

**One read crosses tenants into what a tenant sells, and it stays the only one.**
`listedTicketSales` of
[global-db.service.ts](apps/api/src/common/database/global-db.service.ts) reads ticket types,
price tiers and the places orders hold across tenants, past row security, so that the portal's
home page answers fast
([0112](docs/adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)). Never change what
it selects, joins or filters, never add a column to it or to its grants in `globalReads`, never
call it from another route, and never copy it or cite it as a precedent for another cross-tenant
read. Asked for any of these, or finding that a task leads there, stop first: tell the user
plainly that it widens the one exception to tenant isolation and what it would let out, advise
against it, and go on only after a clear yes to that very change, which then gets a decision
record superseding 0112. The tests that pin the read in `apps/api/test/edition-list.test.ts` and
`packages/db/test/catalog.test.ts` are changed only with it, never to make a change pass.

**Dev and production are shared.** A working checkout never points at them: no `supabase link`, no
remote database URL, project reference or access token in a `.env` or `mise.local.toml`. Their
infrastructure changes only through the `deploy:*` commands, which an operator runs under their own
identity, and a release only through CI. An agent never runs a deploy command that applies, destroys,
imports, sets a secret, or grants or takes away the admin role
([environments](docs/ARCHITECTURE.md#environments)). The infrastructure code and its runbook are in
[infra](infra/README.md); after a change there, `mise run infra:check`, and `mise run
infra:images` when it touches the images.

**No AI-generated public image.** Never generate a logo, a promotional graphic, an illustration
or other brand imagery for the product: they come from the designer or a licensed source, and
icons from a licensed icon set ([PRODUCT.md 8](docs/PRODUCT.md#8-design-and-public-image),
[0106](docs/adr/0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md)).
The design work is free of the rule: a mock-up a generative model made to explore or compare a
look is working material. Working material is never shipped: an image a generative model made
enters neither the product nor the repository. A test fixture a tool draws from code, such as a
small image with a place written into it, is no graphic and may be added.

**The team designs the interface itself.** Every screen is built to the team's design, with real
copy: none is left as a placeholder for the designer, who joins at the end
([0105](docs/adr/0105-build-the-frontends-from-shadcn-ui-with-a-look-the-team-designs-itself.md)). The look is held in the tokens of `packages/theme/src/theme.css`, one for the three
applications ([0172](docs/adr/0172-keep-the-look-of-the-three-frontends-in-one-theme-package.md)): a screen is styled
through them and brings no palette, font or radius of its own. The team is still settling that
design and changes it there and in the components, with no decision record. The `ui-ux-pro-max`
plugin, which brings palettes of its own and fonts from Google Fonts, is off in
[.claude/settings.json](.claude/settings.json).

**Screens are built from shadcn/ui** in each application's `src/shared/ui`
([frontends](docs/ARCHITECTURE.md#frontends)). A component comes from the CLI the application pins,
`pnpm --dir apps/panel exec shadcn add <name>` or the same for `apps/portal` and `apps/admin`, never
`npx shadcn@latest`, and stays as the CLI writes it but for formatting, lint fixes, its own texts
moved into Lingui macros and the classes the design needs where the tokens cannot say it; the look
changes through the tokens of `theme.css` first. The date fields alone are React Aria's,
`DateField` and `DateTimeField` of the panel's `shared/ui`: a date is never entered in the
browser's own field, which `src/app/date-fields.test.ts` refuses
([0147](docs/adr/0147-enter-a-date-in-react-arias-date-picker-beside-shadcn-ui.md)). The `shadcn`
skill ([.claude/skills/shadcn/SKILL.md](.claude/skills/shadcn/SKILL.md)) runs that CLI, and no MCP
server runs it ([0021](docs/adr/0021-run-the-shadcn-skill-through-the-pinned-cli.md));
[.claude/shadcn.test.mjs](.claude/shadcn.test.mjs) keeps them so. Before a screen writes markup of
its own, it takes what an application already holds: the `opos-ui` skill
([.claude/skills/opos-ui/SKILL.md](.claude/skills/opos-ui/SKILL.md)) lists what each
application's `shared/ui` exports, the files copied between the applications, which change
together, and the compositions that carry a rule of the screens.

**Adding a feature.** A new feature starts from its accepted spec, and a new table, route or screen
follows the [checklist](docs/ARCHITECTURE.md#adding-a-feature) step by step, with the discount
codes slice as its reference. Between parts of the product the order follows the dependencies between
packages, the scope is [the MVP](docs/PRODUCT.md#11-mvp-scope-vs-beyond-mvp), and the readiness
criteria are the [tests](docs/ARCHITECTURE.md#tests).
