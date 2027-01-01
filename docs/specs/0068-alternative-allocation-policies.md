# Alternative allocation policies

- Status: Draft
- Domain owner: bookings domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#allocation-ties), [Full platform, F8](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [D3](0060-approval-and-delivery-of-results.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md)

## Goal

An organiser can compare announced tie policies on identical inputs without
changing a live award or another edition's priority.

## Business rules

**R1.** H08. Keep edition-wide binary priority and reset on a win as the default.
Offer random order, priority limited to the current allocation, priority across
edition draws and points. Allow policy by activity category and explicit reset
rules. Publish the exact scope, scoring and reset behaviour before opening.

**R2.** Apply alternatives only among results tied on all three D2 objectives.
Do not override eligibility, capacity, speaker conflicts or personal limits.
Keep categories and editions separate. Apply the stored random order to
remaining ties. Never allow an unspecified scoring rule to become live.

**R3.** Run each comparison from the same frozen lists, capacities, priority baseline
and random order. Label trials and show differences in aggregate results and
priority effects. No awards, messages, live resets or approval on a simulation.

**R4.** Keep announced live policy immutable through closing and approval. D3 alone
applies a winning outcome once. Replay uses the original policy revision.
A later policy cannot reinterpret historical priority events.

## Shape

### Screens and handoff

Provide a pre-opening comparison with a labelled baseline and separate trial
results. Show the chosen policy and consequences to entrants. Keep the approval
screen tied to a live D1 round. The totals download contains no personal lists.

### Data and contract

Keep versioned policy, category, point inputs and reset function per edition.
Separate trial outputs from live D2 results. Store the frozen policy reference
and priority history for replay under the approved retention schedule.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                | Authority                          | Result                                                                       |
| ---------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------- |
| PUT `/allocation-rounds/{id}/tie-policy` | Booking coordinator before opening | Validate all categories, scoring and resets. Return an announced revision.   |
| POST `/allocation-comparisons`           | Authorised coordinator             | Compare policies against one immutable input. Produce aggregate trials only. |
| GET `/allocation-comparisons/{id}`       | Same authorised scope              | Inspect the comparison without exposing lists or approving a trial.          |

### Migration and rollback

Preserve every D2 freeze and its binary history. Apply alternatives only to
future rounds. Fall back to the default for new rounds while preserving the
ability to reproduce all earlier rounds.

## Tenant isolation and permissions

Restrict access to frozen inputs separately from aggregate results. Priorities
belong to attendees, never the purchaser, operator or linked account globally.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [allocation.ts](../../e2e/programme/allocation.ts) for
UC-11. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/alternative-allocation-policies.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-11 '
~~~

| Case  | Actors and source    | Observable result                                                                                                            |
| ----- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| F8-01 | TP-09 · UC-11        | Compare four policies on the same input. Inspect changed tie outcomes and unchanged live seats and priority.                 |
| F8-02 | TP-11, TP-14 · UC-11 | Compare two losses and a win with binary and points policies. Verify category boundaries and announced reset.                |
| F8-03 | TP-09 · UC-11        | Attempt a late policy change and a trial approval. Refuse both. Replay an earlier approved round with its original settings. |
| F8-04 | TP-15 · UC-11        | Inspect the aggregate download. Verify no attendee list or individual award appears.                                         |

### Unit and integration acceptance

Compare the [43 lists](../briefs/0004-programme-across-convention-scales/allocation-example.json)
and small tied examples across all policies. Independently assert equal primary
totals and compare live history before and after repeated trial and replay.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No change to the D2 objectives or joint applications.
