# Reservations and withdrawals

- Status: Draft
- Domain owner: bookings domain owner with programme
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#42-seat-ladder-and-allocation-method), [MVP 3, B3](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [B2](0049-booking-authority-and-recovery.md), [P5](0040-likes-and-personal-schedule.md), [S4](0045-programme-rooms-and-scheduling.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0053](../adr/0053-lock-the-rows-that-carry-a-limit-in-one-fixed-order.md)

## Goal

An authorised person can reserve or release one place for the selected attendee
and see the result in the schedule even without a like or an OPOS ticket sale.

## Business rules

**R1.** A08. Enable methods per edition. Start with no sign-up. A format can override
the edition default and an occurrence can override its format. Require an
enabled method. Keep explicit overrides and open sign-ups intact on default
changes. Preview inherited changes before confirmation and publish through P3.

**R2.** Free entry shows where to queue. External sign-up shows provider, opening time
and instructions. A click creates no OPOS reservation. First come uses server
receipt order. From MVP 3 [B10](0057-approval-based-sign-ups.md) adds an
independently enabled coordinator approval method. Only a successful approval
can create a reservation for that method. Reject direct first-come requests
for such an occurrence. D1 adds lottery and ranked preferences in MVP 4.

**R3.** A09 and G01. Check the selected attendee, B2 authority, current B1 entitlement,
active method, sale mode, open pool, slot, limits and remaining places together.
Allow one active claim per attendee and occurrence. Refuse overlapping confirmed
items. Waiting is a separate outcome under B5. Do not silently book a repeat.

**R4.** Serialise receipt and reservation creation. Commit the claim, applicable debit
and notification intent together. Replaying a successful operation never
debits again. An old request replay after withdrawal cannot recreate a seat.

**R5.** Withdrawal rechecks control, releases exactly the current claim and applies
the announced settlement. A handover of access preserves the claim. At the B7
cutoff freeze online changes including desk bookings. Keep attendee bookings
and the account's likes independent. Include confirmed places in the plan and
calendar. Never publish another person's status.

## Shape

### Screens and handoff

From an occurrence or verified desk context show attendee, evidence, start,
cost, pool, status and arrival deadline. Review the selected person before
confirmation or withdrawal. A failed action refreshes availability and explains
the next permitted step. A no-phone attendee can use the authorised desk.

### Data and contract

Edition claims reference attendee, occurrence and entitlement. Enforce one
active claim per pair and a unique operation key per actor and action. Keep
the receipt sequence, policy revision, status and transitions. Use one capacity
calculation for the portal, desk, B5 and B7.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                               | Authority                          | Result                                                                    |
| --------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------- |
| GET `/program-items/{id}/entry`         | Verified controller or scoped desk | Return effective method, deadline and only the selected attendee's claim. |
| POST `/program-items/{id}/reservations` | B2 authority                       | Commit a valid claim once or return a reason and available alternatives.  |
| POST `/reservations/{id}/withdrawals`   | Current controller before handover | Release once, return settlement and trigger the applicable queue check.   |

### Migration and rollback

Keep existing free and external entry and P5 likes. Infer no reservation from
sales. Open live bookings only with B6 and applicable limits, pools and door
controls in place. Roll back by freezing new writes, preserving confirmations
and supplying the current list to the responsible operator.

## Tenant isolation and permissions

Revalidate the selected attendee on every action. Desk authority is limited
to the verified context. Speakers get counts and no roster. Reject direct
access by a buyer without control. Separate test pools from live allocations.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [admission.ts](../../e2e/programme/admission.ts), [publication.ts](../../e2e/programme/publication.ts), [participation.ts](../../e2e/programme/participation.ts) for
UC-20, UC-07, UC-03, UC-14. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/reservations-and-withdrawals.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-20 |UC-07 |UC-03 |UC-14 '
~~~

| Case  | Actors and source    | Observable result                                                                                                         |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| B3-01 | TP-11, TP-14 · UC-20 | Compete for one place, retry the winner and compare the two private receipts after reload.                                |
| B3-02 | TP-03, TP-04 · UC-07 | Reserve for the verified child. Hand control over and check the same seat. Refuse a stale withdrawal.                     |
| B3-03 | TP-17 · UC-07        | Reserve at the desk by badge without a phone or account. Repeat the request and verify one claim.                         |
| B3-04 | TP-02, TP-11 · UC-03 | Book without liking. Check plan and calendar. Add and remove a like without changing the booking.                         |
| B3-05 | TP-13, TP-11 · UC-14 | Invalidate the sole ticket before confirmation. Deny a stale request. Test the external provider and free-entry controls. |
| B3-06 | TP-09, TP-10 · UC-20 | Hand over between preview and withdrawal. Reject the online action and retain the numbered list.                          |

### Unit and integration acceptance

Race the final place from two real connections in both orders. Assert one
winner, one debit, one confirmed claim and no negative availability. Race
withdrawal against handover. Verify failure between debit and claim rolls back.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No purchase, payment, physical admission, guaranteed promotion or automatic draw.
