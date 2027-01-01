# Allocation and tie resolution

- Status: Draft
- Domain owner: bookings domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#allocation-ties), [MVP 4, D2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-4)
- Depends on: [D1](0058-ranked-preferences-and-closing.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md)

## Goal

A coordinator can calculate and reproduce a feasible assignment from frozen
preferences and explain why one feasible result takes precedence over another.

## Business rules

**R1.** H04–H07. Use only a D1 freeze. For every selected attendee and occurrence
require an eligible binding choice, one place at most, available advance
capacity, remaining personal allowance and no overlapping awarded, booked or
presentation interval. Exclude door places and cancelled items. Do not rank
speakers higher. A minimum below target is a D3 follow-up.

**R2.** Compare feasible assignments lexicographically. First maximise people with
at least one award. Among those results maximise awarded first choices. Among
those maximise occupied places. Never exchange one recipient for additional
seats. Use the submitted first rank. Keep excluded choices and reasons visible
to the affected applicant.

**R3.** H08. Only among assignments equal on all three totals use the announced
tie-breaker. In MVP 4 an eligible entrant with no award in an earlier draw
in this edition has binary priority. Repeated losses add no weight. A win
resets priority. Use a recorded random order for remaining ties. Apply
eligibility first even in a simple single-item draw.

**R4.** Keep frozen rules, prior priority, exact choice order, inputs, random order,
calculation version, results and missed-choice reasons. Preserve the comparison
of totals. A replay uses the original evidence. A failed or incomplete calculation
cannot be approved as a final result. Neither replay nor calculation issues
a place, consumes a token or changes live priority.

## Shape

### Screens and handoff

From the frozen round show aggregate feasibility, recipients, first choices,
occupancy and shortfalls. Compare a read-only replay. Mark the result pending
until D3 approval. Do not expose an individual list on the aggregate screen.

### Data and contract

Store immutable edition calculation inputs by freeze reference and a candidate
result by version. Bind each result row to one eligible attendee and choice
in that freeze. Store the tie evidence used for that run. Use unique keys
for calculation retries. Keep any later corrections separate.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                   | Authority                            | Result                                                                           |
| ------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------- |
| POST `/allocation-rounds/{id}/calculations` | Authorised coordinator               | Calculate a candidate for the selected immutable input. Refuse mismatched rules. |
| GET `/allocation-results/{id}/summary`      | Assigned coordinator                 | Return aggregate objective totals and feasibility findings.                      |
| POST `/allocation-results/{id}/replay`      | Authorised reviewer within retention | Verify the same assignment and totals without changing the original result.      |

### Migration and rollback

Initialise no prior priority without verified live results. Compare a trial
against [the fixture](../briefs/0004-programme-across-convention-scales/allocation-example.json).
Preserve the version needed for replay on rollback. Suspend approval of any
unverifiable candidate.

## Tenant isolation and permissions

Priority belongs to the attendee in the edition. Never reuse another edition's
losses, a buyer's identity or account-wide history. Restrict raw tie evidence
and individual lists. Redact cross-tenant errors and worker diagnostics.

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
Write product tests first in `e2e/specs/allocation-and-tie-resolution.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-11 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                          |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| D2-01 | TP-09 · UC-11        | Calculate from the 43 lists. Verify recipients, first choices, occupied and unfilled places against independent counts. No live seats yet. |
| D2-02 | TP-11, TP-09 · UC-11 | Change L01's order in a separate trial. Compare results and replay the unchanged original.                                                 |
| D2-03 | TP-14 · UC-11        | Give an eligible loser priority in an otherwise equal draw. Verify no priority across editions or extra weight for a second loss.          |
| D2-04 | TP-05, TP-09 · UC-11 | Compare a speaker conflict with another eligible entry. Exclude the conflict and preserve equal chances elsewhere.                         |
| D2-05 | TP-09 · UC-11        | Run one item with fewer places than eligible entrants. Reproduce remaining ties from the saved order.                                      |

### Unit and integration acceptance

Enumerate all feasible assignments in small tests independently. Compare the
three objectives in order. Include more seats with fewer recipients and more
seats with fewer first choices. Validate every claim on the 43-list input,
caps, intervals and deterministic replay. Historical totals are comparison
data. Test an eligible loss, ineligibility, repeated losses and reset.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

D3 commits awards. F8 adds configurable alternatives. Joint lists and nonbinding extra interests are excluded.
