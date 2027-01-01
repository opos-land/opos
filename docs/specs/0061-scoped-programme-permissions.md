# Scoped programme permissions

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#411-roles), [Full platform, F1](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [S1](0042-programme-people-and-cast.md), [S4](0045-programme-rooms-and-scheduling.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0217](../adr/0217-separate-speaker-contact-history-from-contact-access.md)

## Goal

A head can delegate one programme action for selected blocks and verify the
effective rights of the person taking over. An editor can still complete work
within their remaining scope after a grant changes.

## Business rules

**R1.** A07. Preserve the existing edition model by default. When opting into scoped
permissions, preview each member's effective authority and confirm the transition.
A block filter never grants access. Edition configuration and edition-wide
import require authority for the whole edition.

**R2.** Separate read, edit, publish, schedule, cast, assessment and booking actions.
Resolve the required set from the proposed changes, including source and
destination blocks. Check every participant in a swap, a repeat or an urgent
correction. Never turn partial permission into a partial write.

**R3.** E03 and E04. Keep S1 assignment, contact reveal, history and private export
independent. Intersect each grant with its authorised scope. Check every row.
A designated coordinator exporting contacts needs explicit export and contact
authority for those records. Record actor, object, basis, scope and time without
values. Keep personal history available under S1 and ADR 0217.

**R4.** Room duties remain limited by room, occurrence and shift. They confer no
ticket, settings or general download rights. Assessors still recuse themselves
under S3. Check current authority on direct requests, retries and downloads.

## Shape

### Screens and handoff

The head opens a member's page from the team table. Compare action and scope,
preview affected tasks and save with a revision. Show which required grant is
missing and an authorised route back. Drop protected data on revocation and
keep the remaining authorised work accessible.

### Data and contract

Store versioned grants by edition membership, action and optional block set.
Keep an explicit edition scope distinct from no scope. Record grant changes
and exports separately from private values. Reuse S1 and room assignments.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                        | Authority                                 | Result                                                                                   |
| -------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| GET `/program-access/{memberId}` | Head                                      | Explain effective rights and current revision in this edition.                           |
| PUT `/program-access/{memberId}` | Head                                      | Replace only the reviewed action scopes for an active membership. Reject foreign blocks. |
| POST `/program-private-exports`  | Designated coordinator with scoped grants | Recheck rows, record disclosure and return the authorised file only.                     |

### Migration and rollback

Preserve existing grants and assignments. Compare effective access before enabling
scope. On rollback retain narrower restrictions or disable affected actions. Never
widen a revoked permission by reverting to the old model.

## Tenant isolation and permissions

Resolve actions before loading data. Reject spoofed block selectors and assignments.
Filter history, comparisons and search counts. A cross-block conflict may block a
move without identifying a hidden item. A history grant never reveals a contact.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts), [publication.ts](../../e2e/programme/publication.ts), [outcomes.spec.ts](../../e2e/programme/outcomes.spec.ts) for
UC-13, UC-24, U-07. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/scoped-programme-permissions.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-13 |UC-24 |U-07 '
~~~

| Case  | Actors and source     | Observable result                                                                                                                 |
| ----- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| F1-01 | TP-15, TP-09 · UC-13  | Restrict to W. Publish W-17 alone. Deny a swap with P, configuration and edition import by direct request.                        |
| F1-02 | TP-24, TP-16 · UC-24  | Restore the edition scope then revoke scheduling. Refuse a new slot and a repeated run while preserving an unrelated title edit.  |
| F1-03 | TP-08, TP-15 · UC-13  | Grant a contact reveal, inspect history and refuse export. Add a scoped export grant, download in scope and revoke mid-session.   |
| F1-04 | TP-12a, TP-12b · U-07 | Follow a copied link and inspect the explanation without leaking the hidden row. Restore a permitted action in a control session. |
| F1-05 | TP-10, TP-13 · UC-13  | Check room, tickets and sign rights independently. None grants an attendee export.                                                |

### Unit and integration acceptance

Table-test role, action, scope and suspension. Race revocation against preview,
download and publication. Verify allowed and refused calls against the same
member, both sides of a swap, repeated room labels and history entries.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

F2 owns selective release. Mediated contact messaging is a separate delivery.
