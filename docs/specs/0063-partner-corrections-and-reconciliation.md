# Partner corrections and reconciliation

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#import-conflicts-and-missing-rows), [Full platform, F3](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [P2](0037-programme-import-and-reconciliation.md), [P3](0038-programme-releases.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0210](../adr/0210-import-programmes-from-tsv-csv-and-xlsx.md), [0211](../adr/0211-let-editors-select-new-programme-items-at-the-edition-limit.md), [0212](../adr/0212-expire-programme-import-data-by-purpose.md)

## Goal

A partner can suggest a correction for their own item. Editors can reconcile
multiple field conflicts without publishing an unreviewed partner revision.

## Business rules

**R1.** A05. Keep one edition source. OPOS accepts suggestions by default. At first
publication confirm handover from a temporary spreadsheet. A continuing
spreadsheet or partner source retains authority. Review any handover and any
one-release local exception explicitly. A booking provider can differ from
the source of programme content.

**R2.** B03. Resolve the occurrence before any field choice. Match a valid OPOS ID
first, then a scoped external ID only when OPOS ID is absent. Conflicting
identities require manual resolution. Never use row position, similarity or
an invalid OPOS key to override a match. Missing rows remain untouched.

**R3.** B04. Show baseline, current draft and proposed value per field. Accept selected
fields or keep local values. Bulk actions show affected occurrences and
conflicts before confirmation. Skip newly stale rows with reasons and retain
other edits. Require a fresh comparison before applying those rows.

**R4.** B09 and B10. Keep update responsibility, provider, opening time and sign-up
instructions per item. A suggestion carries no panel or publication rights.
Only P3 publication changes the portal, files and external handover.

## Shape

### Screens and handoff

A partner sees only assigned occurrences and the state of their suggestions.
The editor compares fields on the P2 review page and can return from a skipped
row without losing the selection. Show a result for each row and link to P3.

### Data and contract

Store scoped source assignments, suggestion version and status. Reuse P2
mapping, operation receipts and retention. Bind each field resolution to the
source version, current occurrence revision and selected value. Clear expired
working data under ADR 0212.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                          | Authority                              | Result                                                                                       |
| -------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------- |
| POST `/program-partner-items/{itemId}/suggestions` | Assigned partner                       | Validate the permitted fields and source version. Save a suggestion.                         |
| GET `/program-imports/{reviewId}/differences`      | Authorised reviewer                    | Return permitted fields and identity conflicts before selection.                             |
| POST `/program-imports/{reviewId}/resolve`         | Editor with source and field authority | Apply reviewed selections to working rows once. Return applied, stale and deferred outcomes. |

### Migration and rollback

Preserve P2 identities and receipts. No inferred partner grants. On rollback
stop new field resolutions and retain committed draft rows and outstanding
suggestions. Require fresh previews before using P2 whole-row processing.

## Tenant isolation and permissions

A partner cannot enumerate neighbouring items or use a proposal to read the
cast's private data. Recheck scheduling, scope, source and edition limits on
apply. Keep missing and foreign identifiers distinct from new records.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [publication.ts](../../e2e/programme/publication.ts) for
UC-26, UC-04. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/partner-corrections-and-reconciliation.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-26 |UC-04 '
~~~

| Case  | Actors and source    | Observable result                                                                                                          |
| ----- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| F3-01 | TP-26, TP-09 · UC-26 | Suggest a partner title. Deny publication and an unrelated item to the partner. Accept the title into the draft.           |
| F3-02 | TP-09, TP-01 · UC-04 | Choose only an imported title over a conflicting time. Preserve the time. Compare the public URL before and after release. |
| F3-03 | TP-09, TP-16 · UC-04 | Apply several choices after a second editor changes one row. Verify each result and reopen only the skipped row.           |
| F3-04 | TP-19, TP-09 · UC-26 | Publish two providers and compare their instructions in the portal and export. Acknowledge one external copy only.         |
| F3-05 | TP-09 · UC-04        | Replay a file with a missing run and conflicting IDs. Preserve the occurrence, bookings and links.                         |

### Unit and integration acceptance

Test reordered files, conflicting IDs, repeated submission and invalid source
switches. Race a bulk decision with a local edit. Round-trip a released TSV,
including literal quotes, Polish text and multiple booking providers.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

External provider allocation and automatic partner delivery stay outside F3.
