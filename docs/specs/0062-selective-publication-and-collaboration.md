# Selective publication and collaboration

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#concurrent-editing), [Full platform, F2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [F1](0061-scoped-programme-permissions.md), [P3](0038-programme-releases.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0213](../adr/0213-confirm-dependent-programme-moves-before-publication.md), [0220](../adr/0220-expire-programme-room-locks-after-five-idle-minutes.md)

## Goal

Editors can work on different hours of one room and publish a reviewed subset
of changes together without exposing unrelated work.

## Business rules

**R1.** B07. Preserve optional whole-room locks. A range uses actual instants and
includes mandatory occupancy. A whole-room lock intersects every range. Reject
any overlap with a different holder, including partial overlap across midnight.
Allow touching intervals. Test both old and new occupancy on a move. Keep the
S4 lifetime, warning, explicit renewal and stale-save protection.

**R2.** Show live presence, saved revisions and affected scopes to authorised editors.
A reconnect retrieves current state before editing resumes. Preserve unsaved
input locally. Escalate unresolved conflicts to a responsible coordinator with
both permitted versions. Escalation cannot grant a lock or force a write.

**R3.** A04. Select fields, related moves or blocks from the saved draft. Expand and
display dependencies under [P3](0038-programme-releases.md#dependent-moves).
Require explicit confirmation of the complete selection. Refuse a missing or
unauthorised dependency. Revalidate the public result, remaining work and
booking impact at commit. Publish one numbered version or none.

**R4.** B06. For configurable findings support ignore, warning, mandatory reason and
block. Keep defaults until explicitly changed. Record rule version, actor,
accepted exception and reason against the release. Never waive integrity,
physical capacity, agreed guarantees or a required permission.

## Shape

### Screens and handoff

Use the grid to select a range by keyboard or touch and inspect the holder.
Compare local and saved values, refer a conflict or reapply a reviewed change.
The release desk shows selected fields, linked moves, excluded changes and
findings before confirmation. Return to the retained draft after publication.

### Data and contract

Extend S4 lock identity with optional start and end. Store versioned rules,
scoped conflict references and exception decisions. Bind selection to P3
release, affected revisions and dependency graph. Publish through P3 only.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                            | Authority             | Result                                                                                |
| ------------------------------------ | --------------------- | ------------------------------------------------------------------------------------- |
| POST `/program-rooms/{roomId}/locks` | Scoped scheduler      | Acquire an entire room or a valid non-overlapping interval.                           |
| POST `/program-conflicts`            | Affected editor       | Refer a versioned collision to a coordinator. Keep ownership unchanged.               |
| PUT `/program-validation`            | Edition configuration | Validate configurable rules and refuse prohibited exemptions.                         |
| POST `/program-release-selections`   | Publisher in scope    | Preview selection and dependencies. Confirm through P3 against the reviewed versions. |

### Migration and rollback

Keep existing whole-room locks and release history. Default new selectors to
no pending publication. Drain range locks before fallback to S4. Preserve pending
edits and exception evidence and invalidate incompatible previews.

## Tenant isolation and permissions

Scope presence and change delivery by F1. Reauthorise every subscription and
reconnect. Show the fact of an inaccessible dependency without leaking its fields.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [publication.ts](../../e2e/programme/publication.ts) for
UC-01, UC-16. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/selective-publication-and-collaboration.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-01 |UC-16 '
~~~

| Case  | Actors and source    | Observable result                                                                                                             |
| ----- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| F2-01 | TP-16, TP-09 · UC-16 | Lock Saturday morning. Deny a partial overlap and allow Sunday. Expire the original and refuse the stale save.                |
| F2-02 | TP-09, TP-15 · UC-16 | Disconnect and return after a competing edit. Escalate, compare and resolve without losing other work.                        |
| F2-03 | TP-09, TP-01 · UC-01 | Select one half of a swap. Require both moves and publish them together. Keep an unrelated draft title private.               |
| F2-04 | TP-09, TP-15 · UC-16 | Require a reason for a short transfer. Refuse blank text. Check the recorded exception and deny a physical capacity override. |
| F2-05 | TP-16, TP-01 · UC-01 | Publish an independent title despite an excluded blocked move. Check the original URL and outstanding changes.                |

### Unit and integration acceptance

Exercise competing range acquisition and a move spanning two locks. Drop an
update and resynchronise. Race a changed rule or dependency with confirmation.
Assert snapshot equality for unselected fields and no repeated deliveries.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No bypass of B6 or F7. The coordinator cannot silently overwrite a newer draft.
