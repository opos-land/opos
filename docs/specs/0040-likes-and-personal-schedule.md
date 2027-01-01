# Likes and personal schedule

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 1, P5](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
- Depends on: [P4, Public programme and item detail](0039-public-programme-and-item-detail.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md), [0207](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md), [0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md), [0214](../adr/0214-check-public-programme-versions-while-visible.md) and [0215](../adr/0215-keep-existing-likes-and-refuse-new-ones-after-cancellation.md)

## Goal

A signed-in attendee can like an occurrence, find it again in their personal schedule,
compare overlapping choices and follow a move or cancellation. Removing a like takes
the item out of the MVP 1 plan. A visitor can still browse the entire public programme.

P5 delivers the personal schedule step of the [MVP flow](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow).
Use the [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline),
the [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
and P1–P4 visibility rules. The proposed portal and read model below are for team review.

## Business rules

### One choice per account and occurrence

**R1 · A02, A09, C01, C02.** A like belongs to the signed-in account and one occurrence
in one edition. A ticket, membership, attendee registration or programme grant is unnecessary.
A team member can use their own plan. Having an order, delegated booking access or a
different person's ticket never selects that person's plan. A visitor sees no personal
controls. Only the aggregate count is public, including to speakers, heads and orgs.

**R2 · B02, B03, B08.** Identify the occurrence by its P1 UUID and parent scope. A move,
title correction, re-import or release leaves the like attached. A repeat gets none of
the original likes. Equal titles and public codes in different scopes do not merge.
Concurrent additions by the same account count once. Removing the like affects only that
account. Render the same state on list, detail and schedule after reload.

| State                                                      | Add a like                                                                       | Existing like and withdrawal                                                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Eligible published occurrence before or during the edition | Allow, including before the edition starts. The edition end controls the cutoff. | Show once in the plan. Allow removal.                                                                                                 |
| Edition at or after its end                                | Refuse a new like at the exact end instant.                                      | Retain while public. Allow removal after the end.                                                                                     |
| Published cancellation                                     | Refuse first and repeat additions, including after withdrawal.                   | Keep the existing like, cancelled status and link. Permit removal. Exclude from active conflicts.                                     |
| Hidden edition or occurrence                               | Refuse without revealing the item.                                               | Exclude it from reads. Preserve the private row. Honour withdrawal of an existing own like under P1 without revealing hidden content. |
| Suspended tenant                                           | Refuse under the tenant boundary.                                                | Exclude from the schedule. Retain the row subject to existing deletion rules. Recheck visibility on resumption.                       |
| Draft-only occurrence or protected preview                 | No live action.                                                                  | Never derive a real plan from a draft.                                                                                                |

Apply [ADR 0215](../adr/0215-keep-existing-likes-and-refuse-new-ones-after-cancellation.md)
from the instant cancellation commits. The list, detail and schedule offer only withdrawal
to the existing owner. Explain that the like cannot be added back. Cancelling the modal
keeps the like. Confirming removes it and reduces the public count once. Preserve the
public item link even when the occurrence leaves the plan. The edition cutoff
still applies. A release never removes a like to resolve a conflict. Removing an account
deletes its own likes under the existing cascade and leaves the occurrence and other
accounts' choices intact.

**R3 · A08, C03, C08.** A like expresses interest. It grants no place, priority, admission,
waiting position, rating or reminder. Neither action joins or leaves an external event.
MVP 1 shows no booking control, rating, comment or average. A P6 reminder requires an
explicit choice. With P6, withdrawing the like clears its associated optional reminder.
Liking the item again cannot silently restore that choice. Preserve independent reasons
for delivery. From MVP 3 a confirmed place keeps an occurrence in the plan and calendar
after the like is removed. Count the occurrence once and distinguish the two states.

### Reading the schedule

**R4 · C01, C02.** Show the account's eligible likes across conventions in chronological
order by actual start, then title and ID. Identify the convention, edition and local date
on each entry. Display times in that convention's time zone, including for online items.
Keep the item's language separate from the interface language. Within an edition offer
all items and the personal subset using the same P4 controls and occurrence links.
Preserve the originating view, filters, position and focus through detail and return.

**R5 · C01, C02.** Compare all active planned occurrences before filtering. Two intervals
overlap when each starts before the other ends. Compare instants, including different
time zones, runs crossing midnight and repeated local times. Touching endpoints are safe.
Keep both items and flag each conflict in text. Identify the other run and offer a way
to reach it even if a filter hides it. Recompute after a like, withdrawal, published
move, cancellation or visibility change. Exclude cancelled and hidden runs from conflicts.
Never remove a choice, infer travel time or choose a preferred run automatically.

**R6 · B05, B08, C05.** Use the [P3 public effect](0038-programme-releases.md#public-effect-and-history)
and [P4 refresh rules](0039-public-programme-and-item-detail.md#checking-for-changes).
Show the latest published day, time, building and room, the previous slot and affected
access instructions, and the occurrence's own change time. Remove obsolete directions.
Mark changed items through the edition end. A cancellation keeps the original link,
last slot, withdrawal action and access to the configured organiser contact. A draft
or an unrelated release cannot change a plan entry's published time of change.

When returning to the tab, reconnecting or refreshing manually, also reconcile the
account's own choices. A public release number cannot establish that another device
has not changed a like. Keep a last successful refresh time and distinguish an unavailable
schedule from an empty one. Never claim an offline write succeeded. Discard old responses
after a new action, account change or loss of visibility.

### Worked example

Use [UC-03](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-03--a-like-is-independent-of-a-booking)
and [UC-01](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-01--publish-only-the-urgent-move)
in A/E1. TP-02 already likes W-17, Saturday at 14:00 in A. P-02 overlaps it.

| Step                                                 | Observable outcome                                                                                                                                   |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| TP-02 likes P-02 from the filtered list and reloads. | Both rows remain. Both show a conflict. P-02's public count increases by one. No reminder is enabled.                                                |
| TP-09 saves a move of W-17 to 14:30 in C.            | The original link and plan still show v3 at 14:00 in A.                                                                                              |
| TP-09 publishes the move in v4.                      | The same W-17 now shows the two slots and current directions. Recalculate conflicts from the actual intervals. A pending P-02 title remains private. |
| TP-09 cancels W-17.                                  | The plan shows its cancellation. The pair no longer conflicts. The original link remains usable.                                                     |
| TP-02 removes the existing W-17 like.                | Only P-02 remains in this MVP 1 plan, including after reload. TP-03's independent W-17 like is unchanged.                                            |

## Shape

### Portal

Use the [portal routes](../../apps/portal/src/app/router.tsx)
and the account section. The proposed private route is `/account/schedule`. Require the
session and link it from the account and the enabled programme. Register an unlisted,
generic head in the [server routes](../../apps/portal/src/server/routes.ts). The server
never reads a personal schedule for metadata. No new top-level tenant slug reservation
is needed. Opening a shared schedule URL shows only the current account's own plan.

| Surface                       | Behaviour                                                                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P4 programme and detail       | Show the current account's action and aggregate count separately. Use the same state and eligibility in both views. Keep the row link and like button independently operable. |
| Edition programme             | Switch between the full list and the signed-in account's selection without losing P4 filters. Distinguish an empty selection from no matching results.                        |
| Personal schedule             | Use a chronological table with occurrence links, convention and edition context, change indicators, conflict links and removal. Provide a way back to the public programme.   |
| Empty or unavailable schedule | Explain how to add the first item, clear a filter or retry a failed read as appropriate. Do not imply that missing access deleted a like.                                     |

Use shared UI, page titles, English Lingui messages and Polish translations. Give each
button an accessible name including the run and its action. Show the pending state only
on the affected item. After success update all affected views, notify the user and
announce the result without moving focus unnecessarily. Reconcile the aggregate count
with the server. An ordinary reversible action needs no confirmation. If the removal
cannot be reversed, follow [ADR 0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md)
and identify the affected choice and consequences before removal. If a row disappears,
focus the next row, then the previous one, then the empty-state action. Preserve scroll
and filter state. Allow recovery from errors with a keyboard and at 360 px.

### API and persistence

Retain the [engagement contract](../../packages/contract/src/engagement.ts) and
[account schedule](../../packages/contract/src/me.ts). Like operations below use
`X-Tenant-Slug` and the path `/editions/{editionId}/program-items/{programItemId}/like`.
Use the current session on all three operations. Accept no caller-supplied account ID.

| Operation          | Scope                                                             | Result                                                                                                                                                          |
| ------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PUT like           | Authenticated account in the tenant context, no membership needed | Return 204 after ensuring one eligible like. Check publication, occurrence, cancellation policy and the edition end on the server.                              |
| DELETE like        | Same tenant context and own like only                             | Return 204 on removal and for an already absent like on a visible occurrence. For a hidden item allow removal of an existing own like but return 404 if absent. |
| GET `/me/schedule` | Account route across tenants                                      | Preserve the ordered array of the session's likes and existing fields. Exclude hidden rows and suspended tenants. Return an empty array for an empty schedule.  |

Reject unauthenticated requests with 401. Keep tenant suspension enforcement and return
404 for unknown or mismatched parents, foreign items and new likes on hidden items.
At `edition.endsAt <= statement_timestamp()` refuse a new PUT with 409
`like.edition-ended`. The item end alone does not close likes. Recheck the relevant
state in the write transaction. Before the cutoff, a PUT for a visible cancelled item
with no existing own like returns 409 `like.item-cancelled`. An identical PUT for a
like that still exists returns 204 without a write. After withdrawal even a delayed
retry cannot recreate the like. Serialise with P3 cancellation and refresh the affected
views on refusal. Never let a stale page bypass the cutoff or a visibility
change. A refusal must leave the count and account state consistent.

Use [the existing likes table](../../packages/db/src/schema/program-item-likes.ts).
Keep the tenant, item and account unique key, account index, composite item foreign key
and deletion cascades. No second plan table, copied draft, account lookup by email or
rebuild from tickets. Serialise tenant writes with P1–P3. Insert once on conflict and
delete by item and session account. Preserve the existing like on a move and never
create a second association through a retry. A lost response requires reconciliation
before another action. Never blindly replay a toggle or an older intent after a later
successful action.

### Schedule projection and refresh

Keep the existing account read bound to the session. Preserve the item UUID, title,
start, end, edition and tenant slugs and names, and tenant time zone. Use the scopes
and IDs from that read to resolve the current P4 public summaries once per represented
edition. Use the public edition ID for the scoped write. Join by parent and occurrence
ID. Never fetch one detail per row. Add the previous slot, access changes and cancellation
state to the permitted public summary where needed. Keep all personal flags out of P4
responses and the public version indicator.

For the rebuilt portal, require P4 public eligibility in addition to the account read.
Preserve P1's existing API visibility for migrated data separately. Never let the legacy
response alone expose an unopened programme through the new portal. Resolve all entries
of an edition at one release. If an edition becomes unavailable remove its entries from
the rendered plan without deleting likes. If a read fails transiently, explain incomplete
results and avoid presenting a partial comparison as conflict-free.

Share P4 validation per represented edition across open views in the tab. A move refreshes
affected summaries, preserves the original item and recomputes conflicts. A like changes
the private selection and public count without advancing the release. Invalidate the
account query after a write and reconcile other tabs without sharing personal data.
Clear the plan, like state and pending responses on sign-out or account switch.

## Tenant isolation and permissions

Follow [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and invariants 4 and 8.
Retain `@InTenant()` on [engagement writes](../../apps/api/src/modules/engagement/engagement.controller.ts)
and the [tenant repository](../../apps/api/src/modules/engagement/engagement.repository.ts).
Use the tenant transaction and forced RLS. Check the occurrence through its edition.
A reader, editor, speaker, partner, head or admin cannot inspect another user's likes.
Do not place account identifiers, liker lists or plan contents in public DTOs, link
previews, logs or shared caches.

The only cross-tenant read is [GlobalDbService.ownSchedule](../../apps/api/src/common/database/global-db.service.ts).
Its bound is the session's account, published editions, P1-eligible items and unsuspended
tenants. Reuse P1's visibility check and [verified column grants](../../packages/db/src/verify.ts).
No global draft, history, speaker contact or tenant write access. Keep personalised
responses private and out of shared caches. The portal talks only to the API.

### Migration, opening and rollback

Follow the [feature checklist](../ARCHITECTURE.md#adding-a-feature). Compare the same
liked UUIDs, counts and schedule order before and after deployment. Rehearse a visible
legacy occurrence, a hidden one with a like, version 1, an independent repeat, an urgent
move and cancellation. Verify that withdrawal, suspension and account deletion still work.
Preserve P1 compatibility routes and the P3 history. Extend the [seed](../../packages/db/src/seed.ts)
with deterministic examples in two editions and a second tenant. Run it twice without
changing counts. Keep timing and concurrency fixtures isolated.

Follow [P1 rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout).
After P5, invited testers can exercise likes and schedules against isolated sample data.
An invitation opens no live programme and real accounts gain no sample likes. Keep P4
preview read-only. Complete the P6 rehearsal and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
before opening publicly. A pause closes affected entries and writes, clears private
views and preserves earlier stages. Verify the last safe read, withdrawal and existing
like counts before resuming. Never replay actions on reopening.

## Tests

### Playwright acceptance

[UC-03 and UC-01](../../e2e/programme/publication.ts) rehearse the personal choice,
overlap and original link across seven conventions, two modes and desktop and touch
phone viewports. [UC-18](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-18--reach-people-after-a-move)
adds the handover to P6. Apply the [additional checks](../briefs/0004-programme-across-convention-scales/use-cases.md#handover-checks)
for focus, repeat occurrences and reminders. A prototype role switch does not establish
account isolation or durable writes.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(01|03) '
~~~

Write product tests first in `e2e/specs/programme-schedule.spec.ts`. Use the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas)
in separate sessions. Name tests with the accepted spec, case and observable result.
Cover desktop and `@mobile` in English and Polish. Assert the visible outcome and reload.
Use a controlled clock for boundaries and separate actors for publishing and receiving.

| Case  | Actors and source           | Observable result                                                                                                                                                                                                                                           |
| ----- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P5-01 | TP-01, TP-02 · UC-03        | Browse anonymously. Check aggregate counts, no personal actions and no private schedule. Sign in without a ticket or team role and open an empty plan.                                                                                                      |
| P5-02 | TP-02 · UC-03, QA-03        | Like P-02 by keyboard from filtered results. Check notification, focus, count and action in details. Reload and verify exactly one row. Remove it from detail and check the list again.                                                                     |
| P5-03 | TP-02 · UC-03               | Like from detail, switch to the personal subset and back, then remove the last choice in the plan. Check empty-state guidance and a reachable action.                                                                                                       |
| P5-04 | TP-02, TP-03 · UC-03        | Two accounts like the same occurrence. Check the count with a visitor. Remove one like and confirm the second plan is unchanged.                                                                                                                            |
| P5-05 | TP-02 · UC-03               | Like W-17 and P-02. Keep and identify both conflicts after reload. Hide one with a filter, follow the other link and restore the original query and focus.                                                                                                  |
| P5-06 | TP-02 · UC-03               | Compare simultaneous W-19 and W-20, touching slots, a run crossing midnight and an online item. Check time zone, distinct occurrence links and exact conflict boundaries.                                                                                   |
| P5-07 | TP-02, TP-12 · UC-03        | Use two editions and another tenant with matching labels and different zones. Order by instant, mark actual overlaps and keep filters and removal scoped to the intended occurrence.                                                                        |
| P5-08 | TP-02, TP-09 · UC-01        | Follow the worked example through v4. A draft changes nothing. The original link shows both slots after publication. Check the updated conflict, directions and unchanged count.                                                                            |
| P5-09 | TP-02, TP-09 · UC-01        | Re-import, retitle and duplicate a liked item. Verify W-17 remains liked once and W-18 starts independently. A later P-02 release leaves the W-17 change time intact.                                                                                       |
| P5-10 | TP-02, TP-09 · UC-01        | Cancel a liked run. Keep the link, contact and existing choice, remove the overlap and let the owner withdraw. Confirm the repeat and a second account are unchanged.                                                                                       |
| P5-11 | TP-02, TP-03 · UC-01        | After publication refuse a first like on a cancelled item. For an existing like dismiss and then confirm irreversible withdrawal. Neither list nor detail offers a new like. Reject a stale request and verify the link, count and both plans after reload. |
| P5-12 | TP-02 · UC-03               | Like before the edition, after a run ends and immediately before the edition ends. At the exact edition end deny a new like. Retain the old row and allow confirmed removal.                                                                                |
| P5-13 | TP-09, TP-02 · P1-10        | Check visible and hidden migrated likes. Publish v1 and hide the edition. Verify exclusion and authorised withdrawal without exposing the hidden item. Restore visibility without recreating a removed like.                                                |
| P5-14 | TP-02, TP-12 · UC-03        | Reuse an ID under a wrong parent. Check refusal and no count change. An account with a grant elsewhere still sees only its own choices.                                                                                                                     |
| P5-15 | TP-02 · UC-03               | Double-press, lose a response and reload. Reconcile one association and one count. Withdraw in another tab and return. A late response cannot restore the removed choice.                                                                                   |
| P5-16 | TP-02, TP-03 · UC-03        | Sign out while a request is pending, then sign in as another account. Check the plan, browser Back, public page head and shared URL for private data from the prior session.                                                                                |
| P5-17 | TP-02, TP-09 · UC-01, UC-18 | Stay on the plan through an urgent release. Check the visible-page refresh, failure warning, retry and return from a hidden tab. Observe a published move without enabling a reminder.                                                                      |
| P5-18 | TP-02 · UC-03, QA-28        | Check no booking, rating, average or implicit reminder. With P6, opt in explicitly, remove the like, then like again. Verify the optional reminder stays off.                                                                                               |
| P5-19 | TP-02, TP-15 · P1-12        | Exercise the closed pilot. Verify separation of sample and real data, deny writes from organiser preview, pause and reopen without a duplicate like.                                                                                                        |
| P5-20 | TP-02 · UC-03, C06          | At 360 px and with keyboard and zoom, like a repeat, locate a conflict, follow a move, return and remove a row. Check visible focus, announcements, target sizes and the next reachable action.                                                             |

### Unit and integration acceptance

| Area                   | Evidence required                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule rules         | Cover R1–R6, overlapping and nested intervals across days and time zones, daylight saving transitions, equal titles, filtered rows, cancellations, repeat identities and release ordering.                                                                                                                                              |
| Contract and access    | Extend [engagement tests](../../apps/api/test/engagement.test.ts), [public reads](../../apps/api/test/public.test.ts) and [route needs](../../apps/api/test/route-needs.ts). Check authentication, invalid parents, hidden withdrawal with and without a like, suspension, exact cutoff, count privacy and rejected actor substitution. |
| Database               | Verify forced RLS, unique key, composite references, exact global grants, repeated seed, account and edition deletion, and that hidden likes survive migration without becoming visible.                                                                                                                                                |
| Concurrency            | Extend [write races](../../apps/api/test/write-races.ts). Race two additions, removal against addition, publication, cancellation, deletion, edition hiding and a cutoff reached while waiting. Verify committed state, no duplicates and no phantom success on failure.                                                                |
| Published cancellation | Race PUT with P3 in both orders. Preserve a committed like, accept an unchanged retry before cutoff and reject new inserts after cancellation. Repeat DELETE and delayed PUT after removal. Verify the count, other owners, hidden items and the exact edition cutoff.                                                                  |
| Portal                 | Cover focus after removal, translations, private cache eviction, account switching, unlisted route and [head parity](../../apps/portal/src/server/routes.router.test.ts). Measure a dense schedule, multiple conventions and the number of edition reads.                                                                               |
| Delivery               | Rehearse a real or anonymised programme with a pilot organiser. Time the urgent move through the personal schedule and, with P6, the handover at the old room against the five-minute pilot check. Record actual results.                                                                                                               |

Run API and full-stack E2E separately. Apply [C06](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
in CI and before each pilot. Verify independent completion with a regular screen reader
user. Check NVDA on Windows, VoiceOver on iOS and TalkBack on Android and record findings
separately. A blocking barrier pauses the pilot.

## Out of scope

[P6](0041-published-programme-changes-and-handover.md) owns change lists, reminder
choices and delivery, copies and external handover.
Ratings and comments, registration and ticket authority, reservations, waiting lists
and delegated booking control are outside P5. Keep account likes independent as those
workflows arrive. No public personal schedule or list of people who liked an occurrence.
