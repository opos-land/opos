# Attendee identity and entitlements

- Status: Draft
- Domain owner: attendee registrations and tickets domain owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#registration-and-booking-access), [MVP 3, B1](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [P1](0036-programme-occurrences-and-draft-editing.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0063](../adr/0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md), [0083](../adr/0083-hold-at-most-one-ticket-in-an-order.md), [0222](../adr/0222-register-the-attendee-per-edition-independently-of-the-buyer.md)

## Goal

One attendee can use several valid tickets or accreditation in an edition.
Two children whose tickets share a buyer keep separate seats and allowances.

## Business rules

**R1.** F01 and A09. Give each attendee one identifier in the edition. Allow no
account, no ticket or neither. An edition can use its own identifier for free
entry, a verified external ticket, a physical badge or accreditation for a
guest, speaker or volunteer. Check identity, eligibility and B2 control
separately. Public reading stays available without registration.

**R2.** F02. An order holds at most one ticket. A second ticket requires another
order. A payment, email match, holder name, account attachment, merchandise
or add-on never creates booking authority. Keep likes and personal schedules
with their account. Use F01 for the unimplemented registration boundary in
[checkout A3](0004-checkout-and-orders.md#open-questions).

**R3.** F05–F08. Tickets supplies validity and eligible days. By default accept any
valid full-edition ticket, including a free one, in ticketed editions. Check
the relevant day on booking, promotion and a move. Require verification for
manual sales and flag mandatory age conditions for staff. Never infer age
from an account or treat an age recommendation as a restriction. Pending
payment grants nothing. End isolated test allocations when test mode ends.

**R4.** F09. On cancellation revoke dependent rights, release dependent places and
waiting positions and close that balance. On transfer revoke the former
holder's rights, release their future places under the announced policy and
carry over only the remaining allowance. Keep spent credits spent. A name
correction changes no rights. Preserve independent evidence and claims.

**R5.** F10. Warn before account deletion about account-only entitlements. Revoke
account control and notices, keep valid ticket-backed places to their normal
deadlines and allow new verification. Linking a verified account or day ticket
preserves the registration, positions and existing debits.

## Shape

### Screens and handoff

At the information desk start with an empty search. Editing a code immediately
clears the previous match, verification and actions. Enter searches only.
Show the matched attendee, evidence, days and next permitted step. Verify
before linking a badge. Cancel or reject a mismatch without changing either
record. Show the effective reason for a refusal to the authorised person.

### Data and contract

Store edition registrations with independent identifiers and scoped links to
verified evidence. Enforce one active attendee per evidence identifier in its
issuing scope. Keep multiple day tickets possible. Record effective periods,
verification, source revision and processed event identifiers. Tickets owns
sale truth. Bookings consumes changes once per event and claim.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                         | Authority                                                    | Result                                                                     |
| --------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| POST `/attendee-lookups`          | Assigned accreditation desk                                  | Search a ticket or badge in the edition without changing verification.     |
| POST `/attendees`                 | Authorised accreditation staff or verified registration flow | Create or return the identified attendee once. Stop on ambiguous evidence. |
| POST `/attendees/{id}/evidence`   | Verified accreditation staff                                 | Link evidence after verification or refuse a conflicting live binding.     |
| GET `/attendees/{id}/eligibility` | Verified desk or B2 controller                               | Return the decision for the selected occurrence, day and current evidence. |

### Migration and rollback

Keep existing purchases, order attachment and scanner semantics. Add day
validity to the tickets contract before enabling day-specific booking. Do
not backfill from names, email or paid orders. Reconcile verified evidence
incrementally and quarantine collisions. For rollback stop new linking and
dependent bookings, preserve existing claims and journal pending ticket events
for replay before reopening.

## Tenant isolation and permissions

Keep evidence private to its purpose. A ticket operator gets no booking list.
A registration confers no staff role, programme grant or right to edit a
booking. Keep test evidence out of live results. Exclude codes from logs.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [admission.ts](../../e2e/programme/admission.ts), [participation.ts](../../e2e/programme/participation.ts), [outcomes.spec.ts](../../e2e/programme/outcomes.spec.ts) for
UC-07, UC-14, U-02. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/attendee-identity-and-entitlements.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-07 |UC-14 |U-02 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                                 |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1-01 | TP-03, TP-17 · UC-07 | Verify two children under one buyer in separate orders. Link two day tickets to A01 and check A02 keeps independent balances.                     |
| B1-02 | TP-17 · U-02         | Try an unknown code and a valid badge. Press Enter. Verify, then type another code and check the old match and all actions immediately disappear. |
| B1-03 | TP-17, TP-04 · UC-07 | Verify external admission, a ticketless guest and a free edition. Link A05 to an account without a second registration or extra allowance.        |
| B1-04 | TP-13, TP-17 · UC-14 | Compare wrong day, pending, manual, valid free and merchandise-only cases. Check the age flag and the end of test mode.                           |
| B1-05 | TP-03, TP-13 · UC-14 | Correct a name, cancel and transfer in separate runs. Compare both holders and the unaffected second ticket. Check remaining credit once.         |
| B1-06 | TP-04, TP-17 · UC-07 | Delete an account with a valid ticket. Verify again without a phone and find the same place until its original deadline.                          |

### Unit and integration acceptance

Test day boundaries and delayed events. Race links of the same ticket to two
attendees. Retry cancellation, transfer and name correction out of order.
Assert that independent claims survive and spent credits never reappear.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

Purchase and payment remain in tickets. B2 handles control. B3–B7 own claims,
settlement and attendance. No cross-edition attendee directory.
