# Programme import and reconciliation

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 1, P2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
- Depends on: [P1, Programme occurrences and draft editing](0036-programme-occurrences-and-draft-editing.md)
- Decisions: [0018](../adr/0018-start-every-change-of-code-with-its-test.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0207](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md), [0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md), [0210](../adr/0210-import-programmes-from-tsv-csv-and-xlsx.md), [0211](../adr/0211-let-editors-select-new-programme-items-at-the-edition-limit.md) and [0212](../adr/0212-expire-programme-import-data-by-purpose.md)

## Goal

An org with edition-wide programme write access can import a schedule, inspect a correction,
apply the safe rows to the shared draft and export stable identifiers for the next revision.
Loading the same sheet again creates no duplicate occurrences. A stale correction leaves the
editor's work intact. An attendee following an existing link sees no change until publication.

This delivers the bulk entry part of [the MVP flow](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow).
P1 supplies occurrence identity, validation, revisions, migration protection and grants. P2 and
P3 can proceed in parallel once those contracts are stable. P3 owns publication, including the
first handover. The [controlled rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout)
keeps P2 in isolated tests until the organiser pilot after P1–P3. The accepted formats apply
to MVP 1. The detailed layout and API below are proposals for review.
The [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
distinguishes agreed rules from rehearsal examples.

## Business rules

### Source and authority

**I1 · A05.** An edition has one [authoritative source](../briefs/0004-programme-across-convention-scales.md#programme-source)
at a time. Show the current source, tenant, edition and intended action before preview and
confirmation. A spreadsheet cannot select the target edition or switch its authority.

| Mode                                    | Who supplies changes                                                        | What confirmation does                                                                                                            |
| --------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| A · OPOS, default                       | Editors work in OPOS. A file proposes changes.                              | Stage reviewed changes only. OPOS remains authoritative.                                                                          |
| B · Spreadsheet until first publication | The organiser maintains the schedule in the sheet until the first release.  | Import leaves B in place. P3 changes to A only with explicit handover and successful first release in the same transaction.       |
| C · Continuing spreadsheet              | The organiser supplies successive revisions from the selected sheet source. | Keep that source. Review local differences. A one-release exception never transfers ownership.                                    |
| D · External system                     | The named partner supplies a revision through an agreed channel.            | Only an authorised org can stage the revision. Reject an unconfigured channel. The partner gains no editing or publication grant. |

**I2 · A05, B09.** A change of source requires an impact preview and explicit confirmation.
List affected mappings, pending edits, conflicts and partner responsibilities. Preserve every
OPOS ID, draft, public version, cast, like and booking. Retire the old source from active
matching without repointing its keys. Invalidate previews from the previous source revision.
A switch between two spreadsheets is a source change even if both use mode C. A source
change cannot change who allocates seats. A failed or rehearsed release never commits B to A.

### Matching an occurrence

**I3 · B02, B03.** Resolve one occurrence at a time in the authorised tenant and edition.
Apply the [matching rules](../briefs/0004-programme-across-convention-scales.md#item-identity-across-imports)
before comparing content. Public codes such as W-17 in the pilot stand for fixture identities.
Production files use the stable OPOS UUID. Never assign a caller-supplied UUID to a new item.

| Input                                                              | Result                                                                                                                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Known OPOS ID in this edition                                      | Target that occurrence. If the external key is new, show the proposed binding and confirm it with the row.                                               |
| Invalid, unknown or out-of-scope OPOS ID                           | Reject the row with the same safe reason. Do not fall back to another key, create an item or reveal a foreign match.                                     |
| OPOS and scoped external IDs resolve to different items            | Flag both identifiers as conflicting. Change neither item nor mapping.                                                                                   |
| No OPOS ID and a known external ID                                 | Use only the mapping for this tenant, edition and source. A source type alone cannot identify a mapping.                                                 |
| No reliable ID                                                     | Suggest candidates using title, time, description and speaker credits. Require the editor to select an existing run or explicitly create a separate one. |
| Repeated external key or multiple rows resolving to one occurrence | Mark every colliding row for correction, including collisions discovered after manual matching. Never take the last row silently.                        |

A changed day or title keeps the same identified occurrence. Two identical titles can be
independent runs. Reordering the sheet cannot change identity. A reserved ID may identify
its existing item only. Protect cancellations and migrated data under P1. Give each new run
a fresh ID, with none of the source run's private data, likes, bookings or speaker accounts.

### Preview and application

**I4 · B04, B07.** Preview never writes programme content or publishes a version. Show the
input row, resolved target, saved value, proposed value, reason and next action. Recompute
the preview after changing the file, worksheet, delimiter, column mapping, source or a match.
Keep missing items separate from row results. Repeated previews must leave programme counts
and revisions unchanged.

| Result                 | On confirmation in MVP 1                                                                                                                                                                             |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New                    | Create once after explicit identity confirmation, P1 validation and the limit check. When eligible additions exceed capacity, create only the editor's confirmed selection. Return each new OPOS ID. |
| Changed                | Apply only the reviewed fields to the latest eligible draft. Keep all other fields.                                                                                                                  |
| Unchanged              | Leave the revision untouched. Where a new source key was explicitly confirmed, persist the binding once without editing content.                                                                     |
| Needs a match          | Skip until the editor confirms a match or a separate occurrence.                                                                                                                                     |
| Invalid or conflicting | Skip the entire row, including any proposed binding. Show the supplied and permitted local values for correction in the current review.                                                              |
| Missing from file      | Report separately. A partial export can omit other blocks. Never hide, delete, cancel or remove links from an omitted item.                                                                          |

**I5 · B04, B07.** Compare against the supplied source version or known export baseline and
the current P1 revision. A newer local change that the row would overwrite blocks the entire
row, even if another field is safe. When the version is missing, warn the editor and require
review of differences against the current draft. Never invent a baseline. Identical current
values are a no-op. A version from a different edition is invalid. The public release number
alone cannot detect edits saved after publication.

On apply, recheck access, source revision, target identities, draft revisions and capacity
under the tenant write lock. Skip a row that became stale since preview. A changed source,
lost grant or different edition invalidates the entire operation. Never silently add rows
that were ineligible at preview. Reverting an imported title to its baseline clears just
that difference. Preserve pending moves, manual conflicts and independent corrections.

**I6 · B01, B06.** Count each distinct ID once across saved and public items. Enforce the
edition's limit, initially 1,000 items, and the ten-speaker default. At the limit permit
corrections and refuse new identities. Report every refused row. Validate fields through
P1, including title length and offset timestamps. Save representable impossible intervals
with publication blockers and warn on similar room or speaker labels. Distinguish such
saved findings from malformed input. P3 rechecks the combined result before release.

**I7 · A04, B08.** Return created, changed, unchanged, unresolved, invalid, conflicting
and deferred counts with a row-level result. Distinguish the limit from an editor's choice
to defer. Each nonblank input row has one outcome.
List omissions separately. A successful import changes no public data, version number,
calendar, door sign, notification, grant, review, reservation or waiting position. An
imported occurrence can later acquire cast, room and booking rules under the same ID.
If the source key or occurrence is no longer available, report a conflict. Never silently
replace a deleted or cancelled occurrence with a new one.

### Choosing new occurrences at the limit

**I9 · B01.** Apply [ADR 0211](../adr/0211-let-editors-select-new-programme-items-at-the-edition-limit.md).
Calculate the remaining allowance as the configured edition limit less distinct existing
occurrence IDs, with a minimum of zero. Count a published item with a pending edit once.
Only eligible new occurrences consume that allowance. Updates, unchanged rows, duplicates,
invalid rows, unresolved matches and conflicts consume none.

- If all eligible additions fit, keep the normal confirmation without an extra selection step.
- Otherwise show the limit, current usage, remaining allowance, safe updates, eligible
  additions, excess and selected count. Start with no automatic choice of new items.
  Permit fewer than the maximum, including updates alone. At zero allowance keep safe
  updates available. If there is nothing to apply, offer the deferred file and a way back.
- Let the editor select individual rows, all matching rows across pages or the first N
  matching rows in the displayed order, where N is the remaining allowance. Filter by
  block, day, room and format. Show the total selected even when filters hide rows.
  Changing the sort or filter cannot change an existing selection. If a bulk selection
  exceeds the allowance, show the excess and require adjustment before confirmation.
- Allow the organiser to defer the import and contact the OPOS admin about an increase.
  No request reserves capacity or raises the limit. F12 owns measured increases.

For example, with 950 distinct IDs and a limit of 1,000, a sheet with 200 safe corrections
and 80 eligible new runs leaves room for 50 additions. Selecting 50 applies 250 rows and
defers 30. Choosing corrections only applies 200 and defers all 80. No deferred row receives
an OPOS ID, mapping or draft until it is actually imported.

### Import retention

**I10 · E05, E06.** Follow [ADR 0212](../adr/0212-expire-programme-import-data-by-purpose.md).
Discard the uploaded file after parsing. Bind each temporary record to the submitting
account, tenant and edition. Measure elapsed time on the server. At the deadline the
record is unavailable even if physical cleanup is still pending.

| Purpose                             | Deadline                                                                        | Available until then                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Unconfirmed preview                 | 24 hours from creation, ending earlier on replacement or successful application | Normalised review values, mappings, decisions, findings and downloads for the current review.                                             |
| Deferred download after application | 24 hours from successful commit                                                 | Only the permitted fields and source keys needed to rebuild the deferred file. Keep nothing if no rows were deferred.                     |
| Receipt and redacted report         | 30 days from successful commit                                                  | Confirmation identity, source revision, counts, row outcomes, assigned IDs and the minimum error metadata for recovery. No cell contents. |

Review changes, reads, downloads and retries never reset a deadline. An application
that fails leaves the original clock running and starts neither post-commit period.
On success close the review and discard its remaining values in the same transaction.
For example, applying after 23 hours still gives the editor 24 hours to download deferred
rows. A preview with no application gets no extra download period.

Require current access even for a retry. After the receipt expires, refuse the old
confirmation even if its data has already been purged. Only a fresh preview and explicit
confirmation can authorise another write. Expiry never removes programme items, external
mappings, likes or releases.

### Example from UC-04

Use the [UC-04 fixture](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-04--import-without-guessing)
in A/E1. Start with the public version v3. In the first preview, stage the corrected W-17
title and confirm W-18 as a separate run. Skip P-02 because of its local edit. Report L-09
and R-12 as missing. Expect one creation, one change, one conflict and two omissions.
Reapply the same input. W-18 still exists once. Revert the imported title to Cartography.
The unrelated P-02 edit and W-18 survive.

In a fresh run, save W-17 at 14:30 and import its new title with the original 14:00 slot.
Neither value from that row takes effect. A valid correction to another item still enters
the draft. Resolve the stale row in the source or through a reviewed P1 correction. Only
P3 can make the new programme public.

## Shape

### File formats and column mapping

**I8 · MVP 1.** Follow [ADR 0210](../adr/0210-import-programmes-from-tsv-csv-and-xlsx.md).
An editor can download a versioned XLSX template with column names, required fields and
instructions, or use an existing sheet. Apply I1–I7 to the same normalised values across
all three formats. A file's row count does not determine how many new occurrences it adds.

| Input | Proposed handling                                                                                                                                                                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TSV   | Read UTF-8 tab-separated text. Preserve empty cells and quoted values.                                                                                                                                       |
| CSV   | Read UTF-8 text with a comma or semicolon delimiter. Show the detected delimiter and let the editor correct it. Require a choice when ambiguous.                                                             |
| XLSX  | Let the editor select the worksheet when several are available. Preview the selected sheet only. Preserve text identifiers including leading zeros and show interpreted dates in the convention's time zone. |

Show source headings and sample values alongside the target fields. Suggest matches and
let the editor map or ignore columns before generating the row preview. Require an unambiguous
mapping for each supplied field. Never silently map two columns to one target. Show missing
required values and how to complete them. Bind confirmation to the file, parsing choices,
mapping and preview revision. Reject a previous confirmation after any change.

The public OPOS export keeps its restricted field set even if a column is renamed in the
mapping screen. Do not offer ignored public display fields as editable inputs in that flow.
Keep a working export and an error report separate from the public download.

### Exchange layouts

Provide an editable import template and distinguish it from the public OPOS export.
The prototype's short TSV and example labels are rehearsal inputs. The following proposed
MVP 1 contract makes a complete first schedule possible while keeping the public round trip
narrow. Validate the template against the [organiser sample](../briefs/0004-programme-across-convention-scales.md#11-checks-with-real-people)
before acceptance.

| Input                    | Fields and interpretation                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editable schedule        | TSV, CSV or XLSX with the OPOS template headings or an explicit mapping. Explicitly identify the edition and source in the authenticated request. Columns include optional OPOS UUID and external ID, title, description, start and end, building and room, mode, language, block, topic, format, public speaker credits and permitted entry information. Carry an export revision when known. |
| Public OPOS export       | Recognise the declared export layout. Use the OPOS ID to find the item and title as the sole editable content. Read edition and release version for validation. Never apply displayed times, room names, cancellation labels, counts or speaker data from this file.                                                                                                                           |
| Corrected working export | Include the OPOS IDs assigned on apply, permitted scoped source keys, the draft revisions and editable public content for the selected edition. Clearly label it as working data. A round trip without edits changes nothing.                                                                                                                                                                  |

A new run needs the required P1 values. If an input supplies only a title, request missing
values before staging. Never borrow a time from another run. An omitted column preserves
the saved value. For optional values, distinguish an explicit clear from an absent value
and show the effect before confirmation. Keep building and room together and apply P1's
route-clearing rule. Use the convention time zone for display and unambiguous offset times
in the editable exchange. Never translate user data when switching the panel language.

Reject unreadable or unsupported files. Resolve duplicate headings and ambiguous mappings
before applying any row. Report malformed individual rows separately where boundaries are
known. For text input handle a byte order mark, CRLF and LF, escaped quotes, delimiters
inside quoted cells, empty fields and Polish characters. Treat values as inert text.
Never follow links, execute formulas or interpret markup. Escape formula-like values on
export and test reversible round trips, including a literal leading apostrophe.
Exclude email addresses, private notes,
account IDs, contacts, reviewer data and rosters from these exports.

Validate the file content as well as the declared format. Bound upload size, expanded XLSX
content, worksheets, rows and cells separately from the edition's item limit. Reject macro
content. Never evaluate formulas or fetch linked data. Flag a mapped formula cell for
replacement with a literal value instead of trusting a cached result. Apply the same safe
text handling to the template, working export and error report. Check the chosen parser
against the [dependency licence policy](../adr/0088-allow-dependencies-only-under-listed-licences.md)
and the workspace version policy before adding a dependency.

### Proposed persistence

| Relation              | Level and invariant                                                                                                                                                                                                                                                                    |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Programme source      | Edition. Store the authority mode, stable source identity and revision. Keep a single active authority per edition. Distinguish the authority from the supplier of an imported file.                                                                                                   |
| External item mapping | Edition. Unique by tenant, edition, source identity and external ID. Bind to the P1 occurrence in that same edition. A source change cannot reassign an old key.                                                                                                                       |
| Import preview        | Edition and submitting account. Bind a short-lived review to its exact input, parsing options, column mapping, source revision, target revisions, selected row IDs, unresolved choices and expiry. Store only the normalised values needed for review. Invalidate superseded previews. |
| Deferred rows         | Edition and submitting account. Bind permitted rows to the committed import and their own fixed expiry.                                                                                                                                                                                |
| Import receipt        | Edition and submitting account. Persist the confirmation identity, committed time, expiry and I10 recovery data.                                                                                                                                                                       |

Use tenant-first indexes, named constraints, composite tenant and edition foreign keys,
standard IDs and timestamps. Enforce one application per confirmed preview in the database.
The receipt and successful draft writes commit together. A lost response can be recovered
with the same preview identity after checking authorisation. An expired, unapplied preview
requires another comparison. Keep only the row location, field identifier and reason code
needed to regenerate error reports from the receipt after preview cleanup. The retry
result survives that cleanup. Never use a receipt to resurrect a deleted draft or reapply
a superseded revision.

For a separate upload, use the OPOS ID or the scoped mapping first. A row with neither
identifier must return to the match step. Show the prior decision for a recognised unchanged
input. Reuse an existing occurrence only after validation. A deliberate separate run requires
fresh confirmation. A row number alone never binds two uploads. Keep the assigned identifiers
in the working export so later imports can disambiguate equal titles.

P2 adds no inferred mapping to legacy data. Existing editions keep their P1 identities and
disclosure rules. Use the OPOS default where no source is configured. Require explicit
confirmation before taking over a known spreadsheet or partner source. Test forward migration,
a retry and rollback with the last compatible P1 build. Stop new applications and drain active
writes before rollback. Preserve committed draft changes, mappings and unexpired receipts.
Keep I10 cleanup running through rollback. Enforce source restrictions and keep legacy
direct writes disabled.

### API and transactions

Use the tenant header `X-Tenant-Slug`. Paths below are relative to `/editions/{editionId}`.
All operations require edition-wide programme write access and the appropriate rollout scope.
The working export contains draft information. Keep the public export on the published path.

| Proposed operation                   | Result                                                                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/program-source`                | Current authority, supplier identity, revision and available actions.                                                                                                |
| POST `/program-source/preview`       | Review the impact of switching authority without changing it.                                                                                                        |
| PUT `/program-source`                | Confirm against the reviewed revision. Refuse a stale impact review. Keep the B-to-A first-release handover inside P3.                                               |
| GET `/program-imports/template`      | Download the current blank XLSX template and guidance.                                                                                                               |
| POST `/program-imports`              | Validate the file, parsing options and mapping. Return the preview ID, expiry, version, counts, candidate matches, row findings and omissions. No programme changes. |
| POST `/program-imports/{id}/review`  | Validate choices and supplemental values. Bind the exact selected row IDs to the revised preview. Return current counts and collisions across the file.              |
| POST `/program-imports/{id}/apply`   | Confirm one reviewed revision. Return the committed receipt or the identical prior result for a retry of the same confirmation.                                      |
| GET `/program-imports/{id}/result`   | Return an authorised receipt after a lost response.                                                                                                                  |
| GET `/program-imports/{id}/errors`   | Download the authorised error report for the current review or receipt while it remains available.                                                                   |
| GET `/program-imports/{id}/deferred` | Download the eligible new occurrences left out of the reviewed selection, or those actually deferred after confirmation, until the applicable I10 deadline.          |
| GET `/program-imports/export`        | Download the corrected working sheet from a consistent view of this edition.                                                                                         |

Apply the [API conventions](../ARCHITECTURE.md#api-conventions) for JSON file intake,
`takesFile`, `@TakesFile`, size and rate limits. Check access before receiving the file and
again in the transaction. Never hold a transaction open for the upload, a remote system
or the editor's decision. Check the whole file for duplicate targets before applying rows,
including duplicates crossing preview pages. Discard the raw upload after parsing. Do not log
file contents, cell values or credentials.

The API validates all choices from the stored preview. Confirm the preview revision and use
the current tenant transaction and write lock. Classify conflicts before mutation. Recheck
the actual limit and distinct item count, including for a preview that originally fit.
If the eligible selection no longer fits, return 409 with updated counts. Do not write drafts,
mappings or a success receipt. Keep the selection visible for revision and let the editor
confirm a smaller selection or updates only. Never truncate the selection or fill freed
capacity automatically. For a retry, check access and return the existing receipt for
the same committed confirmation before testing capacity again.

Commit the eligible confirmed subset, mappings and receipt atomically. An unexpected database
error rolls the transaction back. No partial success receipt survives. On simultaneous apply requests return
one outcome and one set of new identities. Reject a changed confirmation under a consumed ID.
An editor cannot bypass an unresolved row by sending a different ID in the apply request.

Use the existing error envelope. Distinguish invalid input (400), unavailable or foreign
resources (404), stale or expired reviews (409), a file over the limit (413), an unsupported
file type (422) and rate limits (429) from a valid preview with row errors. Never return
success for a failed transaction. For a partially applied file, identify the applied and
skipped rows explicitly.

### Panel

Enter Import from the edition programme area. Offer the XLSX template, file selection,
column mapping and a preview table with visible source and target edition. Let the editor
inspect the headings locally. Submit the file and mapping together for server validation.
Resubmit the file for a fresh preview if the mapping changes. Make the comparison for each unresolved
row reachable by keyboard. Show candidates with enough context to distinguish repeated runs.
Keep the proposed and saved values, reason and correction path together. An editor can
abandon a preview without altering the schedule.

Show each applicable expiry time with its time zone. Provide a way to resume the active
review and recover the result after reload. After expiry explain which data is unavailable
and offer a fresh upload. Keep an unexpired receipt accessible after the download expires.
Show separate counts of updates and selected additions in the confirmation action. Disable
it for an empty or over-limit selection. Keep the controls usable with a keyboard and on a
phone. Announce count changes. Notify the outcome and link to the affected P1 items,
the corrected export and a way to retry corrected rows. Offer a downloadable error report
before and after confirmation, including when no row is eligible. Identify the source row
and worksheet where applicable, the mapped field, reason and suggested correction. Report
file-level failures in the panel when rows cannot be read. Avoid raw values and private data
in the report. Recheck access for each download. Preserve filters and focus on return.
Use shared UI, page titles, English source messages and the Polish catalogue. Keep controls,
errors and results reachable by keyboard and at 360 px. Announce results, including partial
success, without relying on colour. The separate release action belongs to P3.

Keep the deferred file separate from the error report and the working export. Generate it
from the reviewed, permitted editable fields and source keys. Exclude applied rows, errors,
unresolved matches and private data. Use the same safe file handling and access checks as
for the working export. Offer the download even if nothing can be added. Show when it expires.
After expiry a receipt alone cannot reconstruct the file. Reimport requires a fresh preview,
identity checks and a new limit check.

### Seed and delivery

Extend the [seed](../../packages/db/src/seed.ts) with deterministic P1 occurrences and
source mappings for matching, conflict and omission. Include two sources reusing an external
ID, two editions in one tenant and a second tenant with similar codes. Run the seed twice.
Use isolated test fixtures for limits, uploads, retries, destructive actions and races.
Keep schema migrations, grants and verification together. The
[feature checklist](../ARCHITECTURE.md#adding-a-feature) applies.

## Tenant isolation and permissions

- Enforce [tenant isolation](../ARCHITECTURE.md#tenant-isolation) on every new relation,
  including previews and receipts. Force RLS, use `tenant_isolation` and the tenant transaction.
  Bind both the source and item to the same parent. Grant only the required operations and
  editable columns to `opos_app`. Verify the privileges and triggers. No global, admin,
  public or browser database access to import data.
- Restrict the API cleanup job to a bounded scan of due identifiers under the
  [job rules](../ARCHITECTURE.md#api-conventions). Register the identifier-only read in
  the architecture and database verification with implementation. Skip suspended tenants
  and catch up on resumption. Recheck each deadline under the tenant lock and delete only
  the expired records. Multiple workers and retries must be safe. Access checks never
  depend on the job running.
- **A07.** Require `@RequireEdition('program', 'write')` and the P1 rollout checks on
  every operation. A head can act in the enabled scope. Programme read, tickets, partner
  access, an admin role and a block-only grant confer no import authority. Restrict a
  review, deferred file and receipt to the submitting account under its current grant.
- Verify access before returning candidates, counts, conflict values, receipts or files.
  Reject unauthenticated callers with 401 and unauthorised callers with 403. Under an
  authorised parent, return 404 for another scope's review or receipt. Never use a
  foreign row ID as an existence check. Revocation between preview and apply prevents
  the write. Test a suspended tenant, expired membership and repeated access after logout.
- Remove temporary import data on expiry and account deletion. Honour edition and tenant
  deletion and the approved retention policy. Account deletion must not delete unrelated
  programme items or recreate contacts from an old file. A P1 migration baseline, contact
  restriction or cancellation cannot be cleared by importing a row.

## Tests

### Playwright acceptance

[UC-04 in the prototype](../../e2e/programme/publication.ts) runs on seven conventions,
in guided and full mode, on desktop and a touch phone. It covers the preview, repeat import,
publication and public download. The [access matrix](../../e2e/programme/access.spec.ts)
checks screen exposure. [TP-20](../../e2e/programme/roles.spec.ts) illustrates the limit
boundary. The prototype cannot verify database atomicity, production capacity or real grants.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-04 '
~~~

Write the following product cases first in `e2e/specs/programme-import.spec.ts` using
[fixtures](../../e2e/fixtures/index.ts) and [UI helpers](../../e2e/fixtures/ui.ts).
Use separate sessions and real file selection and downloads. Name tests with the accepted
spec, rule and UC. Exercise desktop and `@mobile`, both panel languages and keyboard
navigation. Until P3, assert that the existing public response stays unchanged. Add
release and portal checks when those slices are available.

| Case  | Actors and source           | Observable result                                                                                                                                                                                                                                                                |
| ----- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2-01 | TP-09, TP-01 · UC-04        | Apply the worked example twice. Check the receipt, preserved P-02 and missing items, one W-18 and unchanged public v3.                                                                                                                                                           |
| P2-02 | TP-09 · UC-04, QA-08        | Resolve R-12 by its scoped external key. Revert only W-17's imported title. Reorder and retitle two runs. Keep their UUIDs, links and likes.                                                                                                                                     |
| P2-03 | TP-09, TP-12 · UC-04        | Supply disagreeing IDs, a foreign ID with a valid local key, duplicate targets and identical external IDs in two sources. Reject unsafe mappings and reveal no foreign values.                                                                                                   |
| P2-04 | TP-09 · UC-04               | Compare two suggested runs by keyboard. Confirm one match and explicitly create a different run. Reopen the working export and verify stable identities.                                                                                                                         |
| P2-05 | TP-09, TP-16 · UC-04, UC-16 | Change the time in a second session after preview. Apply the first preview. Skip the entire stale row, keep the newer time and import another safe correction.                                                                                                                   |
| P2-06 | TP-15, TP-09, TP-19 · UC-04 | Exercise all four authority modes. Invalidate an old preview on handover. A failed first release preserves B. With P3, successful confirmation changes B to A once. A partner cannot publish.                                                                                    |
| P2-07 | TP-09, TP-15, TP-12 · UC-04 | Revoke write after preview. Try apply, receipt, download and a direct link as the previous editor, another edition and another tenant. No leak or write.                                                                                                                         |
| P2-08 | TP-09 · UC-04, QA-32, QA-33 | From six items add 994 and refuse the next new ID. Edit an existing item at capacity. Check the working export for exactly 1,000 distinct IDs.                                                                                                                                   |
| P2-09 | TP-09, TP-02 · UC-04, UC-18 | Round-trip a numbered public export. A title correction cannot change displayed times, room, speaker, private data or the published schedule. Verify the corrected public file after P3.                                                                                         |
| P2-10 | TP-09 · UC-04               | Lose the apply response and retry. Recover one receipt and one new occurrence. Expire a different preview. Refresh and recheck all matches before a new confirmation.                                                                                                            |
| P2-11 | TP-09 · UC-04               | Preview a malformed file and a valid file containing malformed rows. Check the file error, per-row recovery, missing-version warning, focus and final counts.                                                                                                                    |
| P2-12 | TP-09, TP-01 · UC-04, UC-01 | Reimport a protected legacy item, a cancelled run and an omitted block. No accidental publication, deletion, cancellation reversal or notification.                                                                                                                              |
| P2-13 | TP-09 · UC-04               | Download and fill the XLSX template. In fresh fixtures compare the same schedule in TSV, comma CSV, semicolon CSV and XLSX. Check Polish text, interpreted times, matched identities and identical preview outcomes.                                                             |
| P2-14 | TP-09 · UC-04               | Map a custom sheet, ignore an extra column and correct an ambiguous mapping. Change the worksheet or delimiter and refuse confirmation of the old preview. Verify the public export still imports only IDs and titles.                                                           |
| P2-15 | TP-09, TP-12 · UC-04        | Download the error report for a blocked preview and a partial import. Locate and correct the affected rows, retry without duplicates and deny a download in another edition or tenant.                                                                                           |
| P2-16 | TP-09 · UC-04, QA-32        | With 950 of 1,000 IDs, preview 200 updates and 80 additions. Filter across pages, select 50 and change the sort. Check that the same 50 runs remain selected. Confirm and verify 200 updates, 50 additions and 30 deferred rows. Repeat with updates only and at zero allowance. |
| P2-17 | TP-09, TP-16 · UC-04, QA-33 | Consume two places in a second session after selecting 50. Show 48 remaining, preserve the selection and refuse a silent partial import. Confirm 48, verify the receipt and retry without duplicates.                                                                            |
| P2-18 | TP-09, TP-12 · UC-04        | Download only the deferred rows. Deny a foreign download. After capacity becomes available, preview and import the file again. Verify one new ID per selected run and no changes to previously applied rows.                                                                     |
| P2-19 | TP-09 · UC-04               | Resume at hour 23, change the selection and download. At hour 24 verify that the review, files and apply action expire together. Start a fresh review.                                                                                                                           |
| P2-20 | TP-09 · UC-04               | Apply at hour 23 with deferred rows. Recover the result after reload. Download just before 24 hours from commit. At the deadline only the receipt and redacted report remain.                                                                                                    |
| P2-21 | TP-09 · UC-04               | Retry just before day 30 and recover the same result. At 30 elapsed days refuse the old action and report. Check unchanged IDs and mappings after cleanup and a fresh comparison.                                                                                                |

### Unit and integration acceptance

| Area                       | Required evidence                                                                                                                                                                                                                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parsing and contract       | Test I8 across TSV, CSV and XLSX. Cover both CSV delimiters, ambiguous headers, invalid mapping, encoding, literal leading zeros, quoted text, date systems and offsets, empty input, explicit clears and safe round trips.                                                             |
| Workbook and report safety | Reject unsupported, malformed, oversized or macro-bearing files. Test expanded workbook limits, formulas with cached results, external references, safe report cells, accurate source row numbers and redaction.                                                                        |
| Identity and revisions     | Table-test I1–I7. Include an invalid OPOS ID with a valid external match, two titles that match equally, original times 14:00 and 14:30, unchanged data, an older public file and an unversioned correction.                                                                            |
| Database and grants        | Extend the database invariant, RLS, seed and privilege tests. Try cross-parent references and account, tenant and edition deletion. Verify no raw file, contact details or foreign candidates are retained or logged.                                                                   |
| API                        | Cover every route in [route needs](../../apps/api/test/route-needs.ts), [write races](../../apps/api/test/write-races.ts) and the programme integration suite. Verify the file intake guard, denial before disclosure, expired reviews, a changed source and access loss during upload. |
| Concurrency and recovery   | Race P1 against apply, two applies of one review, two mappings for one source key and two new rows for the last available ID. Inject a failure between draft and receipt writes. Verify stored counts, key ownership, rollback and retry.                                               |
| Limits and publication     | Compare ten and eleven speakers under P1 rules. Measure a representative import at the edition limit. Check B-to-A handover and the release in one P3 transaction. Confirm the previous release, schedule and notifications survive a failed handover.                                  |
| Overflow selection         | Test I9 below, at and above the limit, including mixed updates and additions, duplicate rows, invalid and stale matches, hidden selections and a forged row ID. Race another import and a P1 creation. Verify that no subset is chosen by file order without an explicit action.        |
| Retention                  | Use a controlled clock for I10 boundaries, including a daylight saving transition, failed commit, lost access, delayed cleanup, two workers, suspension and resumption. Check deletion, redaction and stale retries before and after purge.                                             |

Run API and full-stack E2E tests separately. Complete the [pilot checks](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
with a representative anonymised sheet, including a late addition, a missing block, two
identical titles, a repeat, a cancellation and an edit during import. Record the observed
result and discrepancies. A rehearsal cannot open the module or publish a version.

## Out of scope

P2 supplies draft reconciliation. [P3](0038-programme-releases.md) publishes full releases
and urgent corrections.
P4–P6 deliver public views, schedules and notices. S1 owns cast accounts and contact
management. F3 adds field-by-field and bulk conflict resolution and partner suggestions.
F12 owns measured limit increases. Production partner connectors, direct Google Sheets synchronisation,
changes to booking authority, automatic cancellation on omission and automatic publication
are outside P2.
