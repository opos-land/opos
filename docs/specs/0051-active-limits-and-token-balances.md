# Active limits and token balances

- Status: Draft
- Domain owner: bookings domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#eligibility-and-changes), [MVP 3, B4](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [B3](0050-reservations-and-withdrawals.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0053](../adr/0053-lock-the-rows-that-carry-a-limit-in-one-fixed-order.md)

## Goal

An attendee sees which allowance a booking consumes, when an active slot becomes
available and whether a withdrawal restores a token.

## Business rules

**R1.** F11 and F12. Scope limits to the attendee in this edition. Separate rolling
active limits, single-use rights, spendable balances and D1 award caps. A
speaker discount is independent. A second ticket, account link, guardian or
controller cannot duplicate an allowance.

**R2.** A confirmed booking consumes its configured active allowance once. Waiting
consumes none. Withdrawal or reaching the current item end frees the active
slot. An ending item never credits spent tokens. Use the published time after
a move. Evaluate the live count even if background processing is late.

**R3.** Publish cost and cutoff before spending. Before the cutoff a voluntary
withdrawal returns the eligible debit. At or after it the place is released
without a token refund. A single-use right cannot be redeemed twice. A method
change needs its own B6 settlement. Show the consequence before confirmation.

**R4.** Close a cancelled entitlement's balance. Under F09 a transfer carries only the
remaining allowance. Never recreate spent credit or let the old controller refund
it. A name correction or passing booking control changes no balance.

## Shape

### Screens and handoff

Show available and consumed amounts by kind for the selected attendee. Preview
the effect on the occurrence and withdrawal page. After each action show the
new balance and the next release time where applicable. Keep the sample one-to-two
limit and two-token example configurable on every convention.

### Data and contract

Keep edition allowance policies and an append-only ledger keyed by attendee,
entitlement, claim, operation and reason. Link reversals to the original debit.
Derive active counts from current claims. Use whole units and reject overspend.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                             | Authority                     | Result                                                                  |
| ------------------------------------- | ----------------------------- | ----------------------------------------------------------------------- |
| GET `/attendees/{id}/allowances`      | Verified B2 controller        | Show only this person's balances, active claims and cutoffs.            |
| PUT `/booking-allowances/{policyId}`  | Edition booking configuration | Validate limits and cutoff before activation. Preserve committed terms. |
| POST `/reservations/{id}/withdrawals` | B3 controller                 | Return the actual debit and reversal outcome in the same transaction.   |

### Migration and rollback

Reconcile existing claims against approved policy, preserving spent units.
Stop if original debits cannot be verified. On rollback pause new spends,
retain the ledger and reconcile prior operations before resuming.

## Tenant isolation and permissions

The browser cannot submit a balance, refund amount or effective clock. Require
current authority and the correct entitlement on each transition. Do not let
a delegate inspect the previous holder's ledger.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [admission.ts](../../e2e/programme/admission.ts), [allocation.ts](../../e2e/programme/allocation.ts), [participation.ts](../../e2e/programme/participation.ts) for
UC-17, UC-21, UC-07, UC-14. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/active-limits-and-token-balances.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-17 |UC-21 |UC-07 |UC-14 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                |
| ----- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| B4-01 | TP-21 · UC-21        | Start with one active place, open the later pool and take a second. Refuse a third until the first ends. Retry at the exact end. |
| B4-02 | TP-03 · UC-17        | Spend one of two tokens. Withdraw before 13:00 then repeat at 13:00. Check two then one remaining.                               |
| B4-03 | TP-03, TP-04 · UC-07 | Spend for A02 and hand over control. A01's balance stays unchanged.                                                              |
| B4-04 | TP-11, TP-13 · UC-14 | Transfer after spending. Inspect the remaining allowance and deny a refund by the former holder.                                 |
| B4-05 | TP-14 · UC-17        | Wait without consuming an active slot. Redeem a single-use right twice and verify a single success.                              |

### Unit and integration acceptance

Test exact boundaries and competing final spends, withdrawal versus item end,
transfer during promotion and duplicate settlement. Sum the ledger independently
and assert no unrelated attendee or edition changes.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

D1 sets advance limits. B6 and F7 control settlement for organiser changes.
