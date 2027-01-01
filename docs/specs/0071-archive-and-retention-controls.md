# Archive and retention controls

- Status: Draft
- Domain owner: programme domain owner with category owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#exports-and-retention), [Full platform, F11](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [P6](0041-published-programme-changes-and-handover.md), [S5](0046-private-programme-ratings.md), [S6](0047-item-and-room-reports.md), [B3](0050-reservations-and-withdrawals.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0212](../adr/0212-expire-programme-import-data-by-purpose.md), [0224](../adr/0224-retain-organisational-report-data-by-purpose.md)

## Goal

The organiser can keep the final programme available while ending operations,
publish an optional archive and expire each approved category independently.

## Business rules

**R1.** B08. While the edition remains public keep the final schedule, stable item
links, cancellations and permitted reviews. Access to earlier public releases
is optional. Never publish internal drafts, decisions or editor history through
the archive. Reapply current privacy restrictions to every historical read.
For S5 intersect the recorded grants with live associations. A historical
cast, restored snapshot or retention hold cannot revive a revoked grant.

**R2.** Close new sign-ups, active waiting and admission actions. Reconcile outstanding
manual lists before closing operations. Hide expired codes and disable active
recovery. Preserve S5 or F9 rating deadlines and authorised reporting. Closing
an edition cannot shorten a rating window or reopen an expired one.

**R3.** E05–E07. Set policies by convention and category for proposals, contacts,
ratings, rosters, access records, reports and other approved evidence. Require
a saved owner, deadline, exceptions and hold state before collection. Review
the affected scope and approve the current version before expiry. A missing
rule, unsaved change, future deadline, hold or stale approval prevents execution.

For organisational reports start from the [S6 defaults](0047-item-and-room-reports.md#report-retention).
Only an authorised organiser may change periods for the convention. Require a
reason for an extension and record the policy version for approval. Keep
temporary dispute holds separate, with a reason, owner and review date.
Never extend source retention or restore erased data through a policy change.

**R4.** Recheck at commit. Expire only due records in the approved category, including
derived copies and private drafts. Keep a minimal permitted execution result.
Never erase independent room outcomes, attendance, unrelated categories or
orders through review expiry. Preserve earlier product deletion rules and
the purpose-specific limits in ADR 0212.

**R5.** Account deletion ends access, notifications and account-only data. Remove
authored reviews, likes and speaker links. Keep programme items for authorised
review. A valid ticket can preserve a claim until its actual deadline under B2.
A cancelled replacement occurrence cannot restore the original claim.

## Shape

### Screens and handoff

The closure page compares outstanding work, public archive visibility and
effective rating deadlines. On a category page preview due records as counts,
holds and exclusions. Require confirmation in an irreversible-action modal.
Show the actual outcome and retryable failures. Public history links display
the release instant and direct visitors to the current programme.

### Data and contract

Store versioned tenant category policies, scoped holds, approvals, execution
receipts and an edition archive setting. Keep P3 release provenance separate
from the current public projection. Reject consumption of stale approvals.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                                              | Authority                                 | Result                                                          |
| ---------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------- |
| GET `/public/tenants/{slug}/editions/{editionSlug}/releases/{version}` | Eligible public archive                   | Render only the permitted historical version.                   |
| PUT `/program-archive`                                                 | Edition configuration                     | Set public archive access independently of private retention.   |
| POST `/retention/{category}/preview`                                   | Designated category owner                 | Identify due records and exclusions against saved settings.     |
| POST `/retention/{category}/execute`                                   | Authorised executor with current approval | Recheck policy, holds and time. Expire once and report results. |

### Migration and rollback

Import only approved policies and verified deadlines. Leave earlier releases
private by default. Dry-run counts against each category before enabling jobs.
Rollback stops remaining batches and preserves receipts. Never recreate erased
records from archives, caches or imports.

## Tenant isolation and permissions

Authorise category changes at tenant scope and constrain edition execution
to the named parent. Keep disposal decisions independent from ordinary viewing.
A hold preserves data without restoring a reader. Do not copy private content
into execution receipts.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts) for
UC-19. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/archive-and-retention-controls.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-19 '
~~~

| Case   | Actors and source    | Observable result                                                                                                                                                            |
| ------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F11-01 | TP-15, TP-01 · UC-19 | Close an edition and compare the final programme with the optional earlier archive. Follow a cancelled occurrence's original link.                                           |
| F11-02 | TP-02, TP-05 · UC-19 | Submit a permitted late rating. Compare expired and custom windows. Closure preserves valid reads. Remove the speaker and verify an archive link cannot restore access.      |
| F11-03 | TP-15 · UC-19        | Try an empty owner, a future date, hold and unsaved date after approval. Refuse expiry at the final confirmation.                                                            |
| F11-04 | TP-09, TP-02 · UC-19 | Expire reviews only. Remove saved and unsent feedback and retain interruption history, item overrides and admissions.                                                        |
| F11-05 | TP-07, TP-17 · UC-19 | Delete an account. Check speaker removal and ticket-based recovery until the deadline. Close operations and refuse further recovery.                                         |
| F11-06 | TP-15, TP-09 · UC-19 | Refuse an unjustified extension of a report period. Approve a justified change for one convention. Check another convention, a disputed case and an already expired address. |

### Unit and integration acceptance

Test concurrent hold placement, modified deadlines, lost acknowledgements,
partial batches and retries. Check item and author deletion cascades,
protected records, stale public caches and independent ticket retention.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No universal retention duration, order deletion policy or release of private editor history.
