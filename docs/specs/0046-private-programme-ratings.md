# Private programme ratings

- Status: Draft
- Domain owner: reviews domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 2, S5](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2)
- Depends on: [S1, Programme people and cast](0042-programme-people-and-cast.md) and [P4, Public programme and item detail](0039-public-programme-and-item-detail.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md) and [0221](../adr/0221-limit-earlier-programme-ratings-to-authorised-speakers.md)

## Goal

A signed-in attendee can privately rate one published occurrence and correct their
rating while its window is open. An authorised speaker can read feedback for their
own appearance. An organiser can record an interruption and check its effect on
ratings without learning the identity of an anonymous author.

S5 covers [MVP 2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2)
under the [review rules](../briefs/0004-programme-across-convention-scales.md#attendee-reviews)
supplied by the reviews domain owner. Apply the [product boundaries](../PRODUCT.md#7-modules)
and [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline).
The contracts and storage below are proposals for team review.

## Business rules

### One private rating per occurrence

**R1 · A02, B02, C07, C08.** In MVP 2 use the open level of
[rating eligibility](../briefs/0004-programme-across-convention-scales.md#rating-eligibility)
where ratings are enabled. Any signed-in account qualifies without an edition
membership, like, ticket, booking, registration or admission record. Apply the
[P4 visibility checks](0039-public-programme-and-item-detail.md#who-can-read-the-programme)
to the released occurrence. A draft, private preview or unpublished item gives no
right to rate. A visitor can read public information without any private rating.

**R2 · C07–C11.** Accept exactly one whole number from 1 to 5 from the session
account for a given occurrence. The first save creates a review. Editing updates
that same review. Reject empty, fractional and out-of-range values. A change of
day, time, room, title or public code preserves the occurrence ID and rating.
A separate run has its own ID, eligibility and rating. Another account rates
independently. A like never counts as a rating. Adding or removing one affects
neither the other action nor its result.

Keep individual ratings and averages out of public content and exports. Provide
no text comments, public averages, rankings or moderation workflow in MVP 2.
Keep the author account private. The speaker sees a score without an identifying
account reference. Preserve anonymity and never infer an identity from a public
name, a like, a booking or a contact. The author can always distinguish their
own saved value from an unsaved selection while authorised.

### Opening and closing

**R3 · C08, B08.** Use the [rating window](../briefs/0004-programme-across-convention-scales.md#rating-window)
for both first saves and edits. The server checks its current instant against
the latest committed release and edition dates at the time of the write.

| Boundary           | Rule                                                                                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening, inclusive | The scheduled end of this occurrence in the latest published programme. No separate confirmation by a speaker or room operator.                                                                       |
| Closing, exclusive | Local midnight at the start of the eighth calendar day after the edition's end date in the convention time zone. Share the deadline across the edition.                                               |
| Changed slot       | A draft or preview has no effect. A published move changes the opening for that occurrence alone. Retain the last accepted rating and refuse edits until the new opening if it moves into the future. |
| End of edition     | Closing the edition or sign-ups does not shorten the window. An open form does not extend it. A deadline reached before a new opening leaves no writable interval.                                    |
| After closing      | Refuse first saves and edits. Preserve the last accepted rating and access for permitted readers subject to outcome, deletion and retention. Keep problem reporting independent.                      |

Compute the closing instant by local calendar arithmetic. Do not count elapsed
hours from the end of the edition. Use the same rule across offset changes.
Display the opening and closing date, time and time zone. A client clock, stale
page or delayed request cannot determine eligibility.

### Occurrence outcome

**R4 · C07–C11, B08.** Apply [the outcome rules](../briefs/0004-programme-across-convention-scales.md#reviews-after-cancellation-or-interruption)
to existing reviews and new writes for this occurrence alone. Do not use a
percentage of planned duration to decide whether it was completed.

| Outcome                                                              | Rating behaviour                                                                               | Existing feedback                                                                                                             |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Completed, including an early finish with the full content delivered | Use R3. Finishing early does not open the window early.                                        | Keep normal private access.                                                                                                   |
| Cancelled before it began, including a late announcement             | Refuse first saves and edits from the published cancellation. Preserve the original item link. | Keep the author's saved review subject to deletion and retention. Exclude from public views and statistics.                   |
| Began but ended permanently without completion                       | Allow private ratings during R3. Mark the item as interrupted for the speaker.                 | Keep permitted private feedback. Exclude it from public views, averages, rankings and quality statistics for completed items. |
| Rescheduled                                                          | Apply the latest published end under R3 and the final outcome when known.                      | Preserve one review per author for the same occurrence. Leave other runs unchanged.                                           |

**R5 · A07, E05, E06.** Use P3 for publishing cancellation and schedule changes.
An authorised org in the edition records a permanent interruption and its reason.
Record the actor, server time, occurrence, previous and new outcome and reason.
Distinguish equipment failure, loss of a room, health or safety, a speaker's
decision and other organisational causes. Keep the reason and history internal.
The public item and speaker view must not reveal that private explanation.
A report, short running time or room change alone cannot declare an interruption.
A temporary pause and resume workflow belongs to the full platform.

### Readers and retention

**R6 · A06, C07–C11, E01–E04.** Use [S1 appearance rights](0042-programme-people-and-cast.md#identity-and-rights).
Check the reader's account against the exact occurrence and authorised audience
on every read. Keep author, speaker and organiser capabilities independent even
if the same account has several roles.

| Actor                                                        | Permitted information                                                                                                                                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Author                                                       | Own saved rating, its editable state, relevant window, occurrence outcome and permitted audience. No other author's rating through this view.                                        |
| Linked speaker entitled to this feedback                     | Permitted private scores for the exact occurrence, with the interruption label where applicable. No author ID, email, profile, contact, private outcome reason or list of attendees. |
| Unlinked manual entry, pending invitee or declined applicant | No speaker access. A matching name or email and a phone confirmation confer no rights.                                                                                               |
| Visitor, another attendee or speaker on another occurrence   | No access to this author's review. The visitor sees no rating action.                                                                                                                |
| Programme team                                               | Outcome management and history within authority. Programme access alone confers no general right to read individual scores or identify authors.                                      |
| Tickets, room staff, partner or platform admin               | The role alone gives no access to individual ratings, author identities or review exports.                                                                                           |

A private rating does not require recruitment. A signed-in speaker on an accepted
independent talk has no implied access to W-17. Account deletion ends that speaker's
access. Never deliver feedback to a manually supplied address or infer a new
recipient from a directory match.

**R6a · A06, C07–C11.** When no speaker on the occurrence has a linked account,
including a cast made up entirely of manual entries, only the author can read the
rating. Keep submission and editing available under R1–R5. Store the rating under
the usual retention rules with no speaker recipients. Never substitute the head,
coordinator, contact holder or another organiser as a reader. If an organiser
is also the author, they see only their own rating through the author view.

### Changes to the cast

**R6b · A06, C07–C11.** Apply [0221](../adr/0221-limit-earlier-programme-ratings-to-authorised-speakers.md).
At first save record the exact linked appearances entitled to read this rating.
An empty set means author-only access. Each new rating uses the then-current cast.
Keep this audience separate from the score. Editing the score never adds a reader.

| Cast change                                                      | Effect on an earlier rating                                                                                                        |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Same authorised appearance, including a name correction          | Continue to show the current saved value.                                                                                          |
| Removed appearance or lost account link                          | End access immediately, including through a copied link and cached lists. A replacement link cannot inherit the prior grant.       |
| New speaker, newly linked manual appearance or returning speaker | No earlier rating until its author explicitly shares it with that current appearance. This includes an earlier author-only rating. |

During the open rating window only the author may extend the audience of their
own rating. Show the additional recipients for this occurrence and require a
separate deliberate confirmation. Recheck the window, outcome, author, cast and
current grants at commit. A cancelled item or stale recipient selection permits
no extension. No organiser can act for the author. Changing recipients neither
alters the score nor shares any private comment. Apply the same rules to F5 links.

**R7 · E04–E07.** Confirm the retention owner, deadline and exceptions for reviews
and outcome history before collecting them. Keep cancellation, interruption,
edition closure, expiry and deletion separate. Deleting the author account or the
programme item deletes the corresponding reviews under the platform rules.
Deleting a speaker account alone removes their access and leaves the occurrence
for coordinator review. Do not delete feedback by other authors merely because a
speaker account disappears. Respect a hold on scheduled expiry without granting
read access. Never reconstruct reviews from logs, likes, orders or a prior release.

[Organisational reports](../briefs/0004-programme-across-convention-scales.md#413-organisational-problems)
remain an independent path through S6, including for a cancelled occurrence, outside
the rating window or where reviews are disabled. Sending a report cannot create or
change a rating. Do not attach the author's score or account to an anonymous report.

### Worked example

In [UC-10](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-10--review-privacy-matrix),
W-17 runs from 14:00 to 15:00. TP-09 drafts a move to 14:30–15:30. Until publication
the opening remains 15:00. Publish the move before 15:00. TP-02 can first save at
15:30. TP-05 sees the saved score as a linked speaker. TP-01 sees neither a rating
nor an average. W-18 keeps its own opening and review.

The edition ends on 21 June 2027 at 18:00 in Europe/Warsaw. TP-02 can still submit
or edit at 23:59 on 28 June. From 00:00 on 29 June both writes are refused.
An unsent change from 2 to 4 leaves 2 as the saved value. In a separate
[UC-19](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-19--separate-cancellation-deletion-and-retention)
run, a late cancellation after a save ends editing immediately and preserves the
last accepted value.

## Shape

### Portal and panel

Use the P4 occurrence page as the entry point. Keep the public view and its
server head free of review data. After sign-in return to the original occurrence.
Use a private rating page for the author's first save and edits. Identify the
occurrence by its title, day, time and room or online mode. Show the effective
opening, deadline, outcome, audience and any reason a write is unavailable.
Before first save show the current linked recipients. For a saved rating show
the readers who still have a valid grant. When either list is empty, explain
that only the author can see the score. Keep saving available when the window
and outcome permit it. Show the saved score separately from the current input.
A user can return to the occurrence and the originating filtered schedule.

- Start with no preselected score for a first rating. Use a labelled group with
  five keyboard-accessible choices. Require a deliberate save. Changing a selection
  alone never writes a review. Indicate the unsaved change and clear that indicator
  when the selection matches the saved value.
- Keep unsaved input local to this author, edition and occurrence through screen,
  language and role changes in the same session. A second occurrence starts with
  its own state. Another account never sees that draft. Clear it on sign-out,
  account change or deletion.
- On refusal retain the last committed value. Explain a changed deadline, outcome
  or permission. For a conflicting edit show the current saved score and local
  selection to the author. Require a fresh review before retrying. Do not retry
  automatically when the occurrence becomes eligible later.
- Link the private speaker view from the exact S1 appearance in My items. Show
  saved scores only, with the appropriate outcome. Distinguish the speaker view
  from the same person's own rating. Do not prefetch reviews for the entire cast.
- Show current readers separately from newly eligible speakers on the author's
  page. Allow sharing a saved rating without changing its value. Name the selected
  recipients in the confirmation. Refresh the audience after a cast conflict.

On the occurrence page in the panel, show the current outcome and a separate
authorised history. Require a reason to record an interruption. Keep a cancellation
on the P3 release path. Show the effect on existing feedback and use a confirmation
modal for irreversible actions. No general review browser or export in the panel.

Use shared UI, page titles, English Lingui messages and the Polish catalogue.
Register generic unlisted server heads for personal portal routes. Announce validation,
save success, refusal and conflict through the standard controls and notifications.
Preserve visible focus across navigation and language changes. Support a keyboard,
a screen reader and a 360 px phone without colour-only indications.

### Proposed contract

Use [API conventions](../ARCHITECTURE.md#api-conventions), a session,
`X-Tenant-Slug` and `/editions/{editionId}`. Use strict schemas and the P1
occurrence UUID as `{itemId}`. Personal routes derive the account from the session.
Do not accept an author ID, client clock, audience grant or publication state.

| Operation                                            | Access                                               | Result                                                                                                                                                                              |
| ---------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/program-items/{itemId}/my-rating`              | Signed-in account under R1                           | Own saved value or empty state, revision, effective window, current outcome, audience information including the author-only state under R6a and write eligibility. No other review. |
| PUT `/program-items/{itemId}/my-rating`              | Author under R1–R4                                   | Save one score against the expected review revision or expected absence. Set the R6b audience only on first save. Preserve grants on edit.                                          |
| POST `/program-items/{itemId}/my-rating/readers`     | Author under R6b during the open window              | Confirm selected current appearance references and expected cast and review revisions. Add each grant once. Return the updated audience.                                            |
| GET `/my-program-appearances/{appearanceId}/ratings` | S1 speaker entitled under R6                         | Resolve the exact occurrence from the appearance. Page only authorised scores and occurrence context. No author references or private history.                                      |
| GET `/program-items/{itemId}/outcome`                | Authorised programme team in this edition            | Read the current outcome and permitted history. No private scores or authors.                                                                                                       |
| POST `/program-items/{itemId}/interruptions`         | Authorised org with programme write for this edition | Check current release, outcome and expected revision. Record the interruption and reason once and return the new outcome. No cancellation or rating write through this route.       |

For a save, check eligibility, current release, outcome, recipient scope and server
time in the same transaction as the write. A submitted form cannot override a newer
cancellation, reschedule or cast revision. If material information changed, return
the new permitted context for review. A retry of an identical successful write
cannot create a second rating. Refuse stale overwrites from another tab. Recheck
eligibility on every new write, including a retry after the deadline.

Use 400 for malformed input, 401 without a session, 403 for denied actions and 404
for unknown or foreign parents. Distinguish 409 outcomes for a changed revision,
a window that has not opened or has closed, disabled ratings and a cancelled run.
Never return another account's value in a conflict. Use private, non-cacheable
responses. Exclude private data from logs, errors, analytics, public projections,
page metadata, offline copies and notifications to other people.

### Persistence

| Edition-scoped data      | Boundary                                                                                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rating                   | Tenant, edition, released occurrence, author account, integer score, revision and server save times. Unique per tenant, edition, occurrence and author. Enforce the range in the contract and database.                                                   |
| Reader authority         | Bind each grant to the review, occurrence, S1 appearance and specific active account association. Record initial or explicit sharing and server time. Revoke on removal in the same transaction. Intersect valid grants with current links before paging. |
| Interruption and history | Bind the item, revision, previous and new state, reason, actor and server time. Record a successful transition and its history atomically. Use P3 as the source for published moves and cancellations.                                                    |

Reference the [programme item](../../packages/db/src/schema/program-items.ts) in
the same tenant and edition. Use named constraints, composite parent keys and
tenant-first indexes. Keep a single review across releases of the same occurrence.
Never use a slot, title, display name or release number as its identity. Derive
eligibility from the published facts on the server. No scheduled task or browser
timer is required to open or close the window.

### Migration, opening and rollback

1. Inventory released occurrences, migrated P1 records, S1 appearance rights,
   edition dates and zones, account deletion and any existing review data in the
   target environment. Reconcile by stable IDs. Never turn likes, test data,
   manual names or an imported aggregate into individual ratings.
2. Introduce storage and access checks behind the pilot gate. Leave existing
   releases, public links and rights unchanged. If prior reviews exist, verify
   author, occurrence, visibility and retention before transfer. Stop on ambiguous
   matches or duplicates. Migrate a speaker grant only with evidence of that
   exact authorised association and its continued validity. Never reconstruct
   an audience from today's cast. Repeat reconciliation without widening access.
3. Extend the [seed](../../packages/db/src/seed.ts) for A/E1, A/E2 and B/E3 with
   independent authors, two runs, a linked speaker, a manual guest, a cancelled
   occurrence and an interruption. Run twice. Use controlled clocks for deadline
   and expiry checks and isolated fixtures for destructive tests.
4. Follow [controlled rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout).
   Confirm the audience rules and retention settings before collection. Verify
   authorised reads, privacy denials and account deletion before opening MVP 2.
   No test clock or simulated persona selector in the product.
5. On rollback pause rating, sharing and outcome writes, drain transactions and close
   affected private routes. Keep the last safe public release available. Retain
   accepted records under the approved policy. Reconcile revisions, access and
   elapsed deadlines before resuming. Never replay a refused save or restore a
   deleted review.

## Tenant isolation and permissions

Apply [tenant isolation](../ARCHITECTURE.md#tenant-isolation),
[permissions](../ARCHITECTURE.md#permissions) and
[review boundaries](../ARCHITECTURE.md#modules-waiting-for-their-domain-owner),
including invariant 8. Force RLS and `tenant_isolation` on new tenant relations.
Use `TenantContextService.tx()`, the tenant write lock, explicit column grants
and [database verification](../../packages/db/src/verify.ts). No new cross-tenant
read. Keep ratings out of global schedule, admin and browser database roles.

Check pilot, tenant suspension, edition and parent identity on every operation.
Use owner checks on the author path and appearance checks on the speaker path.
Require current programme authority and active membership on organiser routes.
A head cannot impersonate an author or speaker. Scope rows before counts and
pagination. Never identify an anonymous author through page totals, stable author
tokens, links, profile data or an organiser export. Invalidate private client state
when the account, occurrence or access changes.

## Tests

### Playwright acceptance

Use [UC-10](../../e2e/programme/participation.ts) for the author, linked speaker
and visitor. [U-05](../../e2e/programme/outcomes.spec.ts) distinguishes a saved
rating from an unsaved change. Reuse UC-19 for cancellation and account deletion.
Keep the full-platform retention controls in their own stage. Run the journeys in
guided and full mode and the UX check once per convention and device across all
seven conventions. The prototype cannot establish real server deadlines, reader
authorisation or database isolation.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(10|19) |U-05 '
~~~

Write product cases first in `e2e/specs/programme-ratings.spec.ts` with the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas).
Use independent sessions, a controlled server clock, desktop and `@mobile` in
English and Polish. Assert the visible outcome and persisted result after reload.
Use separate speaker sessions to verify grant changes without signing in again.

| Case  | Actors and source                         | Observable result                                                                                                                                                                                                        |
| ----- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S5-01 | TP-01, TP-02 · UC-10                      | Open a released item as a visitor. Check no private data or write access. Sign in, return to that occurrence and rate without a like, ticket or attendance evidence.                                                     |
| S5-02 | TP-02, TP-11 · UC-10, QA-16               | Rate independently as two signed-in accounts. Repeat with and without a like. Adding or removing a like cannot change a score or grant an extra review.                                                                  |
| S5-03 | TP-02 · UC-10                             | Start with no selection. Refuse blank, zero, fractional and above-five values. Accept 1 and 5 in turn. Verify one review for the author.                                                                                 |
| S5-04 | TP-02, TP-05 · U-05                       | Save 2, select 4 and leave. Return to the saved 2 and unsaved 4. The speaker still sees 2. Revert to 2, check the indicator clears, then save 4 and verify the speaker sees 4.                                           |
| S5-05 | TP-02, TP-11 · U-05, QA-09                | Change language, screen and role while editing W-17. Check P-02 separately. Restore the W-17 selection only for the same author. Sign out and check the next account.                                                    |
| S5-06 | TP-02, TP-05 · UC-10                      | Rate W-17 and W-18 separately. Rename and move W-17. Preserve both IDs and independent scores. Verify only the entitled speaker sees each result.                                                                        |
| S5-07 | TP-02, TP-09 · UC-10                      | Draft a move from 14:00 to 14:30 on a one-hour item. Check the original 15:00 opening. Publish before 15:00 in a separate run. Refuse at 15:00 and 15:29:59. Accept at 15:30 without staff action.                       |
| S5-08 | TP-02, TP-09 · UC-10                      | Publish a later slot after an existing rating. Preserve the value. Refuse edits until the revised end. Update the same review when eligible again.                                                                       |
| S5-09 | TP-02, TP-05, TP-15 · UC-10, QA-16        | End the edition on 21 June in Warsaw and close sign-ups. Submit and edit in separate runs at 23:59 on 28 June. Refuse both at 00:00 on 29 June. Preserve authorised reads.                                               |
| S5-10 | TP-02 · UC-10, U-05                       | Open a form before the deadline and save after it. Use a misleading device clock. Check the refusal and the prior saved value after reload.                                                                              |
| S5-11 | TP-02, TP-09 · UC-10                      | Deliver a full one-hour workshop in 45 minutes. Keep the published opening and ordinary private feedback. No duration threshold changes the outcome.                                                                     |
| S5-12 | TP-02, TP-05, TP-09 · UC-10, QA-17        | Interrupt permanently after five minutes and after 50 minutes in separate runs. Use R3 in both. Show the interruption to the speaker. Exclude both from completed-item statistics.                                       |
| S5-13 | TP-08, TP-09, TP-15 · UC-10               | Deny interruption to a reader. Refuse a missing reason. Record an authorised change once. Inspect actor, previous and new state, reason and server time. Keep internal details private.                                  |
| S5-14 | TP-02, TP-09 · UC-19                      | Cancel before the start. In a separate run announce the cancellation after a save. Refuse first saves and edits, retain the saved value for its author and keep the original link and the other run intact.              |
| S5-15 | TP-02, TP-05, TP-09 · UC-10, UC-19        | Record an interruption after a rating was saved. Preserve the private score and anonymity. Show the changed outcome to the entitled speaker and check the absence of public data.                                        |
| S5-16 | TP-02, TP-07, TP-05 · UC-06, UC-10        | Rate the independent talk SUB-01 after publication and its scheduled end. TP-07 sees feedback. W-17's speaker cannot read it. Repeat with the Anon credit.                                                               |
| S5-17 | TP-01, TP-06, TP-08, TP-20 · UC-10        | Try a copied speaker link, an unlinked namesake, an organiser and admin alone. Deny scores and author identity. Inspect public responses, search, metadata, offline copies and exports for ratings and averages.         |
| S5-18 | TP-02, TP-12 · UC-10                      | Try a draft, preview, hidden edition, suspended tenant and same code in A/E2 or B/E3. Deny cross-edition author, speaker and outcome requests. Check the original score remains intact.                                  |
| S5-19 | TP-02, TP-11 · UC-10, U-05                | Race two first saves and then two edits from the same account. Verify one record, no silent overwrite and no disclosure to the second account. Retry a lost response.                                                    |
| S5-20 | TP-02, TP-07, TP-09 · UC-19               | Delete the author and speaker in separate runs. Remove authored reviews on author deletion. End speaker access on speaker deletion, preserve the item for review and check unrelated scores.                             |
| S5-21 | TP-02, TP-15 · UC-19                      | Compare cancellation, edition closure, a retention hold, approved expiry and parent deletion. Keep retained feedback private. Remove expired results from authorised reads as well.                                      |
| S5-22 | TP-02, TP-06, TP-09, TP-15 · UC-05, UC-10 | With only manual speakers, show the author-only notice before saving. Save, reload and edit within the window. Deny direct reads to the manual guest, coordinator and head. No automatic delivery or account match.      |
| S5-23 | TP-02, TP-05, TP-07 · UC-06, UC-10        | Save 4 with two speakers. Replace one and edit to 5. The retained speaker sees 5, the former speaker loses access immediately and the new speaker sees nothing until explicit sharing. A fresh rating uses the new cast. |
| S5-24 | TP-01, TP-02 · UC-10, UC-18               | With S6, report a problem after cancellation, after the deadline and with reviews off. Verify no review is created, changed or attached to the report.                                                                   |
| S5-25 | TP-02, TP-05 · U-05, QA-09                | At 360 px and by keyboard choose a score, correct it and recover from refusal. Check focus, spoken labels, saved and unsaved states, status announcements and return to the same item.                                   |
| S5-26 | TP-02, TP-09, TP-11 · UC-10, UC-19        | With no linked speaker, rate independently as an attendee and as the coordinator. Each sees only their own score. A third account sees neither. Check read-only access after closing and removal on approved expiry.     |
| S5-27 | TP-02, TP-06 · UC-05, UC-27               | Link a manual appearance after an author-only rating. Editing the score shares nothing. Confirm sharing for that appearance during the window. Remove and relink it. No prior grant revives.                             |
| S5-28 | TP-02, TP-09, TP-15 · UC-10, UC-19        | Refuse sharing by the coordinator or head, with a stale cast, after cancellation or at closing. Check retry, direct links and counts. Keep score and private text unchanged.                                             |

### Unit and integration acceptance

| Area                  | Evidence required                                                                                                                                                                                                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eligibility and clock | Table-test R1–R4 including equality at both boundaries, local calendar arithmetic over both daylight saving changes, overnight runs, changed releases, repeated items and stale forms. Verify no dependency on likes or ticket records.                                                                                                        |
| State and rights      | Exercise R4–R7 with earlier ratings, interruption reasons, late cancellation, self and unrelated accounts, missing links, anonymous authors, revoked roles and expired memberships. Test the approved audience rules at save and read.                                                                                                         |
| Transactions          | Race a save against deadline, cancellation, rescheduling, interruption, cast replacement and account deletion. Check both commit orders. Race sharing against unlinking. Retry after relinking. Fail the grant or outcome history write and verify atomic rollback.                                                                            |
| API                   | Extend [programme tests](../../apps/api/test/program.test.ts), [route needs](../../apps/api/test/route-needs.ts), [public reads](../../apps/api/test/public.test.ts), [write races](../../apps/api/test/write-races.ts) and [account deletion](../../apps/api/test/account-deletion.test.ts). Inspect errors, projections, exports and caches. |
| Persistence           | Extend [RLS](../../packages/db/test/rls.test.ts), [invariants](../../packages/db/test/invariants.test.ts) and [verification](../../packages/db/test/verify.test.ts). Check foreign parents, duplicate author keys, range constraints, deletion cascades, holds, expiry, repeat migration, rollback and seed stability.                         |
| UI and integration    | Verify portal head parity, localisation, keyboard and screen reader access, sign-in return, P4 navigation, P5 independence, S1 appearance access and S6 reporting. Inspect the guest view after a speaker signs out.                                                                                                                           |

Keep API and full-stack E2E separate. Apply the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
and [C06 checks](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
to MVP 2 and the preceding stage. Rehearse a saved and unsaved rating, a changed
slot, an interruption and the deadline with organisers using the Dni Fantastyki
and Pyrkon profiles. Check all four A03 profiles and involve a regular screen reader
user. Keep observed results separate from automated evidence. S5 alone cannot open
MVP 2.

## Out of scope

S6 owns organisational reports. B9 adds verified edition participation and
recorded admission as optional eligibility levels. F5 adds linking of manual
appearances. F9 covers configurable review settings, pauses, comments, public
averages, audience choices for text and moderation. F11 adds archive and retention
controls. No speaker profile enrichment, public score, automatic delivery or
ticket operation belongs to S5.
