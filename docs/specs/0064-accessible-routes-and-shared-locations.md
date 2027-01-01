# Accessible routes and shared locations

- Status: Draft
- Domain owner: programme domain owner with the edition map team
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#shared-locations), [Full platform, F4](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [S4](0045-programme-rooms-and-scheduling.md), [S6](0047-item-and-room-reports.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)

## Goal

A visitor can reach the correct room from a programme item, find a step-free
route and report an obstacle at the selected destination.

## Business rules

**R1.** B05. Maintain each location once per edition. Use stable IDs across programme,
booths, accreditation, food services, information points, volunteer teams and
the convention map. Same room labels in different buildings remain distinct.

**R2.** Keep the selected destination, starting item and route constraints independent.
When a visitor changes A to B, recompute the route to B and preserve the return
to A. A separate report about room A must still target A. Changing an origin
or destination invalidates earlier instructions.

**R3.** C06. Keep written directions usable without the map, including with a keyboard
or screen reader. Show missing or unverified access data. Never present an
unknown route or one with stairs as step-free. Show an unavailable result if no
verified path meets the constraints. A report alone never edits a route.

**R4.** Publish changed directions for all affected occurrences under S4 and P6.
An unpublished change cannot alter the public map, timetable or personal plan.

## Shape

### Screens and handoff

Reuse the [edition map](0021-edition-map.md).
Keep venue and travel editing with its edition-page authority. Link a room
from the occurrence, show a text alternative, destination picker and barrier
report with context preview. Return to the same filtered item and restore focus.

### Data and contract

Reference S4 buildings and rooms from edition location records. Store route
segments, access evidence and written instructions by revision. Bind public
directions to a released location version. Preserve the existing venue point.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                                      | Authority                  | Result                                                                                             |
| -------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------- |
| GET `/public/tenants/{slug}/editions/{editionSlug}/locations`  | Public edition             | List published destinations and text, omitting private assignments.                                |
| GET `/public/tenants/{slug}/editions/{editionSlug}/directions` | Public edition             | Validate endpoints, route constraints and version. Return steps or an explicit unavailable result. |
| PUT `/locations/{locationId}/directions`                       | Authorised location editor | Stage verified access facts and show affected items for release.                                   |

### Migration and rollback

Match S4 room IDs to edition locations explicitly. Keep ambiguous mappings
private. Compare venue and entrance details with the existing map. On rollback
retain published written directions and disable the route selector.

## Tenant isolation and permissions

Limit both endpoints and every intermediate segment to the edition. A location
editor gains no programme publication or report-handling authority. Pass only
the public destination to S6 or F10. Preserve the existing map provider boundary.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts), [roles.spec.ts](../../e2e/programme/roles.spec.ts) for
UC-25, TP-12b. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/accessible-routes-and-shared-locations.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-25 |TP-12 a user from another convention '
~~~

| Case  | Actors and source    | Observable result                                                                                                              |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| F4-01 | TP-25, TP-09 · UC-25 | Open A, select B and require step-free access. Report a barrier. The case targets B while the separate room action remains A.  |
| F4-02 | TP-01 · UC-25        | Block the only accessible path. Show unavailable access and written information. Return to the correct occurrence by keyboard. |
| F4-03 | TP-09, TP-02 · UC-25 | Publish a route correction. Check all affected plan entries and leave the same room label in another building alone.           |
| F4-04 | TP-12b · UC-25       | Substitute another tenant's destination or segment. Verify no route or report is attached there.                               |

### Unit and integration acceptance

Test disconnected graphs, loops, stairs, missing evidence and version changes
during navigation. Inspect published responses for stale access instructions.
Verify reader order without map tiles and prevent cross-edition traversal.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No automatic barrier verification, change of map provider or transfer of venue ownership.
