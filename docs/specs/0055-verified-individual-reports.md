# Verified individual reports

- Status: Draft
- Domain owner: bookings domain owner with the edition reporting team
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#reporting-with-or-without-contact-details), [MVP 3, B8](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [S6](0047-item-and-room-reports.md), [B7](0054-room-handover-and-admission.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0095](../adr/0095-count-a-rate-limit-against-what-a-request-proves.md), [0224](../adr/0224-retain-organisational-report-data-by-purpose.md)

## Goal

A person can ask for help with their booking or entry while retaining a
separate anonymous route from the same page.

## Business rules

**R1.** Keep S6 general reporting available without proof. A personal case requires
current B2 authority through a linked account, verified booking link or desk
verification. A purchase, forwarded order, code alone or former holder cannot
attach an attendee's private record.

**R2.** Preview the exact attendee, occurrence and permitted booking, entitlement or
room-entry reference. Explain that this may identify the attendee. Require
deliberate confirmation. Recheck the same evidence at submission and invalidate
the preview after a new scan, transfer, cancellation or handover of control.

**R3.** A change to general reporting drops private references and any inferred
identity. A reply still needs a chosen channel. Verification never implicitly
adds an account history entry. Retain the selected public item if available.
Keep individual cases separate even when later grouping is enabled.

**R4.** A handler must have independent authority for any underlying booking detail.
Receiving the case cannot withdraw a booking, admit an attendee or repair a ticket.
Show only the authorised subset and route unresolved access to the responsible team.

## Shape

### Screens and handoff

From sign-ups or the desk choose general or verified help. Display attached
references before sending and clear them on context change. Show a receipt,
then offer another report with a fresh context. Keep the private case out of
public metadata and the general inbox preview.

### Data and contract

Extend S6 with a private case reference, verification scope, revision and expiry.
Store only the allowed identifiers, never the booking credential or scanned code.
Keep the sender's chosen follow-up channel independent of attendee authority.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                                         | Authority                                                       | Result                                                                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| POST `/individual-report-previews`                                | B2 controller or verified desk                                  | Resolve one current target and return the permitted attachment summary.                                                               |
| POST `/individual-reports`                                        | Same verified actor                                             | Consume the reviewed scope once. Recheck status and create one private case.                                                          |
| GET `/program-cases/{caseId}/reference`                           | Assigned handler with underlying authority                      | Return only currently permitted case facts.                                                                                           |
| POST `/program-cases/{caseId}/reports/{reportId}/contact-reveals` | Current assigned handler with edition report contact permission | Check current scope and available contact. Record the reveal and return only this report’s reply address in a non-cacheable response. |

### Migration and rollback

Preserve existing general cases without attachments. On rollback close private
submission, retain protected work and leave S6 available. Never downgrade a
private case into an anonymous public context.

## Tenant isolation and permissions

Bind preview to the session, attendee, purpose and edition. Reject substitution
and replay after authority loss. Limit attachments by the underlying retention
category. A report never preserves a revoked booking link.
Apply [S6 contact access](0047-item-and-room-reports.md#sender-contact-access)
independently. Verifying a ticket or handling its case never entitles staff to
reveal the sender's reply address. Never substitute a buyer's email.
Apply [S6 retention](0047-item-and-room-reports.md#report-retention) to
private references. Remove them 90 days after case closure by default or
earlier if the source expires. Check source authority on every access.
Expiry of the reference has no effect on a valid ticket or reservation.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts), [publication.ts](../../e2e/programme/publication.ts), [outcomes.spec.ts](../../e2e/programme/outcomes.spec.ts) for
UC-14, UC-18, U-01. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/verified-individual-reports.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-14 |UC-18 |U-01 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                                                                        |
| ----- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B8-01 | TP-03, TP-04 · UC-14 | Verify the guardian for A02. Preview only T-B. Use the order alone and verify refusal.                                                                                                   |
| B8-02 | TP-17 · UC-18        | Preview T-D then scan another badge. Refuse the stale report and show only the new reference.                                                                                            |
| B8-03 | TP-02, TP-09 · U-01  | Send general and verified reports from W01. Only the latter carries the private reference. Verify no automatic history link or access to the reply address through booking verification. |
| B8-04 | TP-13, TP-03 · UC-14 | Transfer the ticket before submission. Deny the former holder the private route while preserving anonymous help.                                                                         |
| B8-05 | TP-10, TP-09 · UC-18 | Receive an entry issue without roster authority. Verify no admission action or hidden booking detail is available.                                                                       |
| B8-06 | TP-03, TP-09 · UC-14 | Close a verified case. Verify its link expires at 90 days without cancelling the booking. Repeat with earlier source expiry and deny the stale reference.                                |

### Unit and integration acceptance

Test a substituted booking ID, desk rescan, transfer between preview and commit,
redaction on permission loss and isolation from public receipts and exports.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

F10 adds relay and personal history. Verification is separate from complaint resolution.
