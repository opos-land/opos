# Room handover and admission

- Status: Draft
- Domain owner: room operations and programme domain owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#room-handover-and-admission), [MVP 3, B7](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [B5](0052-pools-and-waiting-lists.md), [S4](0045-programme-rooms-and-scheduling.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0060](../adr/0060-read-and-draw-qr-codes-in-the-panels-browser.md)

## Goal

One assigned operator takes responsibility for a numbered room list, admits
attendees through a network outage and reconciles the actual occupancy.

## Business rules

**R1.** G06–G08. The head designates responsibility. Within scope a programme
coordinator assigns an operator to room, shift and occurrences. Only the current
operator marks full or reopens. Verify visitor reports first. A sign task for
a different room requires its own authority.

**R2.** At the announced handover freeze online changes and queue order. Exactly one
operator acknowledges the numbered copy. Before acknowledgement a network loss
requires holding disputed places and contacting the coordinator. Afterwards
use that copy manually. Reassignment invalidates old write authority and must
not create a second active list. Reconcile outstanding manual marks first.

**R3.** Count an admission against its existing guarantee once. Available room space
excludes admitted people and unused protected places. Never subtract an admitted
guarantee twice. Count support people against physical capacity even without
a separate booking. An extra player place, kit or autograph needs its own right.

**R4.** Recheck the same attendee after a payment or day dispute. Hold the disputed
place for verification. A person present with a dispute is not absent. Ticket
staff can correct the evidence without changing queue order. Verify a lost
code at the desk. A convention scanner event alone never admits to the room.

**R5.** G09. Show the item arrival deadline on confirmation. Before it call eligible
waiting people in frozen order where announced. Skip absence without consuming
a seat. At the deadline lapse unused guarantees and end online priority.
Use the physical queue only, stop at capacity and expose the outcome to the
attendee. Reconcile paper changes before returning control online.

## Shape

### Screens and handoff

Show assigned shifts and only their items. Acknowledge the exact list version,
show offline instructions and distinguish admissions, disputes and absences.
Use large labelled controls and a visible count. Require confirmation before
irreversible handover. The speaker sees counts. The attendee sees their status.

### Data and contract

Keep edition shift grants, handover version, holder, acknowledgement, ordered
claim references, admission events, companion counts and reconciliation status.
Bind each admission to the occurrence and person. An independent manual mark
has a stable key. Never reuse the ticket scanner's credential as a room grant.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                | Authority                                    | Result                                                                                              |
| ---------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| PUT `/room-shifts/{id}`                  | Responsible coordinator in scope             | Assign or revoke the operator and affected occurrences.                                             |
| POST `/room-lists/{id}/acknowledgements` | Current assigned operator                    | Claim a specific frozen version once. Refuse a competing acknowledgement.                           |
| POST `/room-lists/{id}/entries`          | Active holder                                | Check current phase, eligibility and remaining capacity. Record admission, absence or dispute once. |
| POST `/room-lists/{id}/reconciliation`   | Responsible operator with coordinator review | Import manual outcomes once. Keep conflicting evidence pending.                                     |
| PUT `/program-rooms/{id}/occupancy`      | Assigned operator on shift                   | Mark full or reopen after checking actual capacity.                                                 |

### Migration and rollback

Start with no inferred shifts or admissions. Reconcile existing B5 claims at
cutover. On rollback keep an acknowledged list authoritative until reconciled.
Never make places available from an older online count.

## Tenant isolation and permissions

Return only code or number, status and queue position within assignment.
Restrict the manual copy to the authorised holder and retention period. No
general roster export, unrelated sign rights or shop access. Deny a stale
device after a shift ends even when it knows the list version.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [admission.ts](../../e2e/programme/admission.ts) for
UC-09, UC-28. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/room-handover-and-admission.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-09 |UC-28 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                                     |
| ----- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| B7-01 | TP-09, TP-10 · UC-09 | Lose connectivity before acknowledgement. Hold disputed seats. Reconnect and accept R-12 / 1 once. Lose connectivity again and use the accepted copy. |
| B7-02 | TP-10, TP-11 · UC-09 | Admit a promoted attendee twice. Count once, skip an absent person and include a companion. Stop at capacity.                                         |
| B7-03 | TP-10, TP-13 · UC-09 | Hold a pending payment, verify it in tickets and recheck the same attendee without changing queue order.                                              |
| B7-04 | TP-14, TP-10 · UC-09 | Compare before and at 11:20. Lapse unused guarantees and admit only from the physical queue.                                                          |
| B7-05 | TP-28, TP-15 · UC-28 | Grant W-17, revoke R-12 and refresh the open desk. Verify independent counts, sign actions and denial of old links.                                   |
| B7-06 | TP-09, TP-10 · UC-09 | Reconcile paper entries twice. Preserve disputed rows and prevent online reopening until resolved.                                                    |

### Unit and integration acceptance

Race handover with withdrawal, duplicate acknowledgement and admission of the
last physical person. Test failure before and after acknowledgement, duplicated
manual entries, expired grants, count conservation and closure with pending marks.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No offline convention ticket scanner or unrestricted roster file. B9 consumes verified admissions.
