# Booking authority and recovery

- Status: Draft
- Domain owner: bookings and attendee registrations domain owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#booking-access-and-delegation), [MVP 3, B2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [B1](0048-attendee-identity-and-entitlements.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0063](../adr/0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md), [0095](../adr/0095-count-a-rate-limit-against-what-a-request-proves.md), [0222](../adr/0222-register-the-attendee-per-edition-independently-of-the-buyer.md)

## Goal

An attendee can recover control with or without a phone and hand over booking
access without transferring the ticket or releasing a seat.

## Business rules

**R1.** F03. Authorise a linked account or a separate booking link sent by email
for a specific attendee and edition. A purchase, forwarded order link or
shared address conveys no booking control. A buyer can pass control only
through the authorised handover. The order preview stays read-only and
exposes no personal details. Returning restores the same authorised person.

**R2.** F04 and F06. At accreditation verify a guardian for a child without an account.
An authorised desk can verify a ticket or physical badge, restore access,
book without email or sign-in, or link a verified account to the same B1
registration. Searching or scanning alone grants no control. F6 covers
online guardians and delegation.

**R3.** Show the selected attendee before acting, including on withdrawal. Keep
reservations, queues, limits, tokens and preferences separate. A completed
handover ends the previous controller's authority immediately and preserves
the ticket holder and claims. Ticket transfer instead follows B1.

**R4.** Recheck the live grant, selected attendee and applicable evidence after
return, recovery or a change of identity. Refuse expired or revoked links.
After an accepted split follow the current occurrence. Its cancellation
cannot restore the original guarantee. After closure show permitted
historical outcomes only.

## Shape

### Screens and handoff

From an authorised booking view choose an attendee, confirm the target of a
handover and show the result to both parties in their own sessions. Remove
private context after revocation. An expired link offers fresh verification
or the desk. A desk operator sees only the current verified match. Changing
the search invalidates the previous action. Keep the link landing page unlisted.

### Data and contract

Bind edition access grants to the attendee, controller, verification method,
permitted actions and revocation state. Store expiring link verifiers separately
from order tokens. Exchange the secret from the fragment for scoped access,
clear the fragment and redact secrets from logs. Commit grant replacement and
history once. Use the existing mail boundary for delivery.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                   | Authority                           | Result                                                                         |
| ------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| POST `/booking-access/exchanges`            | Valid booking link                  | Establish scoped access without accepting an order token.                      |
| POST `/attendees/{id}/access-verifications` | Authorised desk with current proof  | Verify the person or on-site guardian and permit the scoped recovery.          |
| POST `/attendees/{id}/booking-handovers`    | Current verified controller         | Replace control for the selected attendee once, preserving claims.             |
| GET `/attendees/{id}/booking-access`        | Current controller or verified desk | Return effective actions and the selected person's current occurrence context. |

### Migration and rollback

Introduce independent links without reusing existing order tokens. Existing
account attachments require B1 verification. Disable new link issuance and
exchanges on rollback, preserve revocations and route recovery through the
verified desk. Never reactivate an old controller.

## Tenant isolation and permissions

Recheck live control before every private read and mutation. Clear cached
details on controller change. Do not grant the buyer or desk ongoing account
access. Limit recovery to verified evidence, rate limit exchanges and give
the same refusal for invalid proofs without disclosing registration.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [admission.ts](../../e2e/programme/admission.ts), [outcomes.spec.ts](../../e2e/programme/outcomes.spec.ts) for
UC-07, U-02. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/booking-authority-and-recovery.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-07 |U-02 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                                 |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| B2-01 | TP-03, TP-04 · UC-07 | Verify T-B, open the order preview and return to A02. Compare a forwarded order link with a separate booking link in fresh sessions.              |
| B2-02 | TP-17, TP-03 · UC-07 | Verify a guardian at accreditation. Switch children and verify the selected person's name and independent limits before acting.                   |
| B2-03 | TP-17 · U-02         | Recover by badge without a phone or email. Change the search and refuse an action from the old verification.                                      |
| B2-04 | TP-03, TP-04 · UC-07 | Pass control of A02 with an existing seat. Reload both sessions. Only the recipient can withdraw. Confirm the ticket holder stays the same.       |
| B2-05 | TP-04, TP-17 · UC-07 | Refuse an expired link, recover at the desk and confirm the current place after a split. After cancellation and closure offer no active recovery. |

### Unit and integration acceptance

Race a stale withdrawal against handover. Verify the operation ordering and
one active successor. Test expired links, wrong token type, delivery retries,
desk context changes and cancellation after a split.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No authority derived from order administration, no general delegation and no
change of ticket holder. Test actual seats with B3 and splits with F7.
