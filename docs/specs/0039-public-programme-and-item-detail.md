# Public programme and item detail

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 1, P4](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
- Depends on: [P3, Full and urgent programme releases](0038-programme-releases.md)
- Decisions: [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md), [0207](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md), [0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md), [0214](../adr/0214-check-public-programme-versions-while-visible.md), [0116](../adr/0116-name-an-account-to-everyone-by-a-name-it-types.md), [0136](../adr/0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md) and [0160](../adr/0160-address-a-conventions-pages-at-the-root-of-the-portal.md)

## Goal

A visitor opens an edition's programme without signing in, finds an occurrence and
checks when and where to go and how to enter. After a move the same link explains what
changed. After cancellation it still leads to the occurrence and the edition's chosen
organiser contact. Returning to the results preserves the visitor's place.

P4 delivers the public reading step of the [MVP flow](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow).
Use the [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline)
for URLs, public names and protected previews. The
[decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
separates the programme rules from fixture values. The API and storage below are proposals
for team review.

## Business rules

### Who can read the programme

**R1 · A02, A04, A07.** Use the [P1 rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout)
and the [P3 release](0038-programme-releases.md#public-effect-and-history). A public
request needs no session, membership, ticket or registration. A signed-in visitor sees
the same released facts. A grant in another edition or tenant adds no information.

| Situation                                                                                            | Programme in the portal                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stage unavailable, edition disabled, unpublished or hidden, tenant suspended, or no numbered release | No public programme entry point, content or metadata. Apply the P1 compatibility rules to existing API clients separately.                                          |
| Protected organiser preview after P4                                                                 | An authorised org can inspect the candidate in the portal. Label it private on every screen. Never change public data, membership, likes or delivery.               |
| Public pilot or wider opening                                                                        | Require all rollout checks and an explicit P3 release. Link the enabled programme from its edition page. Default to the current release even for an editor.         |
| Past public edition                                                                                  | Keep the final schedule, cancelled occurrences and links available while public. Do not expose editor history or suggest that ended activities can still be joined. |

**R2 · B02, B08.** Identify an occurrence by the edition and its P1 UUID. A move, a
correction, a new code or a cancellation keeps the link. Two runs with identical names
can have different times, entry methods and status. Display them separately. A title,
code, row number or room never selects the target of an item request.

### Finding a programme item

**R3 · C01, C02.** Start with a chronological list by convention day and time. Order
ties by title and then ID. Provide a clear path to the edition and to each item. Use
the same functions on a small convention's short list and at the P1 edition limit.

| Control                                 | Result                                                                                                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Day and time                            | Show the local date, start and end. Allow looking at a time, items in progress and upcoming items. Give an explicit date to a next-day end.                                          |
| Location                                | Distinguish buildings with identically named rooms. Include online items without requiring a physical location.                                                                      |
| Topic, block, language and entry method | Derive options from approved public values in this edition. Combine active filters. A block narrows results only.                                                                    |
| Search                                  | Match the public title, speaker credit, room or public code. Return every matching occurrence. Never match a private note, contact, unreleased text or import key.                   |
| Result count and reset                  | Announce the count. Keep the controls and a clear reset action available when nothing matches. Distinguish no matches, an empty programme, unavailable content and a failed request. |

Use the convention's time zone throughout, including online items. Keep the original
instants through offset changes. Localise interface labels, dates and the fallback speaker
name. Preserve the convention's content and each item's language when the interface
language changes.

**R4 · B05, C01.** Group an occurrence once under its local start day. Determine whether
it is running by the actual interval, including across midnight. Include the start and
exclude the end. At 14:15 a 14:00–15:00 item is still in progress. At 15:00 it has ended.
A cancelled occurrence remains discoverable in the ordinary list and by its link. Exclude
it from running and upcoming results. A matching room label gives no claim about room
availability, attendance or spare places. U-03 exercises this distinction.

**R5 · C02, C06.** Preserve the query, day, time, filters, scroll position and originating
row when opening details and returning through the browser or a results link. Keep this
state local to the edition and browsing context. Restore focus by occurrence ID even
when sorting changed. If a move takes the item outside the active filters, retain the
filters, explain its absence and offer a way to find the current slot. Focus the results
heading if the row has gone. A direct item link works without prior list state and offers
the edition's programme. Never follow an arbitrary return URL.

### Reading an occurrence

**R6 · A08, B05, B09, E01.** Use one release for the timetable and detail at a time.
Show the title, optional public code, slot, place or online mode, entry method and status
in the list. Give the detail enough information to act without returning to the list.

| Detail            | Public rendering                                                                                                                                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content           | Show the released description, block, topic, format, language, age and content warnings when supplied. Exclude internal fields.                                                                                                        |
| Speakers          | Show the approved manual credit or the account's current public name with the translated Anon fallback. Preserve spelling and distinct entries. Omit profile links, photos, biographies, legal names, account IDs and contact details. |
| Location          | Show building and room together. Show available floor, directions and accessibility details. Identify missing information without claiming an accessible route. Online items need no room.                                             |
| No sign-up        | Give the organiser's queue or entry instructions. Admission remains subject to convention rules and capacity. No guaranteed place or live availability follows from this label.                                                        |
| External sign-up  | Name the provider, any published opening time and the public link or on-site instruction. Identify the external destination. Keep the responsible team's internal details private. Do not create an OPOS reservation.                  |
| Personal activity | Only the aggregate like count can be public. Never expose who liked the occurrence. Visitor views have no personal actions. P5 adds signed-in controls. No ratings, averages, reservation or waiting list in MVP 1.                    |

**R7 · B08, C05.** Through the end of the edition, mark changes in text beside the
current slot. Detail shows previous and current dates, times, buildings and rooms for a
move, changes to access and the time of this occurrence's latest published change. Do not
substitute the time of an unrelated release. Replace obsolete directions and accessibility
claims. Show cancellation prominently on the original link and in results. Keep the last
published slot as context and suppress joining or sign-up actions. Preserve other runs.

Show the release number and publication time separately from the last successful refresh.
A refreshed view must never combine an old room and new directions. When a different
version arrives, reconcile the view and active filters against it. Announce a changed
slot or cancellation without stealing focus. On a transient error identify any retained
public copy as stale, show its last successful refresh and offer retry. On confirmed loss
of visibility clear affected data and links. Shared links always resolve the current
public state. Do not offer intentional offline storage in P4.

**R8 · [Organisational problems](../briefs/0004-programme-across-convention-scales.md#413-organisational-problems).**
An edition may turn reporting off or publish an organiser contact. When configured, make
the contact available without sign-in from the programme and item detail, including after
cancellation. Use only the explicitly published destination. Never fall back to a
speaker's contact, a member's email or ticket support. When off, omit the contact action.
Reviews and their availability have no effect. P4 neither opens a case nor collects sender
information.

### Checking for changes

**R9 · B08, C05, C06.** Follow [ADR 0214](../adr/0214-check-public-programme-versions-while-visible.md).
Load current public data on opening the list or detail. Use the edition's actual start
and end instants for the following checks, independently of the selected day, browser
time zone and individual occurrence. Change cadence at the boundaries without a reload.

| Page or event                                       | Public check                                                           |
| --------------------------------------------------- | ---------------------------------------------------------------------- |
| Visible before the edition                          | Every five minutes.                                                    |
| Visible from the start up to the end of the edition | Every 30 seconds.                                                      |
| At or after the end                                 | Check on opening. Stop periodic checks.                                |
| Hidden tab                                          | Suspend periodic checks. Do not replay missed ticks.                   |
| Return to the tab or reconnect                      | Check immediately when visible. Combine simultaneous triggers.         |
| Manual refresh                                      | Always available, including after the edition and following a failure. |

Use one lightweight check per visible edition in a tab. When the current data is still
valid, update the last successful refresh without downloading the list again. On change
fetch the affected view and apply R5 and R7. Keep the current occurrence, query, filters,
scroll position and focus. Announce relevant differences without announcing every check.
Advance the refresh time only after validation or a successful replacement. A failed
replacement keeps the prior time and a stale warning. Respect access loss immediately.
Discard responses for a previous edition or superseded request.

### Worked example

Use [UC-01](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-01--publish-only-the-urgent-move)
and [UC-18](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-18--reach-people-after-a-move)
in A/E1. TP-01 filters Saturday by room A and opens W-17 at 14:00 in v3. A saved move
changes nothing. TP-09 releases the move at 12:04. The original link now shows v4,
14:30 in C and the former 14:00 in A. Returning to the room A results explains why
W-17 left the list. Clearing that filter reveals the new slot. A v5 change to P-02 at
12:05 leaves W-17's time of change at 12:04. On cancellation the same link still offers
the configured organiser contact. W-18 remains independent.

## Shape

### Portal and page metadata

Use the edition page at `/:tenantSlug/:editionSlug` under ADR 0160. Reserve the existing
portal paths and validate slugs and public UUIDs before requesting data. Continue to
reject the retired `/conventions` prefix.

| Portal path relative to the edition | Screen and navigation                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/program`                          | Programme heading with edition context, time zone and refresh status. Place filters and count before the results table. Link each row to its occurrence. Offer an accessible compact layout at 360 px. |
| `/program/:programItemId`           | Detail for this occurrence, including R6–R8, results navigation and the edition link. No dependency on a search session, a current edition shortcut or a public code.                                  |

Use the portal's shared UI, page titles before the first return, English Lingui messages
and the Polish catalogue. Use real links with accessible names that distinguish repeats.
Keep filters and results usable with a keyboard and zoom. Announce loading, count, error,
move and cancellation states in text. Preserve focus during refresh. Distinguish stale
content from a confirmed withdrawal of access.

Register both paths in the router and [server routes](../../apps/portal/src/server/routes.ts).
Use only sessionless public reads for the document head. Give the programme and item their
own localised titles, canonical public URLs and descriptions from allowed content. Mention
cancellation in an affected item's head. Omit query text, return state, private previews,
organiser contact and personal activity. Unknown resources have the portal's missing-page
response. A transient failure gets a retryable error. A search engine, a shared link and a
signed-in editor receive the same public head. Never turn a private preview into a public
cache entry.

### Proposed reads and settings

Preserve the [existing public API](../../packages/contract/src/public.ts) under
`/public/tenants/{slug}/editions/{editionSlug}`, including the array returned by
`GET /program-items` and the existing item path `GET /program-items/{programItemId}`.
Keep P1 visibility for migrated rows before version 1. Once released, use the same
P3 source for compatibility reads and P4. A legacy response alone cannot enable the new
portal. Use the public speaker name from the contract and omit account identity fields.

| Proposed operation                                                          | Access                                          | Contract                                                                                                                                                                                 |
| --------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/program` under the public edition                                     | Public under R1                                 | Release number and instant, convention time zone, permitted contact and ordered public summaries for the edition. Include the fields needed for R3 and the occurrence's own change time. |
| GET `/program/version` under the public edition                             | Public under R1                                 | Lightweight release number, public freshness indicator and edition start and end. Use the fixed path before the item parameter. No content, draft state or account data.                 |
| GET `/program/{programItemId}` under the public edition                     | Public under R1                                 | Same release context, current public detail, permitted prior values and changes for this ID. No arbitrary historical version selection.                                                  |
| GET `/editions/{editionId}/preview/program` and its `/{programItemId}` path | Enabled edition, programme read                 | Read-only presentation of the saved P3 candidate. Give the preview its own identity and a private label. No release confirmation or delivery capability.                                 |
| GET and PUT `/editions/{editionId}/program-contact`                         | Programme read for GET, programme write for PUT | Read or set the edition's public contact setting. Validate the public value and expected revision. Return the resulting setting only to authorised callers.                              |

Check visibility on every version request. Compare the indicator from the last successful
content read with the current one. Cover public corrections outside publication, including
contact withdrawal and speaker name changes. Never use a release number alone to validate
those fields. Do not create a release for a like or redownload the timetable for each
count change. Keep protected previews out of this public check.

Read each public response at a consistent P3 version. Keep summaries bounded by the
edition and exclude long descriptions and change history from the list. At MVP 1 scale
apply search and filters to the summaries locally. Verify payload and rendering with
1,000 items and up to ten speakers per item. On an item read from a newer release,
refresh the list before restoring it. Never replace a newer response with an older one
that arrived late. Check current visibility before reusing a cached response. Include
changes to public names, contact and visibility in cache invalidation independently of
the release number. No browser storage of search history or preview content is required.

Use the [preview contract](../../packages/contract/src/preview.ts)
and its edition permission discovery. A panel link opens the intended edition in the portal.
Offer the private view explicitly where a public release exists. The authorised browser
requests it separately. A copied URL confers no authority. All preview pages identify
the private context and provide a way out. Exclude unsaved fields and editor-only findings.
A private candidate with blockers is still a preview. The P3 write-level release review
and confirmation remain in the panel.

Keep an optional edition setting for the approved public contact, separate from programme
snapshots and private addresses. Use the edition's programme settings page. Show exactly
what visitors will see, allow disabling the channel and notify the outcome. Validate
contact text and destination, reject unsafe links and render supplied content as text.
An enabled contact requires a value. Start with the channel off where none is configured.
A change takes effect on public reads without publishing a draft or rewriting history.
Do not infer a destination from existing personal data. No report or sender table in P4.

## Tenant isolation and permissions

Use the [tenant boundary](../ARCHITECTURE.md#tenant-isolation) and
[API conventions](../ARCHITECTURE.md#api-conventions). Resolve public slugs through the
existing public tenant path. Read the edition, current release, occurrence and permitted
contact in that tenant transaction. Use explicit response schemas and permitted columns.
The same UUID under a different parent cannot resolve. Return 404 for a missing, hidden,
suspended or foreign public resource without revealing the reason. A cancelled public item
still resolves. Respect normal rate limits. No new cross-tenant read or global schedule grant.

Use `X-Tenant-Slug` and `@RequireEdition('program', 'read')` or
`@RequireEdition('program', 'write')` for the private operations above. A head has both
within the enabled scope. Require current membership, rollout and edition checks.
Edition page, shop, shop verification, ticket and platform admin access give no programme
preview rights. Return 401 without authentication, 403 for insufficient access and 404 for
a foreign child under an authorised parent. Reject invalid settings with 400 and stale
updates with 409 under the tenant write lock. Purge private data on sign-out, revocation,
tenant or account switch, and rollout pause. Keep private responses out of shared caches.

Use existing P3 data for reads. For new edition settings enforce a unique tenant and edition
pair, composite parent reference, forced RLS, `tenant_isolation`, standard IDs and timestamps
and column grants for the required operations only. Verify grants and policies through
[database verification](../../packages/db/src/verify.ts). Honour account redaction and
edition and tenant deletion. Never expose pending edits, private speaker fields, internal
responsibility, input files, attendee identities or private membership data through search,
metadata, errors or logs. The API remains the only backend.

### Delivery and rollback

Follow the [feature checklist](../ARCHITECTURE.md#adding-a-feature). Extend the
[seed](../../packages/db/src/seed.ts) with deterministic releases, repeat and cancelled
runs, missing directions, an online item, a public contact and an edition without one.
Use another edition and tenant with matching labels and codes. Run the seed twice and
verify unchanged counts. Introduce settings additively. Compare legacy reads, public
names, IDs, likes, grants and hidden editions before and after deployment.

After P4 enable only protected organiser previews under ADR 0209. Use isolated fixtures
for tests of public opening. P5 adds closed participant testing. Require P6 and the
[pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
before any public pilot. A pause closes affected routes, links and previews, invalidates
stale heads and checks the last safe public response. Preserve releases, compatibility
reads, grants and links to restore them safely. Reopening never publishes or sends anything.

## Tests

### Playwright acceptance

[UC-01, UC-03 and UC-18](../../e2e/programme/publication.ts) cover the original link,
filters and receiving a published change. [U-03](../../e2e/programme/outcomes.spec.ts)
covers time and cancellation. [TP-12b](../../e2e/programme/roles.spec.ts) covers returning
to results as a user from another convention. Run all seven conventions on desktop and a
touch phone. The journeys have guided and full variants. Use only the MVP 1 behaviour of
each source. The route map in TP-12b belongs to F4. Room assignment belongs to S4.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(01|03|18) |U-03 |TP-12 a user from another convention '
~~~

Write product tests first in `e2e/specs/programme-public.spec.ts`. Use the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas).
Name each test with the accepted spec, case and observable result. Use separate sessions
for publishers, visitors and preview users. Include desktop and `@mobile` in English and
Polish. Check the visible result, focus, URL and persistence after reload where applicable.

| Case  | Actors and source           | Observable result                                                                                                                                                                                        |
| ----- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P4-01 | TP-01 · UC-03               | Enter from the edition without signing in. Check chronological order, time zone, stable links and the absence of personal actions. Repeat on a past public edition.                                      |
| P4-02 | TP-02 · UC-03               | Combine day, time, building, room, topic, block, language and entry filters. Check count, no matches and reset. Repeat with the keyboard after switching language.                                       |
| P4-03 | TP-01 · UC-03               | Search by title, speaker, room and code. Check distinct W-17 and W-18 links. Private titles, contacts and imported IDs yield no matches.                                                                 |
| P4-04 | TP-12b · UC-03              | Open R-12 from search as a user from another tenant. Use Back and the results link in separate runs. Restore the query, filters, position and focus. Open a shared link in a new tab without that state. |
| P4-05 | TP-01 · U-03                | At 14:15 show W-17 running until 15:00. Check the exact start and end. Cancel in a second session. Retain the cancelled link and remove it from active results.                                          |
| P4-06 | TP-01, TP-02 · UC-03        | Use a browser outside Warsaw. Compare an online item, a run across midnight and both repeated local times at an offset change. Preserve the item's language.                                             |
| P4-07 | TP-09, TP-01 · UC-01        | Follow the worked example from v3 through v5. Compare slot, change time, original URL and the unchanged repeat. Verify that a draft alone changes nothing.                                               |
| P4-08 | TP-09, TP-12b · UC-01       | Move the opened item outside the active room filter. Return to results, hear the explanation and reach the new slot. Keep other filters and avoid focusing a different run.                              |
| P4-09 | TP-09, TP-01 · UC-18        | Replace a room with directions by one with no accessibility information. Remove obsolete instructions. Publish new directions and check the same link.                                                   |
| P4-10 | TP-01 · UC-03               | Compare queue instructions with L-09's external provider, opening and destination. Show no OPOS booking, rating or average. Suppress entry actions after cancellation.                                   |
| P4-11 | TP-15, TP-01 · UC-18        | Enable the public contact, cancel W-17 and follow the link anonymously. Replace and disable the contact. Verify changes without publishing a pending title or creating a report.                         |
| P4-12 | TP-01 · UC-03               | Show a manual credit, duplicate names and an account with no public name. Check the fallback, absence of profile links and removal of withdrawn data on refresh.                                         |
| P4-13 | TP-12a, TP-12b · UC-01      | Reuse a code across A/E1, A/E2 and B/E3. Mix the slug and occurrence ID in the page and API. Expect no foreign data in content, filters or the document head.                                            |
| P4-14 | TP-09, TP-01 · P1-12        | Open a protected preview. Share its link with a visitor and fetch the document without JavaScript. Check no draft in public reads or metadata. Confirm a preview creates no version.                     |
| P4-15 | TP-08, TP-15 · P3-17        | Permit a reader's private presentation. Deny release confirmation and contact writes. Revoke the grant, sign out and change account. Confirm that private data disappears.                               |
| P4-16 | TP-09, TP-01 · P1-10, UC-01 | Compare legacy visibility before v1 with portal eligibility after opening. Hide and republish the edition. Verify only the last release returns, including its cancelled links.                          |
| P4-17 | TP-01 · UC-18               | Interrupt refresh while a public copy is open. Check its age and retry. Reconnect after a move. Delay an old response and verify the newer slot survives. Hide the edition and clear the stale copy.     |
| P4-18 | TP-01 · UC-01, UC-18        | Open list and detail directly with JavaScript off. Check canonical URLs, language and cancellation metadata. Reject invalid slugs, retired prefixes and invented IDs without private content.            |
| P4-19 | TP-01, TP-12b · C06         | Complete search, navigation, a move, cancellation and contact discovery at 360 px and with zoom. Verify names, announcements, visible focus, contrast and return from detail.                            |
| P4-20 | TP-01, TP-20 · UC-03        | Compare a short programme with 1,000 occurrences including equal titles and repeated rooms. Reach the final result, open it and return without duplicates or lost focus.                                 |
| P4-21 | TP-01 · UC-03               | Advance a controlled clock from before the edition through its start and end. Verify five-minute and 30-second checks on both views, no periodic calls after the end and manual refresh throughout.      |
| P4-22 | TP-01, TP-09 · UC-18        | Hide the tab, publish a move and return. Recheck immediately, preserve filters and announce the change once. Repeat on reconnect. An unchanged check transfers no timetable.                             |
| P4-23 | TP-02 · UC-01               | Stay on detail across a cancellation, a failed replacement and a retry. Preserve the previous refresh time until success. Clear withdrawn public details even with an unchanged release number.          |

### Unit and integration acceptance

| Area                   | Evidence required                                                                                                                                                                                                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Time and filtering     | Table-test R2–R5 across local midnight, daylight saving transitions, touching intervals, online mode, duplicate labels, cancellations and an empty result. Check focus restoration by ID after a reordered release.                                                                                                                                |
| Contract and isolation | Extend [public reads](../../apps/api/test/public.test.ts), [route needs](../../apps/api/test/route-needs.ts) and [write races](../../apps/api/test/write-races.ts). Cover every new route, preview permissions, suspension, wrong parents, settings validation, current public names and exact field allowlists.                                   |
| Consistency            | Publish during list and detail reads. Check one complete version per response, no mixed directions, correct release and item timestamps, contact withdrawal and no version regression after a delayed response.                                                                                                                                    |
| Refresh and load       | Control time, visibility and network events. Check exact boundaries, overlapping triggers, changed fields at the same release, failed fetches and abandoned requests. Before deployment measure request rate, payload, database load and detection delay at peak attendance for the largest conventions.                                           |
| Database               | Verify settings migration, seed replay, parent constraints, RLS, grants and deletion. Check no new global read. Compare legacy reads before and after the rollout and rollback.                                                                                                                                                                    |
| Portal                 | Cover router and [head parity](../../apps/portal/src/server/routes.router.test.ts), [server reads](../../apps/portal/src/server/reads.test.ts), [server boundary](../../apps/portal/src/server/boundary.test.ts), page titles, cache separation, translations and error recovery. Measure payload and time to usable results at the edition limit. |

Run API and full-stack E2E separately. Apply [C06](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
from the first change. Automate accessibility checks in CI. Before every pilot include a
regular screen reader user and exercise the current and earlier journeys. Check NVDA on
Windows, VoiceOver on iOS and TalkBack on Android. Record independent completion, actual
announcements and barriers separately from automated results. Pause the pilot for a
blocking barrier. Audit WCAG 2.2 AA before general availability and after substantial UI
changes. A prototype run alone cannot establish conformance.

## Out of scope

P5 adds likes and the personal schedule. P6 adds the change list, reminders, public
downloads, signs and external handover. S1 owns cast accounts, S4 the room directory,
S5 private ratings and S6 in-app reports. Later stages cover booking, admission and
accessible route planning. Intentional offline reading, visit-based history, public
archives and arbitrary historical versions are outside P4.
