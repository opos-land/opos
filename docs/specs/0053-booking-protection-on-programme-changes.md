# Booking protection on programme changes

- Status: Draft
- Domain owner: programme and bookings domain owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#capacity-shortfalls), [MVP 3, B6](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [P6](0041-published-programme-changes-and-handover.md), [B5](0052-pools-and-waiting-lists.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0213](../adr/0213-confirm-dependent-programme-moves-before-publication.md)

## Goal

An organiser can change a booked occurrence without losing a promised place.
A holder can understand their new time, room, priority and settlement.

## Business rules

**R1.** G04. Enable protection alongside the first live OPOS booking. Compare all
guarantees with the destination in the resulting release. Include pending room
capacity changes and the actual seat pools selected for release. Evaluate the
reverse order as well. A later capacity reduction cannot invalidate a published
move. Count a reservation once. Keep waiting separate.

**R2.** While a proposed change leaves a shortfall, pause new bookings and promotions
for the affected occurrence. Preserve all guarantees and queue positions.
Show the deficit and safe alternatives. Block both full and urgent publication.
On discard or correction recalculate every outstanding constraint before resuming.

**R3.** Protect every confirmed place. Choose a suitable room, collect voluntary
withdrawals or agree an alternative occurrence with each affected attendee.
Consent moves the claim once on publication. Never assume consent or duplicate
a benefit. A later cancellation of the replacement cannot restore the old claim.
If the item cannot run require explicit cancellation and notice.

**R4.** A day move rechecks each affected attendee against the actual day. Show
the proposed substitute entitlement and require explicit confirmation before
relying on it. Revalidate schedules, status and capacity under the same lock.
Changing an entitlement for the move does not create another attendee.

**R5.** B11 and G05. Preview inherited defaults separately from explicit overrides
and open items. Switching to free entry closes new reservations and the queue
with notice. Preserve each current holder's priority until the original arrival
deadline. Never refund a token just for changing method. Require explicit
settlement for any lost guarantee under the applicable policy.

## Shape

### Screens and handoff

From the release desk compare proposed and published assignments, aggregate
shortfall and queue impact. Link an authorised holder to their own alternative
and deadline. On publication update item, personal plan, calendar, P6 notices
and door tasks together. Keep the public view independent of holder details.

### Data and contract

Bind the impact review to P3 preview, destination capacity, pool, booking and
entitlement versions. Store attendee-specific consent, decisions and resulting
claim transitions. Invalidate the preview on any changed input. Apply the
selected settlement, public snapshot and delivery intents atomically.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                       | Authority                          | Result                                                                                 |
| ----------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------- |
| POST `/program-release-impacts`                 | Authorised publisher and scheduler | Return dependencies, affected totals and blocking findings for the selected candidate. |
| POST `/reservations/{id}/move-replies`          | Affected attendee under B2         | Record the exact proposal, alternative claim or substitute ticket decision.            |
| POST `/program-release-impacts/{id}/settlement` | Authorised booking coordinator     | Stage the reviewed settlement. P3 confirmation rechecks actual claims and permissions. |

### Migration and rollback

Reconcile existing protected claims, active pools and original deadlines.
Block opening where counts disagree. On rollback pause all capacity-affecting
changes and retain the last committed settlement and release.

## Tenant isolation and permissions

Keep booking control separate from publication and room editing. A scheduler
sees aggregate impact. Limit personal identifiers to authorised case work.
Capacity changes through alternative routes use the same guard.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [publication.ts](../../e2e/programme/publication.ts), [admission.ts](../../e2e/programme/admission.ts), [participation.ts](../../e2e/programme/participation.ts) for
UC-02, UC-12, UC-18, UC-14. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/booking-protection-on-programme-changes.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-02 |UC-12 |UC-18 |UC-14 '
~~~

| Case  | Actors and source           | Observable result                                                                                                                       |
| ----- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| B6-01 | TP-09, TP-02 · UC-02        | Move 16 guarantees and four waiting into 12 places. Both release paths stop. Verify 16 protected and four waiting. Move to a safe room. |
| B6-02 | TP-09, TP-16 · UC-02        | Reduce C from 20 to 12 in a separate draft. Test both publication orders and discard. Neither order may undercut confirmed seats.       |
| B6-03 | TP-02, TP-17 · UC-02        | Agree a split to W-18. Recover only the accepted occurrence. Cancel it and verify neither place returns.                                |
| B6-04 | TP-03, TP-09 · UC-14        | Move Sunday to Monday. Confirm T-A2 for A01. Verify one reservation, a changed calendar and a notice.                                   |
| B6-05 | TP-01, TP-02, TP-09 · UC-12 | Change LIT-114 to free entry. Verify queue closure, no refund and priority until 13:50. Compare the public view at the deadline.        |
| B6-06 | TP-15, TP-09 · UC-18        | Revoke authority after preview. Refuse publication and notices. Restore, review and publish once.                                       |

### Unit and integration acceptance

Race the final seat with a move and a competing reduction. Test both commit
orders, withdrawn consent, revoked publication, stale compensation and a
failure before commit. Assert public version, claims and notices stay aligned.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

F7 supplies exceptional remedies announced before opening. B7 controls physical capacity.
