# Programme rehearsals in Playwright

These tests exercise the local HTML in [brief 0004](../../docs/briefs/0004-programme-across-convention-scales.md).
They record the behaviour of the examples, including working defaults. An accepted spec takes
precedence when implementing a feature. Use the [decision guide](../../docs/briefs/0004-programme-across-convention-scales.md#decision-guide),
[use cases and product checks](../../docs/briefs/0004-programme-across-convention-scales/use-cases.md)
and [personas](../../docs/briefs/0004-programme-across-convention-scales/personas.md) to check the scope.

## Run locally

From the repository root with the workspace dependencies and Playwright Chromium installed,
run any of the following commands. The [separate configuration](../playwright.programme.config.ts)
opens the English prototype offline. It needs no database, application server or seed.

```sh
pnpm --filter @opos/e2e test:programme --list
pnpm --filter @opos/e2e test:programme --project=mobile --grep 'Dni Fantastyki / guided.*UC-08'
pnpm --filter @opos/e2e test:programme --grep @journey
pnpm --filter @opos/e2e test:programme --grep '@ux|@roles|@access'
pnpm --filter @opos/e2e test:programme --grep @extended
pnpm --filter @opos/e2e test:programme --grep 'UX-(2[3-9]|3[0-7]) '
pnpm --filter @opos/e2e test:programme --grep @sync
pnpm --filter @opos/e2e test:programme --grep @criteria
pnpm --filter @opos/e2e test:programme --grep 'B9-03 '
pnpm --filter @opos/e2e test:programme --grep '(?=.*@sync)(?=.*@large)'
pnpm --filter @opos/e2e test:programme
```

Append `--headed` to watch a case, `--debug` to step through it or `--workers=2` to reduce
parallelism. Use `pnpm --filter @opos/e2e exec playwright show-report playwright-report/programme`
to inspect the last run. Failures retain a screenshot and a trace in `e2e/test-results/programme`.
The ordinary `test:e2e` command still runs the application suite in [specs](../specs).

## Find a case

- [Publication](publication.ts) covers UC-01–04, UC-16, UC-18, UC-24 and UC-26.
- [Participation](participation.ts) covers UC-05–06, UC-10, UC-13–15, UC-19, UC-25 and UC-27.
- [Admission](admission.ts) covers UC-07–09, UC-12, UC-17, UC-20 and UC-28.
- [Allocation](allocation.ts) covers UC-11 and UC-21–23.

Each journey declares the starting stage and a sequence of tasks. Each task gives the acting
persona, the destination, the instruction shown by the guide and the actions and assertions.
The [runner](journeys.spec.ts) reports each task as a Playwright step. A test gets a fresh page
and context. The [pilot driver](pilot.ts) owns the local file URL, persona picker, navigation,
partner exception, stage checks, viewport checks and other prototype controls.

- `@journey` runs 28 journeys on seven conventions, in two modes and two projects (784 tests).
  `@guided` follows the first applicable stage. `@full` performs the handovers independently on
  the full platform. UC-21–23 explicitly select the rule when running without the guide.
- `@criteria` runs [262 acceptance rows](../../docs/briefs/0004-programme-across-convention-scales/acceptance-coverage.md)
  once per convention and viewport (3,668 tests). The [runner](criteria.ts) puts the case ID
  first in every title. Filter by that ID to run one case across both projects and all
  seven conventions. P4-04 opens a shared item in a fresh tab and checks the convention
  and the absence of private search context. The coverage table names the checks left
  for the application.
  For the 84 [extended examples](../../docs/briefs/0004-programme-across-convention-scales/acceptance-coverage.md#extended-examples)
  use the workspace and role in the test. The portal examples run in a Los Angeles
  browser time zone to check that the displayed times still use the edition zone.
- `@sync` runs [30 specification examples](sync.spec.ts) once per convention and
  viewport (420 tests). Each example selects its own stage. The @sync and @large filter
  above selects all 60 Pyrkon runs. See the [audit matrix](../../docs/briefs/0004-programme-across-convention-scales/consistency-audit.md)
  for the rules, stages and remaining product checks.
- `@ux` includes [U-01–07](outcomes.spec.ts) on each convention and device (98 tests). These cover
  report receipts, ticket lookup, timetable occupancy, email correction, rating drafts,
  read-only rows and access guidance.
- `@ux` also includes [UX-01–37](extended-ux.spec.ts). Select these 518 tests with `@extended`.
  UX-01–21 check outcomes across handovers, cancellations, bookings, publication, reporting
  and navigation. Each names its acceptance IDs. UX-22 opens and returns from W-17 as all
  21 actors, then checks the 12 relevant workspaces with the same actors through DOM events.
  Across both viewports and all conventions that gives 294 round trips and 3,528 workspace
  observations. An allowed read-only view need not expose editing controls.
  UX-23–37 add 210 runs for cross-screen outcomes, including the calendar and room list,
  permission changes, private drafts, direct links, replay and translated messages.
  See the [UX checks](../../docs/briefs/0004-programme-across-convention-scales/acceptance-coverage.md#ux-checks-across-roles).
- `@roles` runs [four other contexts](roles.spec.ts) per convention and device (56 tests).
  The 17 contexts with assigned journey actions are supplemented by TP-12 in another edition
  and another tenant, TP-18 and TP-20.
- `@access` checks [screen access](access.spec.ts) for 21 contexts across all 98 steps,
  seven conventions, both modes and both devices. These 28 tests batch 57,624 observations
  using DOM events and hash navigation. They check screen visibility and refusals. They do
  not attempt writes as every persona or establish API security.

The suite runs 5,572 tests, 2,786 per project. The projects use 1366 × 900 desktop
Chromium and 360 × 820 Chromium with touch emulation.
Convention tags are `@df` (Dni Fantastyki), `@small` (Nordcon), `@medium` (Fantasmagoria),
`@large` (Pyrkon), `@active` (Bazyliszek), `@phased` (Copernicon) and `@delayed` (3k6).

## Move an accepted slice to the application

Find the proposed spec, its prerequisites and the corresponding Playwright cases in the
[implementation plan](../../docs/briefs/0004-programme-across-convention-scales/implementation-plan.md).

1. Keep the UC identifier, actor, preconditions and observable result. Start with one
   independently implementable outcome from the accepted spec. Read the corresponding
   **Product checks** for separate integration and unit assertions.
2. Write the failing test in [specs](../specs) using the [application fixtures](../fixtures/index.ts).
   Create the tenant, edition and accounts in the fixtures. Use a separate authenticated
   browser context per person and real roles. Select the actual module configuration in
   place of a rehearsal stage. See the [discount code test](../specs/discount-codes.spec.ts)
   for an example of application fixtures.
3. Replace prototype IDs with accessible locators and guide handovers with application
   navigation. Verify the effect in the receiving person's session and after reload.
   For a forbidden operation, assert denial at the API boundary as well. Use independent
   fixtures for another tenant and another edition.
4. Keep simulated time, partner approvals, offline switches and capacity examples out of
   application setup unless the spec calls for that behaviour. For UC-20, for example,
   the browser rehearsal checks the final count after sequential actions. A database-backed
   test must race two requests, retry the winner and verify a single confirmed place.
   Email delivery, external publication and retention also need their own service checks.
5. Keep the prototype suite available while the application coverage grows. A passing
   rehearsal alone does not establish that a feature has shipped.
