# Delegation and online guardians

- Status: Draft
- Domain owner: attendee registrations and bookings domain owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#booking-access-and-delegation), [Full platform, F6](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [B2](0049-booking-authority-and-recovery.md), [B3](0050-reservations-and-withdrawals.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0063](../adr/0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md), [0226](../adr/0226-verify-guardians-for-one-attendee-and-edition.md)

## Goal

A verified guardian or a chosen delegate can act for one attendee online.
The attendee can inspect and revoke access without losing a confirmed place.

## Business rules

**R1.** F03 and F04. Preserve B2 verification at accreditation from MVP 3.
The child needs no account. Online management on the full platform requires
a verified guardian account and independent verification of the relationship.
A declaration, shared order, address, surname or ticket alone is insufficient.
Apply [0226](../adr/0226-verify-guardians-for-one-attendee-and-edition.md).

**R2.** A verified attendee can grant another person explicit booking access for
that attendee. Show who can act, scope and history. Verify the intended
recipient. No onward grant or access to siblings, buyer data or prior holders
follows from delegation.

**R3.** Keep each person's places, queues, limits, tokens, choices and results
independent. Identify the selected attendee before every action including
withdrawal and return from an order preview. A delegate's personal plan,
likes, ratings and account rights remain separate.

**R4.** Revocation immediately ends future actions and private reads, including in
an already open tab. Preserve completed bookings and outstanding claims for
the attendee. Recheck access after account deletion or ticket handover.

### Guardian verification

**R5.** The organiser selects the enabled methods for the edition. Apply
the same scoped authority to successful verification across methods.

| Method                  | Availability       | Evidence and activation                                                                                                                                                             |
| ----------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accreditation desk      | MVP 3 onwards      | Authorised staff verify the relationship for B2. Retain the on-site path without a phone or account. Online activation requires a separate verified account step.                   |
| One-use code            | Full platform      | After verification, authorised staff issue a code for the intended guardian, child and edition. Redeem once with the matching verified account.                                     |
| Remote approval         | Full platform      | The guardian applies online. Assigned staff verify under the convention's procedure and record approval or refusal. Pending or refused requests grant no access.                    |
| Trusted external source | Optional extension | Accept a current relationship reference from an approved source with a revocation mechanism. Reject mismatches and unconfirmed authority. Offer another enabled method or the desk. |

**R6.** A guardian may manage several children. A child may have several
independently verified guardians. Keep one effective grant per relationship
in the edition. Every booking action identifies both the acting account and
the selected attendee. Other guardians, siblings and separate delegations
retain their own scope. No method creates another registration or allowance.

**R7.** An authorised organiser can suspend a disputed grant and revoke it
immediately. A guardian can relinquish their own grant. Apply source
revocation to the affected relationship. Suspension blocks reads and writes
until an authorised resolution confirms current authority or revokes the grant.
At the end of booking operations expire all remaining guardian grants for
that edition. A prior code or pending request cannot reopen access. Require
fresh verification for another edition. Preserve the child's existing claims
under their normal deadlines throughout.

## Shape

### Screens and handoff

Present the verified relationship and selected person before entering B2.
Use a private access list and dedicated grant and detail pages. Show effective
permissions, revocation and prior actions. On denial remove stale details and
offer a return to the user's own authorised view.

Show enabled methods and the desk fallback. Provide a private request page,
a one-use code form and an assigned staff review list with individual decision
pages. Show pending, refused, active, suspended, revoked, relinquished and
expired states to authorised users. Distinguish the user's own bookings from
each verified child's. Confirm the affected person before an irreversible end
of access. Never disclose other applicants or siblings.

### Data and contract

Store edition relationship evidence references, grantor, delegate, permitted
actions, effective state and revocation history. Keep identity evidence with
its owner. Reference the authorising grant on each delegated action.
Store method, source reference, verifier, decision time and transition history
including actor and server time. Do not collect identity scans or birth
certificates by default. Keep code verifiers separate from order tokens.
Never log codes or include them in history. Consume a code and activate the
grant in one transaction. Apply approved retention to verification evidence.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                     | Authority                                                | Result                                                                                   |
| --------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| PUT `/guardian-verification-methods`          | Authorised edition organiser                             | Configure methods. Require a revocation path for an external source.                     |
| POST `/guardian-verification-codes`           | Assigned verifier after a successful check               | Issue a scoped code once without exposing it in subsequent reads.                        |
| POST `/guardian-verifications`                | Verified guardian account                                | Request review, redeem a code or validate an enabled source for the selected attendee.   |
| GET `/guardian-verifications`                 | Applicant or assigned verifier                           | Show only own requests or authorised review work.                                        |
| POST `/guardian-verifications/{id}/decisions` | Assigned verifier                                        | Approve or refuse the current request once and record the actor.                         |
| GET `/guardian-grants`                        | Verified holder or authorised staff                      | Return scoped relationships, states and permitted history.                               |
| POST `/guardian-grants/{id}/transitions`      | Authorised organiser or guardian relinquishing own grant | Check authority and revision. Suspend, resolve, revoke or relinquish the specific grant. |
| POST `/attendees/{id}/delegations`            | Verified attendee with grant authority                   | Create a scoped grant for an identified delegate.                                        |
| GET `/attendees/{id}/delegations`             | Authorised principal                                     | Show current grants and permitted history.                                               |
| POST `/delegations/{id}/revocation`           | Authorised principal                                     | Invalidate the grant once without touching reservations.                                 |

### Migration and rollback

Infer no online grant from earlier desk verification. Keep desk access
independent. On rollback disable online grants and retain revocation history.
Preserve existing reservations and verified recovery paths.
Before enabling verification, review the procedures and processing of minors'
data with the responsible owners and legal advisers. Rehearse expiry, source
withdrawal and code invalidation before opening each method.

## Tenant isolation and permissions

Resolve current authority on the server for each action. Never authorise an
operation from a stored person selector alone. Restrict relationship history
to the relevant principal, guardian and authorised verification staff.
Check method, issuer, tenant, edition, intended account and child on activation.
Never expose a child's private data through unsuccessful verification.
Reject duplicate source events and late approvals for ended grants.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [admission.ts](../../e2e/programme/admission.ts), [roles.spec.ts](../../e2e/programme/roles.spec.ts) for
UC-07, TP-18. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/delegation-and-online-guardians.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-07 |TP-18 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                                                   |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F6-01 | TP-03, TP-04 · UC-07 | Verify A02 online. Switch to A01 and back. Check selected identity and independent allowances on every action.                                                      |
| F6-02 | TP-18, TP-03 · TP-18 | Grant A01 only. Book in a delegate session. Revoke in the principal session and refuse withdrawal from the open tab.                                                |
| F6-03 | TP-04, TP-18 · UC-07 | Reject a sibling reference, forwarded order and onward grant. Preserve the legitimate holder's booking.                                                             |
| F6-04 | TP-03 · UC-07        | Inspect grant history after revocation. Verify no personal ratings, likes or unrelated orders appear.                                                               |
| F6-05 | TP-17, TP-03 · UC-07 | Verify at the desk without online activation. Enable codes, redeem once and reject replay, a different account and another edition.                                 |
| F6-06 | TP-03, TP-17 · UC-07 | Verify pending and refused requests expose no booking data. Approve a fresh request and inspect the method, verifier and time without document scans.               |
| F6-07 | TP-03, TP-04 · UC-07 | Use two verified guardian accounts for one child and one of them for a sibling. Switch contexts. Check actor attribution and separate balances.                     |
| F6-08 | TP-03, TP-15 · UC-07 | Suspend one disputed relationship, refuse a stale read and withdrawal, then revoke. Preserve the other guardian and both children's bookings.                       |
| F6-09 | TP-03, TP-17 · UC-07 | Relinquish one grant. Expire remaining grants at booking closure. Refuse an unused code and a stale approval. Require fresh verification in E2.                     |
| F6-10 | TP-03, TP-17 · UC-07 | With a test verifier, reject a mismatch, accept a valid reference and apply source revocation to the open session. Disable the source and verify the desk fallback. |

### Unit and integration acceptance

Race two redemptions of the same code. Verify one grant and one successful
consumption. Test a foreign issuer, wrong account, revoked evidence, repeated
source events, late approval and expiry during a write. Check history for
actor, child, method, source and timestamps without document or code content.

Test mismatched evidence, sibling substitution, duplicate grant, independent
allowances and a concurrent revocation versus withdrawal. Verify which operation
committed first and clear private state in the losing session.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No change to ticket ownership, payment or a review author's identity.
No mandatory external provider or general document repository.
