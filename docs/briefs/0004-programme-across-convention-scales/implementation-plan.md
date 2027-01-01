# Programme implementation plan

Working material for the programme, reviews, attendee registrations, bookings and tickets domain
owners and the team, 2027-01-01. Start from the [delivery stages](../0004-programme-across-convention-scales.md#5-the-feature-matrix),
[decision guide](../0004-programme-across-convention-scales.md#decision-guide) and
[product checks](use-cases.md). The 29 agreed choices and the separate reporting decisions
stand. Treat the other 54 answers and the prototype's clocks, accounts and sample limits as
examples to validate in the relevant spec. Keep the full platform in scope.

**First deliverables.** Review [P1, Programme occurrences and draft editing](../../specs/0036-programme-occurrences-and-draft-editing.md),
[P2, Programme import and reconciliation](../../specs/0037-programme-import-and-reconciliation.md),
[P3, Full and urgent programme releases](../../specs/0038-programme-releases.md),
[P4, Public programme and item detail](../../specs/0039-public-programme-and-item-detail.md),
[P5, Likes and personal schedule](../../specs/0040-likes-and-personal-schedule.md)
and [P6, Published programme changes and handover](../../specs/0041-published-programme-changes-and-handover.md)
with the programme owner and the team. Trace one occurrence through migration, an edit,
a stale save, two imports and an urgent move. Follow the original public link, compare
the two slots and return to the filtered results. Verify that existing likes survive,
overlapping choices remain visible and withdrawing one leaves the other intact.
The private dress rehearsal combines P1–P6. Follow the published move from an existing
personal schedule, verify the requested notice and hand over the sign at the old room.
Check the app and print copies independently.

## Visual plan

A saved move for W-17 changes the draft to room C at 14:30. Until an editor releases
that move, the attendee's existing link and schedule still show room A at 14:00.
The pilot rehearses this separation. The product keeps its current access rules.

```mermaid
flowchart TD
    A["Owner and team accept P1"] --> P1["P1 · Migrate items and edit drafts"]
    P1 --> P2["P2 · Reconcile imports"]
    P1 --> P3["P3 · Publish selected changes"]
    P3 --> P4["P4 · Protected portal preview"]
    P4 --> P5["P5 · Closed schedule tests"]
    P5 --> P6["P6 · Rehearse change notices and room handover"]
    P2 --> Gate{"P1–P6 accepted and pilot checks passed?"}
    P6 --> Gate
    Gate -->|Yes| Pilot["Public pilot for selected conventions"]
    Gate -->|No| Hold["Keep public access closed and repeat affected checks"]
```

The [interactive plan source](../../../plans/programme-rollout/plan.mdx) compares the
product baseline with the pilot, maps test evidence and lists the P1 migration checks.
From the repository root, preview it locally with
`npx @agent-native/core@latest plan local serve --dir plans/programme-rollout --kind plan --open --url-file "$(git rev-parse --git-path programme-plan-url)"`.
Keep the generated URL private. Continue with the [pilot gates](#pilot-gates) for each stage.

## Before feature work

Use [develop at 9bbffec4](develop-status.md#december-baseline) as the comparison point.
The programme drafts occupy specs 0036–0072 and proposed records 0207–0226.
[ADR 0133](../../adr/0133-hide-the-programme-in-the-portal-and-the-panel-until-it-is-rebuilt.md)
keeps the portal, panel and programme grants hidden. The API, tables and permission remain.
Inventory their callers and data, define migration, rollback and cutover checks, and keep the
hidden state covered until the approved replacement can open. Do not restore the old screens
or grant programme access as a preparation step.

| Before           | Responsible roles                                         | Required input to the spec                                                                                                                                                                                                                                   |
| ---------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1               | Team and programme owner                                  | Review the supplied rules against [product boundaries](../0004-programme-across-convention-scales.md#7-what-changes-against-docsproductmd). Verify migration and the conditions for replacing the hidden implementation.                                     |
| S1–S4            | Programme, profile and tickets owners with the team       | Align the account-based speaker contract with manual entries. Agree the room scope beyond the current product MVP. Keep the ticket decision separate from programme assessment.                                                                              |
| S5, B9, F9       | Reviews and programme owners                              | Check [0221](../../adr/0221-limit-earlier-programme-ratings-to-authorised-speakers.md). End revoked access immediately. A score edit preserves the audience. Only the author can extend it while the window is open.                                         |
| S6, B8, F10, F11 | Team and responsible module owners                        | Check the separate contact permission under [0223](../../adr/0223-separate-report-handling-from-sender-contact-access.md) and apply [0224](../../adr/0224-retain-organisational-report-data-by-purpose.md). Keep reports available independently of reviews. |
| B1–B7 and B10    | Registrations, tickets and bookings owners with programme | Apply F01 under [0222](../../adr/0222-register-the-attendee-per-edition-independently-of-the-buyer.md). Verify one registration per attendee and edition, separate booking authority and independent evidence of admission.                                  |
| D1–D3            | Bookings and programme owners                             | Rehearse deadlines, minimum attendance, approval and replay against frozen inputs.                                                                                                                                                                           |

Before each stage, rehearse with organisers as described under [pilot gates](#pilot-gates).
A module waiting for an owner waits for that owner's rules. Follow the [spec lifecycle](../../specs/README.md)
and [feature checklist](../../ARCHITECTURE.md#adding-a-feature) for each row. Link the brief, resolve
the applicable product boundaries and record any required ADR. Obtain team and owner acceptance
before code. On delivery, update the lasting rules, mark the spec Implemented and leave prior
implemented specs frozen.

## Reading the plan

Each of the 37 delivery IDs links to a draft in [docs/specs](../../specs/README.md).
The feature IDs in these tables are distinct from the decision codes in the brief.
For example, B1 implements F01 and F1 covers programme permissions.
**Needs** gives direct feature dependencies. Rows with
satisfied dependencies can progress together. A stage opens only after the preceding stages pass.
Within a row the **Playwright sources** are inputs to the **new product check**. Some checks need
new steps or service tests even if an existing example has the same UC number.

### Acceptance by stage

The domain owners supplied the brief as the basis for these drafts. The team
and the owners still need to accept each feature. Follow [0226](../../adr/0226-verify-guardians-for-one-attendee-and-edition.md)
for F6. Confirm the local verification procedure and review the handling of
minors' data before launch. See the [consistency audit](consistency-audit.md)
for distinctions between the specs and the executable prototype.

### Product acceptance coverage

The specs describe 406 numbered Playwright cases for implementation. Each
case can require several sessions, configurations or devices. The prototype
suite below supplies examples for these checks.

| Stage                           | Specs  | Product cases | Coverage added                                               |
| ------------------------------- | ------ | ------------- | ------------------------------------------------------------ |
| [MVP 1](#mvp-1)                 | P1–P6  | 120           | Drafts, import, releases, public views, likes and handover   |
| [MVP 2](#mvp-2)                 | S1–S6  | 144           | Speakers, calls, scheduling, private ratings and reports     |
| [MVP 3](#mvp-3)                 | B1–B10 | 59            | Attendee identity, booking, admission and verified actions   |
| [MVP 4](#mvp-4)                 | D1–D3  | 16            | Preferences, allocation, approval and replay                 |
| [Full platform](#full-platform) | F1–F12 | 67            | Scope, collaboration, access, remedies, policy and retention |

### Prototype coverage

| Release                         | New guided cases by first stage                                                    | New cases | Cumulative cases | Cumulative guided runs |
| ------------------------------- | ---------------------------------------------------------------------------------- | --------- | ---------------- | ---------------------- |
| [MVP 1](#mvp-1)                 | UC-01, UC-03, UC-04, UC-18                                                         | 4         | 4                | 56                     |
| [MVP 2](#mvp-2)                 | UC-05, UC-06, UC-10, UC-15, UC-16                                                  | 5         | 9                | 126                    |
| [MVP 3](#mvp-3)                 | UC-02, UC-07, UC-08, UC-09, UC-12, UC-14, UC-17, UC-20, UC-21, UC-22, UC-23, UC-28 | 12        | 21               | 294                    |
| [MVP 4](#mvp-4)                 | UC-11                                                                              | 1         | 22               | 308                    |
| [Full platform](#full-platform) | UC-13, UC-19, UC-24, UC-25, UC-26, UC-27                                           | 6         | 28               | 392                    |

The counts describe the existing prototype. Each guided case runs on seven conventions and two
devices at its first stage. Another 392 runs cover all cases in full mode. The same UC can
inform several specs without adding runs. In the product rerun earlier cases with the new stage
enabled as well as with later modules off. For instance UC-03 starts with likes in P5, gains
an independent guarantee in B3 and must still work without bookings.

## MVP 1

Deliver a versioned public programme. Start with P1, run import and publication work in parallel,
then build the public views and verify the schedule and change handover together.

| ID  | Draft spec                                                                                       | Needs | Playwright sources                | New product check                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------ | ----- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | [Occurrences and draft editing](../../specs/0036-programme-occurrences-and-draft-editing.md)     | —     | UC-01, UC-04, U-06, U-07          | An edition editor saves a valid draft. A reader cannot edit. Reject a stale save, preserve W-17 and W-18 separately and expose no draft through the old URL.                                                  |
| P2  | [Spreadsheet import and reconciliation](../../specs/0037-programme-import-and-reconciliation.md) | P1    | UC-04                             | Preview and import twice. Match OPOS IDs before scoped source IDs. Confirm uncertain matches, report conflicting rows and keep omitted items. Verify the corrected export.                                    |
| P3  | [Full and urgent releases](../../specs/0038-programme-releases.md)                               | P1    | UC-01, UC-04, U-06                | Publish only the W-17 move. Keep P-02 private until full release. Warn on similar labels and block a partial room swap. Cancel one occurrence and retain its link and last change time.                       |
| P4  | [Public timetable and item detail](../../specs/0039-public-programme-and-item-detail.md)         | P3    | UC-01, UC-03, UC-18, U-03, TP-12b | Find an item by day, time, location, topic, language and entry method. Follow the original link, compare both slots and return to the same filtered list. Show the organiser contact even after cancellation. |
| P5  | [Likes and personal schedule](../../specs/0040-likes-and-personal-schedule.md)                   | P4    | UC-03, UC-01                      | Like and unlike across reloads. Preserve overlapping likes, distinguish reminders and verify that no booking, rating or average appears.                                                                      |
| P6  | [Published changes and handover](../../specs/0041-published-programme-changes-and-handover.md)   | P5    | UC-18, UC-01                      | See one published change in the plan and change list. Check the version on the download and old door sign. Track external copies separately. Only requested reminders reach the attendee.                     |

**Below the UI.** Test field visibility, intervals across midnight, local time, code reuse in another
edition, concurrent updates, atomic publication and retry safety. Rehearse migration and rollback
with existing links, likes and grants. Verify public metadata, contact redaction and notification
delivery separately. Retain the current 1,000-item and ten-speaker defaults. Use building and
room labels here. Room assignment and conflict enforcement arrive in S4.

## MVP 2

Run [S1, Programme people and cast](../../specs/0042-programme-people-and-cast.md)
and [S2, Programme calls and applications](../../specs/0043-programme-calls-and-applications.md)
independently. Verify manual credits, contact access, disclosure history and revision deadlines
before connecting them in [S3, Programme decisions and invitations](../../specs/0044-programme-decisions-and-invitations.md).
Schedule accepted or manually entered items in
[S4, Programme rooms and scheduling](../../specs/0045-programme-rooms-and-scheduling.md).
Support [S5, Private programme ratings](../../specs/0046-private-programme-ratings.md)
without requiring a call for proposals, and accept reports even when reviews are disabled.

| ID  | Draft spec                                                                           | Needs      | Playwright sources        | New product check                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------ | ---------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | [Programme people and cast](../../specs/0042-programme-people-and-cast.md)           | P1, P3     | UC-05, UC-06              | Publish a manual speaker without an account lookup. Verify assigned contact access and its history, deny unrelated access and keep contact exports unavailable.                                           |
| S2  | [Calls and applications](../../specs/0043-programme-calls-and-applications.md)       | P1         | UC-06, UC-15              | Open a call, submit, request a correction, resubmit and check the applicant sees the new state without private assessment notes.                                                                          |
| S3  | [Decisions and invitations](../../specs/0044-programme-decisions-and-invitations.md) | S1, S2     | UC-06, UC-15              | Separate assessment, offer, acceptance, team readiness and later slot confirmation. Refer contribution credit for a manual tickets decision without issuing a discount.                                   |
| S4  | [Rooms and scheduling](../../specs/0045-programme-rooms-and-scheduling.md)           | P3, P4, S1 | UC-16, UC-01, U-03        | Resolve imported labels to rooms. Two editors contend for a lock. Reject a stale change and confirmed room or speaker overlap. A published move resets affected slot confirmations.                       |
| S5  | [Private occurrence ratings](../../specs/0046-private-programme-ratings.md)          | S1, P4     | UC-10, U-05               | Save a private score with and without linked speakers. Change the cast, edit the score and separately extend access. Recheck cancellation, interruption, guests and exports.                              |
| S6  | [Item and room reports](../../specs/0047-item-and-room-reports.md)                   | S4         | UC-18, U-01, U-04, TP-12a | Submit anonymously or with optional reply contact. Correct an invalid address without losing text. Show a receipt, start another case and check inbox assignment and revoke contact access independently. |

**Below the UI.** Test recusal, independent cast decisions, lock expiry and contact access logs.
For S5 use the latest published end for each occurrence and close at the start of day eight
after the edition ends in local time. Test both sides of each boundary and a stale form. Refuse
new or edited ratings after cancellation, retain existing ones subject to deletion rules and
keep interrupted items private and outside completed-item statistics. Exercise the mail
boundary and sender redaction on S6. Apply deletion and retention rules to each data type
when introduced, including account deletion.

## MVP 3

Keep the registration, the right to act for the attendee and eligibility to book distinct.
After B1 and B2, prove the last-place transaction in B3 before adding limits and promotion.
Deliver the capacity guard with the first live bookings. Enable admission-based ratings only
where staff can record all eligible admissions.

| ID  | Draft spec                                                                                             | Needs      | Playwright sources         | New product check                                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------ | ---------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | [Attendee identity and entitlements](../../specs/0048-attendee-identity-and-entitlements.md)           | P1         | UC-07, UC-14, U-02         | Link two day tickets to one attendee in the edition. Verify a badge at the desk. A new search clears the prior ticket. Apply day, transfer, cancellation and test-order rules.                                                                             |
| B2  | [Booking authority and recovery](../../specs/0049-booking-authority-and-recovery.md)                   | B1         | UC-07, U-02                | Use a separate booking link or linked account. Verify a guardian at the desk, recover access without a phone and hand over control. A forwarded order link stays read-only.                                                                                |
| B3  | [Reservations and withdrawals](../../specs/0050-reservations-and-withdrawals.md)                       | B2, P5, S4 | UC-20, UC-07, UC-03, UC-14 | Two authorised people compete for the last place. Show one confirmation after reload. Retry safely, withdraw, and book at the desk without an account. A handover preserves the seat.                                                                      |
| B4  | [Active limits and token balances](../../specs/0051-active-limits-and-token-balances.md)               | B3         | UC-17, UC-21, UC-07, UC-14 | Reuse an active allowance when the item ends. Compare withdrawal before and after the token cutoff. Another ticket must not multiply the balance.                                                                                                          |
| B5  | [Pools and waiting lists](../../specs/0052-pools-and-waiting-lists.md)                                 | B4         | UC-08, UC-22, UC-14        | Open the later pool, queue two people, recheck eligibility and promote in order. Check the new position and notification in separate sessions.                                                                                                             |
| B6  | [Booking protection on programme changes](../../specs/0053-booking-protection-on-programme-changes.md) | P6, B5     | UC-02, UC-12, UC-18, UC-14 | Block a smaller room, allow a safe move and preserve guarantees. Switch to free entry, keep priority to the deadline and close the queue with notice.                                                                                                      |
| B7  | [Room handover and admission](../../specs/0054-room-handover-and-admission.md)                         | B5, S4     | UC-09, UC-28               | Reassign a volunteer and deny access to the old list. Acknowledge one numbered list, use the manual fallback, reconcile once and admit from the physical queue after cutoff.                                                                               |
| B8  | [Verified individual reports](../../specs/0055-verified-individual-reports.md)                         | S6, B7     | UC-14, UC-18, U-01         | Route a booking or entry problem after verification. A former holder can still report a general problem but cannot attach the private ticket reference.                                                                                                    |
| B9  | [Rating eligibility](../../specs/0056-rating-eligibility.md)                                           | S5, B7     | UC-10, UC-09, U-05         | Compare open, verified edition and recorded admission rules. An admitted walk-in qualifies for attendance. A booking holder who missed the item does not. Recheck at save.                                                                                 |
| B10 | [Approval-based sign-ups](../../specs/0057-approval-based-sign-ups.md)                                 | B3         | UC-23                      | Enable coordinator approval under [0225](../../adr/0225-treat-coordinator-approval-as-a-separate-entry-method.md). Apply, withdraw and decline. Check oldest first, approve a later applicant under published criteria and verify exactly one reservation. |

**Below the UI.** Race two real requests against the same last place, retry the winner and
inspect persisted capacity, ledger and messages. Test concurrent promotion, cancellation,
repeated ticket events, expired links and a reused code in another tenant. Keep one ticket at
most per order. Preserve the separation from [order management](../../specs/0006-order-management.md)
and [ticket scanning](../../specs/0007-scanner.md). Test external tickets, free entry,
manual accreditation, failure before acknowledgement and physical capacity with support people.
UC-21–23 are configurable examples for every convention. Their guide controls are test setup.

## MVP 4

Extend the attendee model and capacity rules with ranked allocation. UC-11 starts with prepared
lists in the prototype. It needs three distinct product journeys, including entering preferences.

| ID  | Draft spec                                                                               | Needs      | Playwright sources         | New product check                                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------- | ---------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | [Ranked preferences and closing](../../specs/0058-ranked-preferences-and-closing.md)     | B4, B5, S4 | UC-11, UC-17               | Enter, reorder and withdraw choices by keyboard. Confirm one eligible list per attendee, exclude speaker conflicts and freeze the eligible input at the deadline.        |
| D2  | [Allocation and tie resolution](../../specs/0059-allocation-and-tie-resolution.md)       | D1         | UC-11                      | Compare valid results by distinct recipients, first choices and occupied places in that order. Apply H08 only to ties. Reproduce the result from frozen input.           |
| D3  | [Approval and delivery of results](../../specs/0060-approval-and-delivery-of-results.md) | D2, B6, B7 | UC-11, UC-08, UC-20, UC-14 | Approve once. Each player sees only their result and reason. Check priority in the next draw, returns via the queue and the alternative after a game misses its minimum. |

**Below the UI.** Use the [43 synthetic lists](allocation-example.json) and smaller known
counterexamples. Assert caps and conflict freedom independently of the solver. Store the order
needed for replay. Check binary priority after an eligible loss, reset on a win and isolation
between editions. A simulation or replay cannot change live awards or history. Test concurrent
approval, a simple single-item draw, late arrivals and idempotent cancellation. Historical
totals in [UC-11](use-cases.md#uc-11--compare-allocation-outcomes) are comparison data.

## Full platform

Preserve the launch defaults on a fresh edition. These extensions have independent prerequisites.
The prototype's stage 5 represents the full configuration. It does not impose a fifth MVP release.

| ID  | Draft spec                                                                                             | Needs          | Playwright sources       | New product check                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------ | -------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | [Scoped programme permissions](../../specs/0061-scoped-programme-permissions.md)                       | S1, S4         | UC-13, UC-24, U-07       | Change block and action grants independently. Deny a direct link after revocation. Check contact access history and require a separate export grant.                         |
| F2  | [Selective publication and collaboration](../../specs/0062-selective-publication-and-collaboration.md) | F1, P3         | UC-01, UC-16             | Publish a dependent pair or block without leaking other drafts. Exercise time-range locks, conflict escalation and exception history.                                        |
| F3  | [Partner corrections and reconciliation](../../specs/0063-partner-corrections-and-reconciliation.md)   | P2, P3         | UC-26, UC-04             | Compare field changes, resolve conflicts in bulk, accept a suggestion into a draft and require an authorised release before the external copy changes.                       |
| F4  | [Accessible routes and shared locations](../../specs/0064-accessible-routes-and-shared-locations.md)   | S4, S6         | UC-25, TP-12b            | Follow a step-free route, return to the same result and report an obstacle without changing the route. Reuse the edition map boundary.                                       |
| F5  | [Linking an appearance](../../specs/0065-linking-an-appearance.md)                                     | S1, S3, S5     | UC-27, UC-05             | Accept one invitation independently of the slot. Check past feedback access, account removal and unrelated appearances.                                                      |
| F6  | [Delegation and online guardians](../../specs/0066-delegation-and-online-guardians.md)                 | B2, B3         | UC-07, TP-18             | Compare codes, remote approval and trusted evidence. Test multiple guardians, suspension, revocation, relinquishment and expiry. Preserve places after revoking a delegate.  |
| F7  | [Capacity remedies](../../specs/0067-capacity-remedies.md)                                             | B6, B7         | UC-02, UC-12             | Apply only a preannounced G04 policy. Verify authorisation, reason, compensation, conditional places, history and the hard room limit.                                       |
| F8  | [Alternative allocation policies](../../specs/0068-alternative-allocation-policies.md)                 | D3             | UC-11                    | Compare category and priority reset policies in simulation without publishing or changing live priority.                                                                     |
| F9  | [Review configuration and moderation](../../specs/0069-review-configuration-and-moderation.md)         | B9, F5         | UC-10, UC-19             | Test format and item overrides, pauses, anonymous authors and independent audiences. Public comments require moderation and a staffed team. A private comment stays private. |
| F10 | [Cross-module report handling](../../specs/0070-cross-module-report-handling.md)                       | B8, F1         | UC-25, UC-14, U-01, U-04 | Assign, group, reply and escalate within one edition. Check sender visibility separately from handling a case and access to the underlying record.                           |
| F11 | [Archive and retention controls](../../specs/0071-archive-and-retention-controls.md)                   | P6, S5, S6, B3 | UC-19                    | Exercise approved category expiry, exceptions, deletion, optional public archives and history. Cancelling an occurrence alone does not erase its reviews.                    |
| F12 | [Measured convention limits](../../specs/0072-measured-convention-limits.md)                           | P2, S1         | UC-04, TP-20             | Require measurements before raising limits for one convention. Check another convention remains unchanged and that admin access exposes no programme data.                   |

**Additional work without a complete prototype test.** Split optional capabilities into their own
specs when scheduled. Use UC-18 after P6 for offline reading, last-visit changes, push and
partner delivery, UC-05 after F5 for profile enrichment, UC-15 after S3 for automated speaker
discounts and UC-13 after F1 for mediated contact messaging. Validate the map integration against
the [edition map](../../specs/0021-edition-map.md). Load-test 5,000 programme items and up to
50 speakers per item as experiments before F12. The results determine supportable limits. Offline ticket scanning
and the Worldcon stress exercise stay outside these deliveries.

## Playwright handoff

The [rehearsal suite](../../../e2e/programme/README.md) runs offline on the local HTML.
Its [runner](../../../e2e/programme/journeys.spec.ts) assembles the following sources.

| Source                                                      | What to reuse                                                                                                                                                               |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Publication](../../../e2e/programme/publication.ts)        | UC-01–04, UC-16, UC-18, UC-24, UC-26                                                                                                                                        |
| [Participation](../../../e2e/programme/participation.ts)    | UC-05–06, UC-10, UC-13–15, UC-19, UC-25, UC-27                                                                                                                              |
| [Admission](../../../e2e/programme/admission.ts)            | UC-07–09, UC-12, UC-17, UC-20, UC-28                                                                                                                                        |
| [Allocation](../../../e2e/programme/allocation.ts)          | UC-11, UC-21–23                                                                                                                                                             |
| [UX](../../../e2e/programme/outcomes.spec.ts)               | 98 tests. U-01 receipt, U-02 lookup, U-03 occupancy, U-04 email recovery, U-05 rating draft, U-06 edit availability, U-07 access guidance.                                  |
| [Extended UX](../../../e2e/programme/extended-ux.spec.ts)   | 518 tests. UX-01–21 and UX-23–37 check outcomes. UX-22 covers return focus and workspace access for all 21 contexts.                                                        |
| [Additional contexts](../../../e2e/programme/roles.spec.ts) | 56 tests. TP-12a and TP-12b mean the two TP-12 tests for another edition and another tenant respectively. TP-18 covers delegation and TP-20 measured limits.                |
| [Access](../../../e2e/programme/access.spec.ts)             | 28 tests across all rows. Reuse the applicable positive and negative role pairs from the 21 contexts and 98 steps. Test record ownership and actual API denials separately. |
| [Specification checks](../../../e2e/programme/sync.spec.ts) | 420 tests across seven conventions and two viewports. The [audit](consistency-audit.md) maps the 30 examples to the affected specs.                                         |
| [Acceptance rows](acceptance-coverage.md)                   | 3,668 tests. Each of the 262 IDs has one scenario across seven conventions and two viewports. Reuse its assertions and carry over the remaining checks.                     |

The 784 journeys, 420 specification checks, 3,668 acceptance rehearsals and 700 UX,
role and access tests give 5,572 prototype tests. The UX and role suites
use the full sample. Take only the behaviours available at the target stage. For example, P4
checks navigation back to results from TP-12b and F4 adds the route. Replace U-07's switchable
persona list with appropriate guidance that discloses no private membership details.

Run from the repository root. The first command selects the four MVP 1 journeys in guided
mode. The second selects all UC-11 examples. The last runs supporting checks separately.

~~~sh
pnpm --filter @opos/e2e test:programme --grep '(?=.*@guided)(?=.*UC-(01|03|04|18) )'
pnpm --filter @opos/e2e test:programme --grep UC-11
pnpm --filter @opos/e2e test:programme --grep '@ux|@roles|@access|@sync|@criteria'
~~~

For each accepted spec, use one application test file per feature under
[e2e/specs](../../../e2e/specs), for example `programme-releases.spec.ts` for P3.
Carry the accepted spec, case and observable result in the test name. Add a new
application test for each uncovered outcome. An example for P3 is
`UC-01 an urgent move leaves a second draft private after reload`.

1. Write the failing product check first. Seed isolated test fixtures through the
   [existing helpers](../../../e2e/fixtures/index.ts). Cover a second edition of the same tenant
   and another tenant using the same public code. Keep unauthorised reads and writes in scope.
2. Use separate sessions for real people, accessible locators and [UI helpers](../../../e2e/fixtures/ui.ts).
   Assert the notification, the receiving person's view and persistence after reload. Cover
   both desktop and mobile, including staff tasks. The application mobile project filters by
   `@mobile`. Include the tag where the case must run there. Check Polish and English separately.
3. Pair browser tests with rule tests, integration checks for persistence, RLS and permissions,
   and real concurrency tests. Use the [case-specific checks](use-cases.md#pilot-cases).
   UC-20's sequential clicks cannot prove atomicity. UC-10's private rating does not prove
   the C08 matrix. A simulated send in UC-18 cannot prove delivery.
4. Implement through the affected schema and fixtures, contract, API and clients following
   the [feature checklist](../../ARCHITECTURE.md#adding-a-feature). Verify migrations and
   repeated seeding where relevant.
   Run the API and full-stack E2E suites separately. Record the product test path and
   result against each accepted spec. Keep the prototype suite independent.

## Pilot gates

Follow [ADR 0209](../../adr/0209-reopen-the-programme-through-staged-pilots.md) and
[P1 rollout checks](../../specs/0036-programme-occurrences-and-draft-editing.md#controlled-rollout).
P1 and P2 stay in isolated tests. Selected organisers gain the panel and private preview after
P1–P3, a protected portal preview after P4 and closed participant testing after P5. P6 completes
the dress rehearsal. Open the public pilot only after P1–P6 acceptance and the checks below.
Wider availability follows a successful pilot and general release checks. Keep convention
availability, edition configuration and publication independent at every stage.

Apply [A10](../0004-programme-across-convention-scales.md#11-checks-with-real-people) and
[C06](../0004-programme-across-convention-scales.md#programme-accessibility) cumulatively.
Before implementation, aim for two organisers per stage, one per profile. Use their own
examples. The named conventions describe profiles and imply no commitment.

| Stage         | Preferred profiles                 | Evidence on the working product                                                                                                |
| ------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| MVP 1         | Nordcon and Dni Fantastyki         | Re-import, correct, publish, find the move from a like and update the old door sign. Confirm no rating or booking.             |
| MVP 2         | Dni Fantastyki and Pyrkon          | Submit, invite, schedule, confirm and rate. Verify privacy and the post-edition deadline. Send a room report with reviews off. |
| MVP 3         | Fantasmagoria and Pyrkon           | Verify the last place, withdrawal, queue promotion, safe move, transfer and door fallback. Compare all C08 levels.             |
| MVP 4         | Pyrkon and an RPG-heavy convention | Rank choices, explain conflicting preferences, compare anonymised demand and replay results without additional awards.         |
| Full platform | All applicable profiles            | Repeat all 28 cases with defaults and relevant options, including revoked access, moderation and cross-module privacy.         |

Before each opening, verify applicable cases and refusals on all four reference profiles.
Retain Bazyliszek, Copernicon and 3k6 as additional configuration trials. Record deferrals
for unavailable features. Require passing unit, integration and E2E tests, no known critical
defects and a dress rehearsal with at least one organiser using real or anonymised data.
Record the build, edition configuration, actor, device, expected and actual result,
evidence and unresolved issues per check.

Automate portal accessibility checks in CI. Include a regular screen reader user in each
pilot. Test keyboard, focus, zoom, contrast, announcements and the next action at 360 px.
Record NVDA on Windows, VoiceOver on iOS and TalkBack on Android separately. Pause a pilot
if a barrier prevents independent completion. Resolve lesser barriers before general
availability. Audit the programme interface against WCAG 2.2 AA before the first general
release and after substantial UI changes.
