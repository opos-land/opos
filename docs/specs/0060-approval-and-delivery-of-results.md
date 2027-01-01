# Approval and delivery of results

- Status: Draft
- Domain owner: bookings domain owner with programme
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#ranked-choices-and-draws), [MVP 4, D3](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-4)
- Depends on: [D2](0059-allocation-and-tie-resolution.md), [B6](0053-booking-protection-on-programme-changes.md), [B7](0054-room-handover-and-admission.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0053](../adr/0053-lock-the-rows-that-carry-a-limit-in-one-fixed-order.md)

## Goal

A coordinator approves one result. Each player learns their own outcome and
the team can resolve a game below its minimum without rerunning the whole draw.

## Business rules

**R1.** H09. Present occupied and empty places, distinct recipients, first choices
and shortfalls to the coordinator. Recheck the frozen calculation, applicable
capacity, eligibility and current claims before approval. Refuse stale approval
and identify the affected work. Preserve frozen evidence.

**R2.** Commit one approval, active claims, debits, priority effects and notice intents
atomically. Record approver, server instant and result version. Update binary
priority once per eligible entrant after approval. An eligible entrant who wins no place gains priority.
A win clears it. Withdrawal or replay cannot award priority again.

**R3.** Show each player their own ordered choices, result and a reason per miss
without identifying another entrant. Document corrections separately and
notify affected attendees. A return promotes only an eligible replacement
for that game under B5. Recheck each award against the actual game day after
a ticket event. Never rerun to include latecomers.

**R4.** H10. Agree a minimum and decision deadline with the speaker. If below minimum
show a conditional game and recruit from available places including walk-ins.
By the deadline confirm or cancel explicitly. On cancellation restore the
applicable allowance once, offer available alternatives, notify those affected
and exclude the game from later rounds. Preserve the original replay.

**R5.** Closing the edition ends active allocation. Preserve authorised read-only
evidence during roster retention. A dispute handler can inspect only the
individual list authorised for the case. Keep a game below minimum distinct
from F7 conditional overbooking.

## Shape

### Screens and handoff

Show the coordinator a final approval comparison and irreversible confirmation.
Present personal results in the verified attendee view and plan. Show the
conditional label and decision deadline. Provide a case-specific link for
disputes. Relate any correction to its earlier result.

### Data and contract

Store approval per round, active award to B3 claim, priority transition per
entrant, minimum decision, notice intent and correction history in the edition.
Key settlement by award and transition. Preserve a separate immutable replay.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                | Authority                | Result                                                              |
| ---------------------------------------- | ------------------------ | ------------------------------------------------------------------- |
| POST `/allocation-results/{id}/approval` | Assigned approver        | Validate the reviewed result and apply it once.                     |
| GET `/allocation-rounds/{id}/my-result`  | B2 controller            | Show only the selected attendee's reasons and current award status. |
| POST `/allocation-games/{id}/decision`   | Responsible coordinator  | Confirm or cancel a conditional game against the reviewed count.    |
| GET `/allocation-disputes/{caseId}/list` | Assigned dispute handler | Return only the bound list within its retention window.             |

### Migration and rollback

Reconcile existing commitments before opening approval. Never replay a
historical experiment into live claims. On rollback stop decisions, retain
committed award IDs and reconcile outstanding delivery without re-awarding.

## Tenant isolation and permissions

Separate aggregate, personal and dispute projections. A speaker may agree
the minimum without reading lists. Recheck grants after closure. Keep approval
records out of the roster and public exports.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [allocation.ts](../../e2e/programme/allocation.ts), [admission.ts](../../e2e/programme/admission.ts), [participation.ts](../../e2e/programme/participation.ts) for
UC-11, UC-08, UC-20, UC-14. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/approval-and-delivery-of-results.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-11 |UC-08 |UC-20 |UC-14 '
~~~

| Case  | Actors and source           | Observable result                                                                                                                   |
| ----- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| D3-01 | TP-09, TP-11 · UC-11        | Approve twice. Check one award per winning choice, one priority update and personal reasons for every miss.                         |
| D3-02 | TP-11, TP-14 · UC-11        | Compare distinct results and an unauthorised list link. Carry a prior eligible loss to the next tie and reset after a win.          |
| D3-03 | TP-09, TP-10 · UC-11        | Recruit RPG-206 to four and confirm. Separately cancel below minimum, restore allowance and check alternatives and later exclusion. |
| D3-04 | TP-11, TP-13 · UC-14        | Restrict T-D after approval. Remove only the ineligible game and refuse a double return. Replay stays identical.                    |
| D3-05 | TP-09, TP-14 · UC-08, UC-20 | Return a place during contention. Promote one eligible successor for that game only. Reconcile the door copy.                       |
| D3-06 | TP-15 · UC-11               | Inspect L02 alone after closure with a case grant. Refuse after roster expiry.                                                      |

### Unit and integration acceptance

Race approval and cancellation with retries. Verify exact debit and priority
counts, failed delivery recovery, per-game revalidation, unchanged replay and
restoration exactly once. Test a deadline with and without enough walk-ins.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No direct issue of tickets or silent recalculation. F8 supplies alternative priorities.
