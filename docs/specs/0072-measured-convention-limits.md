# Measured convention limits

- Status: Draft
- Domain owner: platform team with the programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#9-worldcon-what-it-breaks), [Full platform, F12](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [P2](0037-programme-import-and-reconciliation.md), [S1](0042-programme-people-and-cast.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0211](../adr/0211-let-editors-select-new-programme-items-at-the-edition-limit.md)

## Goal

An admin can raise a convention's programme limits within measured support
without reading its programme or changing another convention.

## Business rules

**R1.** B01. Default to 1,000 distinct programme item IDs per edition and ten speakers
per item. Count a draft and its released copy once, a repeat separately and
each S1 appearance once. Include online and external items.

**R2.** Only the platform admin can raise either limit for one tenant. Require recorded
evidence for the proposed level from representative import, publication and
public reads. Exercise 5,000 items and up to 50 speakers as experiments.
Those values confer no entitlement. Reject missing, insufficient or superseded
evidence. Never extrapolate one dimension from a test of the other.

**R3.** At capacity allow existing edits and reject additional identities. Apply P2
selection to a batch larger than the remaining allowance. Recheck the effective
limit at creation, repeat, import, independent acceptance, cast edits and role
acceptance. Reject a setting below current use. Never truncate existing data.

## Shape

### Screens and handoff

Use the convention's admin page. Show effective values, previous setting and
evidence reference. Identify an invalid field before submission. After save
show the affected convention and outcome. In the panel show remaining capacity
without exposing admin controls or another tenant's measurements.

### Data and contract

Store tenant overrides and revision separately from platform measurement
evidence. Record tested bounds, workload, result, reviewer and date. Count
identities in tenant context. Expose aggregate usage only to the limit check.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                                   | Authority      | Result                                                                             |
| ----------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------- |
| GET `/admin/tenants/{tenantId}/program-limits` (admin root) | Platform admin | Return effective settings, usage totals and evidence without item content.         |
| PUT `/admin/tenants/{tenantId}/program-limits` (admin root) | Platform admin | Validate tested bounds, expected revision and current use. Record the change once. |
| GET `/program-limits`                                       | Programme read | Return the current tenant's effective limits and remaining edition allowance.      |

### Migration and rollback

Backfill no overrides. Compare P1 and S1 counts before opening. Preserve any
existing excess for review. On rollback freeze increases and retain approved
limits until the workload fits the fallback. No automatic deletions.

## Tenant isolation and permissions

Keep administration on the existing admin boundary. Resolve a single target
tenant before counting. Never grant membership, settings access, contact reads
or programme content to the admin. Verify actor and evidence server-side.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [publication.ts](../../e2e/programme/publication.ts), [roles.spec.ts](../../e2e/programme/roles.spec.ts) for
UC-04, TP-20. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/measured-convention-limits.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-04 |TP-20 '
~~~

| Case   | Actors and source    | Observable result                                                                                                    |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| F12-01 | TP-20 · UC-04        | Try an increase without measurements. Check error focus and unchanged values. Apply a supported increase and reload. |
| F12-02 | TP-09, TP-20 · UC-04 | At 1,000 edit an existing title. Refuse a new run. Raise one tenant's limit and allow the run only there.            |
| F12-03 | TP-09 · UC-04        | Preview excess rows, choose the remaining additions and repeat the import. Verify usage and released TSV counts.     |
| F12-04 | TP-09, TP-16 · UC-04 | Compete for the last cast place. Reject a limit below usage and keep the existing cast.                              |
| F12-05 | TP-20 · TP-20        | Inspect the admin response. Verify there are no programme titles, people, private files or membership grants.        |

### Unit and integration acceptance

Measure representative data with documented latency, errors and resource usage.
Compare imports, publication, public reads and export counts. Test competing
writers at the boundary, a higher request with stale evidence and independent
tenants. Real load results are required before approving higher bounds.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No guaranteed Worldcon capacity, billing tier, remote deployment or automatic increase.
