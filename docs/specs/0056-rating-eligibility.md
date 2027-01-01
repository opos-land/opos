# Rating eligibility

- Status: Draft
- Domain owner: reviews domain owner with programme and room operations
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#rating-eligibility), [MVP 3, B9](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-3)
- Depends on: [S5](0046-private-programme-ratings.md), [B7](0054-room-handover-and-admission.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0221](../adr/0221-limit-earlier-programme-ratings-to-authorised-speakers.md)

## Goal

An organiser can limit private ratings to verified participants or people
admitted to an occurrence when the edition can prove that qualification.

## Business rules

**R1.** C08. Preserve open eligibility by default. Require a signed-in account in
all modes. Open requires that account alone. Edition participation requires
a verified link to participation in this edition. Attendance requires recorded
admission to this occurrence for the person behind the account.

**R2.** A like, ticket purchase, reservation or edition verification does not prove
attendance. An admitted walk-in qualifies equally. A missed booking does not.
A guardian or delegate cannot use someone else's proof to rate as themselves.

**R3.** Enable stricter levels only with the applicable verification process. Attendance
requires complete recording including the physical queue. Prevent activation
where that is unavailable. Flag a broken prerequisite for configuration review
and never silently weaken an active rule or assume a missing admission.

**R4.** Apply an explicit item policy before the edition default. Removing the override
restores inheritance. Recheck proof and current policy on first save and edit.
Keep S5 time, outcome, audience, anonymity and retention. A refusal preserves
the last accepted review and never discloses an attendance list.

## Shape

### Screens and handoff

In edition settings show the available levels and unmet prerequisites. Preview
inherited and overridden occurrences. In the portal explain a denied rating
privately and show a verified recovery route. Keep the saved score distinct
from an unsent selection after a permission change.

### Data and contract

Bind the edition default and optional per-occurrence override to a revision.
Resolve B1 participation and B7 admission through the current session on the
server. Keep proof references out of speaker views and public projections.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                    | Authority                  | Result                                                                               |
| -------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------ |
| PUT `/rating-eligibility`                    | Edition configuration      | Validate evidence capability and preview affected items before changing the default. |
| PUT `/program-items/{id}/rating-eligibility` | Authorised editor in scope | Set a verified override or return to inheritance.                                    |
| PUT `/program-items/{id}/my-rating`          | S5 author                  | Recheck proof and window atomically. Return only the author's outcome.               |

### Migration and rollback

Initialise the open level without fabricating proof. Reconcile available
admissions and coverage before activation. On rollback retain stricter rules
or pause affected writes. Do not convert private scores to public data.

## Tenant isolation and permissions

Check the occurrence and admission in the same edition. A ticket or door
operator cannot read scores. Never let a client assert attendance or pass
a different attendee ID for the session.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts), [admission.ts](../../e2e/programme/admission.ts), [outcomes.spec.ts](../../e2e/programme/outcomes.spec.ts) for
UC-10, UC-09, U-05. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/rating-eligibility.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-10 |UC-09 |U-05 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                 |
| ----- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| B9-01 | TP-01, TP-02 · UC-10 | Refuse a visitor in all modes. A signed-in unverified user can rate only under open access.                                       |
| B9-02 | TP-02 · UC-10        | Verify participation and miss W-17 despite a booking. Permit edition access and deny confirmed attendance.                        |
| B9-03 | TP-11, TP-10 · UC-09 | Record admission from the physical queue. Permit W-17 and deny an unrelated W-18. Compare a booked attendee admitted at the desk. |
| B9-04 | TP-15 · UC-10        | Disable all-admission recording. Refuse a new attendance default and item override. Restore prerequisites and remove an override. |
| B9-05 | TP-02 · U-05         | Tighten eligibility after a score is selected. Refuse a stale save and preserve the prior score.                                  |

### Unit and integration acceptance

Table-test each policy with and without a like. Race stale saves with a policy
change, a recorded admission and the S5 deadline. Check an existing score,
one-per-author uniqueness and unchanged reader grants.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

F9 adds format inheritance, comments and moderation. No public averages in MVP 3.
