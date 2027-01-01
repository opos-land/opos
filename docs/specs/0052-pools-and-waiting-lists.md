# Pools and waiting lists

- Status: Draft
- Domain owner: bookings domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#seat-pools-and-waiting-lists), [MVP 3, B5](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [B4](0051-active-limits-and-token-balances.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0053](../adr/0053-lock-the-rows-that-carry-a-limit-in-one-fixed-order.md)

## Goal

Attendees see when each pool opens and their current position. A released
place reaches the first still eligible person before room handover.

## Business rules

**R1.** G01–G03. Publish whole-seat allocations, opening instants and places reserved
for the door. Validate the combined guarantee against room capacity. Use one
ordered queue for the occurrence and label phases without a waiting list.
Later pools cannot borrow door places.

**R2.** For first-come sign-ups accept requests in committed receipt order.
Pending [B10 applications](0057-approval-based-sign-ups.md) never enter this
queue or receive automatic promotion. Enforce one live claim across
pools for the attendee and occurrence. A full pool without waiting offers no
queue action. A retry preserves position. Waiting consumes no active allowance.

**R3.** Until B7 handover, recheck current entitlement, eligible day, remaining allowance,
time conflicts and room capacity on promotion. Skip an ineligible candidate
without consuming a seat or token. Refer disputed eligibility for review.
Confirm the first eligible person once. Recalculate positions, notify the
affected attendee and update the plan.

**R4.** Pause promotions during a B6 shortfall. After handover preserve the queue
order for the assigned operator. Online withdrawal ends then. No online queue
priority survives the arrival deadline.

## Shape

### Screens and handoff

Configure phases and waiting availability on the item. Publish an example with
five early, five later and two door places for R-12. Show the next opening
when full. Keep UC-22 configurable separately for all conventions. Display
only the attendee's position and result. Show counts at the desk.

### Data and contract

Bind phases and queue entries to the edition occurrence and method revision.
Use increasing receipt sequence and unique active attendee claims. Record the
promotion source and durable notice keyed by transition. Commit claims, debits,
position changes and notice intent together.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                             | Authority                          | Result                                                         |
| ------------------------------------- | ---------------------------------- | -------------------------------------------------------------- |
| PUT `/program-items/{id}/pools`       | Booking editor                     | Validate the reviewed phase schedule and remaining guarantees. |
| POST `/program-items/{id}/waiting`    | Current B2 authority               | Join the open queue once with a receipt and position.          |
| POST `/waiting/{id}/withdrawals`      | Current controller before handover | Remove this entry once. Recompute the caller's status.         |
| GET `/program-items/{id}/pool-status` | Permitted attendee or staff        | Return personal status or permitted aggregate counts.          |

### Migration and rollback

Preserve existing reservations and receipt order. Require a reviewed allocation
before enabling phases. Rollback freezes joins and promotions without resetting
the queue or releasing protected door places.

## Tenant isolation and permissions

Do not expose another attendee's eligibility reason or queue identity. Promotion
runs in the affected tenant and rechecks the same B1 and B4 facts as B3.
Restrict staff case reads to authorised disputed entries.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [admission.ts](../../e2e/programme/admission.ts), [allocation.ts](../../e2e/programme/allocation.ts), [participation.ts](../../e2e/programme/participation.ts) for
UC-08, UC-22, UC-14. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/pools-and-waiting-lists.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-08 |UC-22 |UC-14 '
~~~

| Case  | Actors and source    | Observable result                                                                                              |
| ----- | -------------------- | -------------------------------------------------------------------------------------------------------------- |
| B5-01 | TP-22, TP-09 · UC-22 | Fill the first pool with no queue. Open the later pool and admit two waiting requests in order.                |
| B5-02 | TP-11, TP-14 · UC-22 | Queue TP-11 first. Release a seat. Verify TP-11's confirmation and TP-14's first position.                     |
| B5-03 | TP-14, TP-03 · UC-08 | Promote T-C then withdraw. Recheck T-A and verify the resulting notification and plan.                         |
| B5-04 | TP-13, TP-03 · UC-14 | Make T-A pending, conflicted or out of allowance in separate runs. Skip without debit. Refer a disputed claim. |
| B5-05 | TP-10, TP-09 · UC-08 | Freeze the queue at handover. Verify door capacity and zero automatic promotion afterwards.                    |

### Unit and integration acceptance

Race simultaneous withdrawals, promotion, new arrivals and handover. Verify
FIFO among eligible receipts, no leapfrogging, unique notifications on retry,
correct balance and no effect from a failed transaction.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

B7 owns physical calls. Ranked draws use D1–D3.
