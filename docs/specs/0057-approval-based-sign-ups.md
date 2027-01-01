# Approval-based sign-ups

- Status: Draft
- Domain owner: bookings domain owner with programme
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#42-seat-ladder-and-allocation-method), [MVP 3, B10](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [B3](0050-reservations-and-withdrawals.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0053](../adr/0053-lock-the-rows-that-carry-a-limit-in-one-fixed-order.md), [0225](../adr/0225-treat-coordinator-approval-as-a-separate-entry-method.md)

## Goal

An attendee can request a place for an activity requiring coordinator approval,
withdraw a pending request and distinguish the decision from a confirmed seat.

## Business rules

**R1.** A08 and UC-23. From MVP 3 every convention can enable coordinator
approval per edition as the sixth independent entry method. The default
remains no sign-up. A format inherits the edition setting and an occurrence
inherits its format. Both can override it with an enabled method. Apply only
one method per occurrence. Do not combine approval with a queue or draw.
Keep explicit overrides and open sign-ups intact on default changes. Use
the B6 impact review for active changes, including pending applications.

**R2.** Verify attendee, authority, entitlement and the published application window.
One current application per attendee and occurrence. Pending consumes no
guarantee, place, active allowance or token. Only the applicant among
attendees sees its status. A pending request grants no admission or waiting
position. Releasing capacity cannot confirm a request automatically.

**R3.** Withdrawal closes a pending request. A reviewer can decline it. A fresh request
during the window gets a new identity and no old decision carries forward.
A decision on a previous attempt cannot affect the new one.

**R4.** Approval rechecks the active method, attendee eligibility, slot conflicts,
limits, available pool, applicable cost and handover through B3. Commit the
decision, exactly one reservation, any debit and the notification intent
together. If confirmation is impossible, show the reason and leave the
current request pending. Never undo a concurrent withdrawal. After
confirmation use normal withdrawal and protection rules.

**R5.** Publish the selection criteria, reviewing role, submission window and
where to check the outcome before accepting applications. List requests by
server receipt order, oldest first. An assigned coordinator may decide them
in any order according to the published criteria. Receipt time conveys no
priority. Record the decision, coordinator and server time against the
application and the published criteria used.

## Shape

### Screens and handoff

In edition settings enable the method, then preview inherited and overridden
occurrences. On the occurrence show the criteria and selected attendee before
submission. Label a pending request separately from a confirmed place. Allow
withdrawal while pending and a fresh application during the window.

In the scoped review table show receipt time and state. Open any pending
application, review the criteria and capacity and decide. Explain why approval
is unavailable when full. Notify the applicant once per decision. Keep pending
applications off the room list. Show only confirmed reservations to authorised
room staff at handover. Never expose applicant details to other applicants.

### Data and contract

Store edition application, occurrence, attendee, method and criteria revision,
state, receipt sequence and time, decision actor and decision time. Link at
most one resulting B3 claim. Keep a single
active attempt and a unique operation record per command.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                      | Authority                    | Result                                                                                                   |
| ---------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| GET `/program-items/{id}/booking-applications` | Assigned booking coordinator | Page only in-scope requests in stable receipt order with the applicable criteria and remaining capacity. |
| GET `/program-items/{id}/my-applications`      | Verified booking controller  | Return only the selected attendee's requests and confirmation status.                                    |
| POST `/program-items/{id}/applications`        | Verified booking controller  | Create or return one current request.                                                                    |
| POST `/booking-applications/{id}/withdrawals`  | Current controller           | Close a pending attempt only.                                                                            |
| POST `/booking-applications/{id}/decisions`    | Assigned booking coordinator | Decline or atomically approve against the expected version and B3 capacity.                              |

### Migration and rollback

Leave the method off in existing editions. Preserve existing methods and
active claims. Open intake only after edition enablement and publication of
the criteria. Disable new requests and decisions on rollback, preserve
committed seats and expose unresolved work to authorised reviewers.

## Tenant isolation and permissions

Revalidate the selected attendee on every personal action and the reviewer's
current scope on every decision. A programme proposal assessor has no automatic
booking authority. Keep another person's application out of filtered totals.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [allocation.ts](../../e2e/programme/allocation.ts) for
UC-23. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/approval-based-sign-ups.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-23 '
~~~

| Case   | Actors and source           | Observable result                                                                                                                                                                                   |
| ------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B10-01 | TP-23 · UC-23               | Apply and inspect pending status from another attendee's session. Verify no reservation or charge.                                                                                                  |
| B10-02 | TP-23, TP-09 · UC-23        | Withdraw and reapply. Decline the second attempt. Deny a stale approval on the first.                                                                                                               |
| B10-03 | TP-23, TP-09 · UC-23        | Approve a new request and retry. Check one confirmed place and one notice after reload.                                                                                                             |
| B10-04 | TP-09, TP-10 · UC-23        | Exhaust capacity or hand over before approval. Refuse confirmation without a partial seat.                                                                                                          |
| B10-05 | TP-09, TP-23 · UC-23        | Enable approval in one edition. Inherit it by format, override one occurrence and reject it in a disabled edition. Confirm existing open sign-ups and explicit choices survive a default change.    |
| B10-06 | TP-23, TP-14, TP-09 · UC-23 | Submit two requests. Verify oldest first, approve the later eligible applicant under the published criteria and keep the first pending. Check actor and time in history after reload.               |
| B10-07 | TP-23, TP-09 · UC-23        | Verify the criteria before applying. Block submission without published criteria. Reject a direct first-come booking and a second active request. Verify no position, allowance use or token debit. |
| B10-08 | TP-14, TP-09, TP-23 · UC-23 | Release a confirmed place. Keep the remaining request pending until the coordinator approves it explicitly. Verify one reservation and one applicable debit.                                        |
| B10-09 | TP-09, TP-15, TP-23 · UC-23 | Revoke review scope in another session. Refuse the stale decision and copied list link. Keep the attendee's pending request intact.                                                                 |

### Unit and integration acceptance

Race approval with withdrawal, a competing last seat, cancellation and repeated
decisions. Verify a refused approval leaves no debit, seat or confirmation notice.
Test equal receipt times with stable ordering, stale method revisions, a
revoked coordinator, wrong-edition decisions and approval of a later request
while an earlier one stays pending. Verify decision actor and time on retry.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No speaker recruitment, scoring committee, custom qualification forms, casting
for specific roles or automatic draw.
