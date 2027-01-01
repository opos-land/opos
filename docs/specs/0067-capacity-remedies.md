# Capacity remedies

- Status: Draft
- Domain owner: bookings and programme domain owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#capacity-shortfalls), [Full platform, F7](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [B6](0053-booking-protection-on-programme-changes.md), [B7](0054-room-handover-and-admission.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0213](../adr/0213-confirm-dependent-programme-moves-before-publication.md)

## Goal

A coordinator can resolve a capacity deficit under the terms announced before
sign-up while preserving the physical limit and each person's known status.

## Business rules

**R1.** G04. B6 protection remains the default. Before opening publish allowed remedies,
conditions, compensation and who may decide. Freeze the policy against the
opening. Never add a remedy retroactively. A later rule applies to future offers
only. A validation override cannot waive these protections.

**R2.** Pause bookings and promotions during a deficit. Try a suitable room, agreement
to another run or voluntary withdrawals first. For an announced compensated draw
select exactly the shortfall from eligible guarantees using the published rule.
Preview affected IDs and compensation. Retain the selection for the reviewed
draft. A retry cannot redraw to favour a different outcome.

**R3.** Under announced conditional excess retain guaranteed places within capacity.
Show conditional status and the stated admission conditions separately from
ordered waiting. Never represent a conditional place as guaranteed. Count
companions and actual admissions at the door under B7.

**R4.** Require explicit exception authority, reason, policy, affected holders and
reviewed input. Invalidate the decision on changed inputs or discarded draft.
Commit through P3 with settlements and notices once. Preserve the audit record
and show each affected attendee the resulting status and compensation.

## Shape

### Screens and handoff

Configure the policy on the item before opening. Compare the old and new totals
and impacted holders on the release preview. Confirm the named losses and
consequences in a modal. Show the decision receipt to authorised staff and
the individual outcome in the plan. A public file contains no holder IDs.

### Data and contract

Bind policy snapshot and remedy to occurrence, pool, claim set, capacity
revision and P3 candidate. Keep affected claim IDs, selection evidence, actor,
reason and settlement keys. Use the B4 ledger and durable notice intents.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                     | Authority                     | Result                                                              |
| --------------------------------------------- | ----------------------------- | ------------------------------------------------------------------- |
| PUT `/program-items/{id}/capacity-policy`     | Edition booking configuration | Accept only before opening. Validate published conditions.          |
| POST `/program-release-impacts/{id}/remedies` | Explicit exception authority  | Compute the permitted remedy for the current deficit with a reason. |
| GET `/capacity-decisions/{id}`                | Authorised reviewer           | Return scoped evidence. P3 confirmation applies only that decision. |

### Migration and rollback

Initialise earlier openings to protection only. Preserve existing outcomes
and compensation on rollback. Freeze new exceptions until all affected door
copies and settlement receipts reconcile.

## Tenant isolation and permissions

Require current authority for every affected occurrence and a separate grant
for private evidence downloads. Never expose a draw loser in another holder's view.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [publication.ts](../../e2e/programme/publication.ts), [admission.ts](../../e2e/programme/admission.ts) for
UC-02, UC-12. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/capacity-remedies.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-02 |UC-12 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                                          |
| ----- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F7-01 | TP-09, TP-02 · UC-02 | With 16 guarantees and four waiting, refuse a move to 12 under protection. Preserve every status.                                                          |
| F7-02 | TP-15, TP-09 · UC-12 | Refuse a retroactive policy, missing permission and blank reason. Discard a preview and reject its old decision.                                           |
| F7-03 | TP-15, TP-02 · UC-02 | Under the announced draw compare the four affected IDs before and after release. Verify 12 guaranteed, four waiting and four compensations in the fixture. |
| F7-04 | TP-10, TP-02 · UC-02 | Compare 12 guaranteed, four conditional and four waiting. Never admit a thirteenth person including companions.                                            |
| F7-05 | TP-09 · UC-12        | Retry publication. Verify no second ledger entry or notice and no changes to another occurrence.                                                           |

### Unit and integration acceptance

Race the reviewed draw with a withdrawal and changed room. Verify atomic rollback,
one compensation per displaced holder, no redraw on retry and the capacity
equation after companion admission.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No discretionary displacement outside announced terms. D2 allocates advance preferences.
