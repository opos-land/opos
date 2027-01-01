# Programme occurrences and draft editing

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 1, P1](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
- Decisions: [0018](../adr/0018-start-every-change-of-code-with-its-test.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0207](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md), [0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md) and [0133](../adr/0133-hide-the-programme-in-the-portal-and-the-panel-until-it-is-rebuilt.md)

The programme owner supplied the P1 rules in the brief. The [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
distinguishes agreed decisions from working defaults. The proposed storage, routes and migration
below need review. Acceptance by the owner and the team precedes implementation.

## Goal

An org with write access can create a programme item, schedule another run and correct the
saved draft without changing what attendees see. A second editor can recover from a stale
save without losing either person's work. Every existing item keeps its identifier, links,
speaker associations and likes. A reader can inspect the saved draft without changing it.

This supplies the item editing and isolation parts of [the MVP flow](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)
and the identity used by P2 import and P3 publication. On the [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline)
the programme is hidden pending its rebuild. Validate the new panel in an isolated test build.
Restore access through the [controlled rollout](#controlled-rollout) once ADR 0209 replaces ADR 0133.
P1 alone does not make an edition or its programme public.

## Business rules

### Identity and scope

| Rule               | Observable result                                                                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1 · A02, B02      | One programme item is one occurrence in one edition of one tenant. Allocate an immutable OPOS UUID on first successful creation. A human code can come later. A title, code, row number or slot never identifies an item for a write.                                          |
| R2 · B02, B08      | Changing the title, day, time, building or room preserves the UUID and original link. A second run gets a fresh UUID and independent content. No shared series, likes, reviews, reservations, waiting positions, external mappings or confirmations pass to the copy.          |
| R3 · B01           | Count distinct item IDs across drafts and public data once per edition. The default is 1,000 items and ten speakers per item. At the limit edits remain possible. Reject creation and duplication without partial rows. Existing data above a limit is reported and preserved. |
| R4 · A05, B03, B04 | Respect the edition's single authoritative source. OPOS is the default. A manual correction cannot take over an external source or publish a change. P2 maps IDs within tenant, edition and source. An invalid OPOS ID cannot fall back to another match.                      |
| R5 · A04, B08      | Only saved changes enter the shared draft. Neither saving nor previewing changes public content, public timestamps, links, likes, schedules, exports or notifications. A cancelled occurrence retains its identity and is read-only here.                                      |

A repeat starts from the source's editable programme content. Review the new slot, place and
entry instructions independently. Give it a new link identity and no publication state. Public
speaker credits can be text in MVP 1. Never create an account association, copy a contact or grant
speaker access by copying a label. S1 owns cast management. Preserve existing speaker relations
on the source.

For the [source models](../briefs/0004-programme-across-convention-scales.md#programme-source), respect
spreadsheet authority until the confirmed first release, continuing spreadsheet authority and
external authority. Keep any local exception within the approved scope. P1 must refuse an
unsupported edit and keep the existing source. A source change, handover or omitted
row never deletes an occurrence. [P2](0037-programme-import-and-reconciliation.md)
owns reconciliation and P3 owns the release check.

### Editing and validation

- **R6 · B05, C01, C02.** Store title, description, start and end, item language, mode,
  block, topic, format, age and content warnings where supplied. Keep user text unchanged
  by interface translation. Interpret local times in the convention's time zone, including
  online items. A run crossing midnight has an explicit end date. Preserve the actual instants.
- **R7 · B05, A08, B09.** Keep building and room labels together for an on-site item.
  Carry optional floor, directions and accessibility details. A move clears the old directions
  and accessibility details unless the editor supplies replacements. Distinguish missing
  information from an accessible route. Online delivery needs no physical room. Record public
  entry instructions separately from internal responsibility. Default to no sign-up. For
  external sign-up preserve the provider, opening time, link or on-site instruction and
  responsible team. Neither a link nor a draft allocates a place.
- **R8 · B06.** Reject a malformed request. Keep the existing trimmed title length of 3–200,
  nullable description up to 5,000 characters and valid offset timestamps. Save a representable
  but impossible interval, including equal start and end, with a blocking finding. Preserve
  the editor's exact input for correction. Flag overlapping slots with similar speaker or
  room labels for review. Touching endpoints do not overlap. Text alone cannot prove a
  conflict. P3 must revalidate the resulting schedule before any release, including an urgent
  correction. An unrelated invalid draft does not block a valid urgent change.
- **R9 · B07.** Two editors may work at once. Unsaved fields and slot selections belong to
  the current editor. Keep them through in-session navigation and language changes within the
  same authorised context. Never reveal them to another session or account. A stale save
  changes nothing. Show the editor their attempted values and the current saved values.
  Allow explicit reload or a reviewed resubmission preserving unrelated changes. No silent
  last writer wins, edit lock or forced overwrite.
- **R10 · A04.** Distinguish an unpublished draft, an unchanged existing item and pending
  changes on an existing item. The draft filter includes new and changed items. Reverting
  one field removes only that difference. Discarding pending edits restores the last
  baseline without deleting the occurrence. Only a never-published draft without protected
  references can be deleted. Confirm irreversible loss in a modal naming the item, the
  changes lost and the inability to undo. Cancellation of a published run belongs to P3.

### Migrated occurrences

**R11 · A04, B08.** Apply [ADR 0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md).
Migration preserves each occurrence's UUID, links, speaker associations and likes. It creates
no publication, version number, public timestamp, change entry or notification.

| State at migration         | Public behaviour before the first P3 release                                                                                              | Editing and deletion                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Migrated, publicly visible | Keep serving the same content at the original link while the edition remains public and the tenant is eligible. Saved edits stay private. | Review and edit the draft. Protect the original occurrence from permanent deletion.              |
| Migrated, hidden           | Keep it out of public reads, exports and schedules, even after the edition becomes public. Preserve existing likes privately.             | Show the origin and the need for review. Apply the same deletion protection, even with no likes. |
| Created after migration    | Keep it private until publication.                                                                                                        | Apply R10 to a never-published draft with no protected references.                               |

Show origin and current visibility separately from pending edits in the panel. Let an authorised
org compare migrated content with the proposed version. Reviewing, saving or discarding a
change never publishes it or removes its protection. Ordinary account, edition and tenant
deletion rules still apply.

The first explicit full programme release by an authorised editor in P3 starts at version 1
for that edition. Show the complete proposed release for review before confirmation. An urgent
correction requires an existing numbered release. Publishing the edition alone cannot release
unverified programme content. Hiding an edition and publishing it again before version 1 cannot
restore unverified content, including an item that was visible at migration. Once released,
only the approved public version can reappear. Keep later drafts private.

### Controlled rollout

**R12 · A02, A07, A10, C06.** Follow [ADR 0209](../adr/0209-reopen-the-programme-through-staged-pilots.md).
Check stage availability for the tenant, configuration for the edition and authority for the
requested action on the server. An edition setting cannot exceed its tenant's stage. Opening
the module, inviting someone, publishing the edition and publishing the programme are separate
actions. Never publish by changing a rollout setting.

1. **Through P2.** Use isolated test accounts and data. Hide the new panel and portal routes,
   links, invitations and grant controls from users. Preserve stored grants on unrelated saves.
   A programme-only grant cannot open an edition yet. Keep the supported legacy reads under R11.
2. **After P1–P3.** Make the preparation panel available to selected pilot conventions.
   The head can enable an edition and manage programme grants. In that edition a valid programme
   grant alone can open the programme area at its own level. It opens no unrelated module.
   Recheck stored grants and expiry. Provide private release preview only. Refuse public
   publication and delivery even by direct request.
3. **After P4 and P5.** First allow authenticated organiser previews of the portal. Then
   allow invited testers to rehearse likes and schedules against isolated sample data.
   Protect previews, downloads and navigation. Do not expose protected content through server
   metadata, shared links, caches, anonymous APIs, real schedules or outgoing notices.
4. **After P6.** Rehearse import, editing, publication, a move and delivery end to end using
   a real or anonymised programme with an organiser. Use test recipients and keep the rehearsal
   outside public history. Require acceptance of P1–P6 and the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
   before opening to attendees. Check all four reference profiles, earlier flows, denials,
   accessibility with a regular screen reader user and no known critical defects.
5. **Public pilot and wider release.** Enable public release only for the selected conventions.
   For an enabled, public edition, show the rebuilt programme in the portal only after an
   authorised editor publishes a verified version. Use the same rule for direct item links,
   home and edition links, likes, schedules and change notices. Preserve existing legacy API
   visibility separately under R11. After a successful pilot and the general release checks,
   including the WCAG 2.2 AA audit, let other conventions opt in.

Record the stage, edition scope, build, observed results and unresolved issues at each opening.
If a stage must pause, stop further openings, refuse affected writes and close its previews
and entry points. Recheck open sessions and queued sends. Preserve drafts, releases, links,
likes, grants and prior working stages. Keep direct legacy writes disabled. Verify the last
safe public response and access denials before resuming. Never replay a publication or send
twice on reopening. Apply the same boundaries to MVP 2–4.

### Worked example

In A/E1, W-17 has a public Saturday slot at 14:00 in A, a like and a speaker. W-18 is another
run. P-02 has an unpublished title. TP-09 saves W-17 at 14:30 in C. TP-16 still has the old
revision open and attempts a title change. Show both versions. After reconciliation, retain
14:30 in C and the reviewed title in the draft. The old public link, personal schedule and
download still show 14:00 in A. W-18 and P-02 are unchanged. P3 can later publish just the move
and preserve both pending titles. The fixture labels are independent of database UUIDs.

## Shape

### Data and contract

The [current table](../../packages/db/src/schema/program-items.ts) requires the end after
the start. The [existing contract](../../packages/contract/src/program.ts) and
[repository](../../apps/api/src/modules/program/program.repository.ts) write those rows
directly. Keep that check on the public data. Use a separate editable row so R8 can hold
without weakening any public invariant.

| Relation                                         | Scope and proposed contract                                                                                                                                                                                                                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `program_item_drafts`                            | One persistent working row per occurrence, including unchanged items. Use `id` as the item UUID, `tenant_id`, `edition_id`, a positive integer revision, creation and update timestamps, the editable fields and the baseline needed to compare and discard changes. |
| `program_items`                                  | Keep the legacy UUID, tenant, edition, valid title, description and interval as the compatibility read model. P1 does not copy drafts back here. P3 owns future published snapshots and history.                                                                     |
| `program_item_likes` and `program_item_speakers` | Keep existing IDs, tenant and item keys, account associations, uniqueness and cascades. No rebuild from email or display name.                                                                                                                                       |
| `edition_memberships`                            | Retain `program_access`, expiry and all unrelated grants. The migration neither grants access nor changes which edition opens in the panel.                                                                                                                          |

Use the [schema helpers](../../packages/db/src/schema/columns.ts). Keep a unique
`(id, tenant_id, edition_id)` key on the working row, an edition foreign key on
`(edition_id, tenant_id)` and a tenant-first edition and time index. After backfill, bind the
compatibility row to the same working identity by all three columns. Prevent deletion of a
referenced working row and preserve cascading deletion of the whole edition. Validate the
final foreign key only when all writers are compatible.

Use a named check for a positive revision. Keep both timestamps as instants with time zone.
Use a strict schema for the editable metadata and the snapshot. Reject keys belonging to a
different module. Separate public instructions from the internal team responsible for updates.
Do not return the latter in a public DTO. Hold the item's baseline kind (new, legacy or
released) separately from its pending differences. A released item can still have pending
edits. Cancellation, supplied by P3, takes precedence over editability. Until P3, exercise
that condition with a fixture and keep the cancellation action unavailable.

Store the comparison baseline as a typed snapshot of editable content for existing items.
A new draft has no baseline. Preserve the difference between a legacy row whose publication
history is unknown and a P3 release. Avoid copying account-only data into snapshots. Derive
changed fields from the two values. An unchanged legacy item is never a new draft merely
because it lacks a P3 release number. P3 must advance the baseline and revision on publication
while retaining outstanding edits to other fields. Never expose the snapshot via public reads.

### Routes

Use the tenant header `X-Tenant-Slug` and the edition path. The proposed collection is
`/editions/{editionId}/program-item-drafts`. The item path adds `/{programItemId}`.
Use the [contract helpers](../../packages/contract/src/common.ts) and explicit response schemas.

| Operation            | Minimum `program` level | Behaviour                                                                                                                                                                         |
| -------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET collection       | read                    | Return the edition's summaries, state, findings and revision, ordered by start, title and ID. Filter by block or pending changes within the authorised edition.                   |
| GET item             | read                    | Return the saved editable values, differences from the baseline, revision, findings and allowed actions. Exclude account email, private notes and contact data.                   |
| POST collection      | write                   | Create a draft with a server-generated UUID and revision 1. For a repeat, also check the source ID and revision in this edition. Return 201 with the new item.                    |
| PATCH item           | write                   | Apply only supplied editable fields after checking `expectedRevision`. Return 200 with the saved row and findings. An unchanged save at the current revision leaves it unchanged. |
| POST item `/discard` | write                   | Check the revision and restore only the pending fields from the existing baseline. Preserve links, associations and the public row.                                               |
| DELETE item          | write                   | Check the expected revision and never-published state in the same transaction. Return 204 only for an eligible draft.                                                             |

Use strict input schemas. Reject invalid dates, unknown keys, supplied ownership or release
state and missing write preconditions with 400. A changed or discarded revision, a protected
item, an authority conflict or a limit reached returns 409 with a distinct error code. Re-read
through the authorised item route before comparing a conflict. After a lost create response,
reconcile the list before resubmitting. Never automatically repeat a creation on a timeout.

Perform each write in the tenant transaction under the existing tenant write lock. Recheck
authority, parent, state, revision and any limit there. Match the expected revision in the
update or delete itself. Increment once per committed change. Return no success for a lost
race. P2 imports and P3 releases must use the same revision discipline. If a correction
publishes only the room, take it out of the pending differences and keep a pending title.

### Panel

Use the edition's programme list under `/:tenantSlug/editions/:editionSlug/program`, its
`new` page and the item's own `:programItemId` page. Resolve the edition slug in the
selected tenant and send the resulting edition ID to the API.
Use a table with a keyboard-reachable row link, title, slot, building and room, state and
validation findings. Keep a return link and restore filters and focus. A repeat opens the
new page. It consumes no ID until saved. Do not edit inside the list. Explain read-only and
cancelled rows without displaying the prototype's persona picker or sample restrictions.

Show field validation next to its field. Notify every write outcome. A saved draft with
blocking findings must say that it was saved and identify the remaining publication problem.
Keep a failed submission available for correction while authority holds. On revoked access,
clear protected content and actions, show a safe way back and prevent stale navigation from
revealing cached content. Only the original authorised editor can recover unsaved input.

Use the panel's shared UI, page titles, English source messages and Polish catalogue.
Check accessible names, keyboard order, visible focus, announced changes, zoom and a 360 px
viewport. Keep confirmation and conflict actions reachable without obscuring fields.

### Migration and rollback

Target the schema and consumers on [develop at 9bbffec4](https://github.com/opos-land/opos/tree/9bbffec430f11541d9a08b5a1a9437f6438d7f40).
Recheck them on the actual integration base. The legacy schema records edition visibility,
not an item's publication history. Keep its current read path and eligibility checks. Never
infer a first publication time, release number, historical cancellation or prior room from
an edition flag, an update timestamp or a like.

**Compatibility window.** Apply [ADR 0207](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md).
In M0 check internal clients, scripts and external integrations against available usage
records. Record the cutover owner, affected operations and verified M1 rollback build
before M2. Coordinate migration or shutdown with each active writer. When no active writer
remains, proceed without a mandatory waiting period. After M4, verify stable operation and
confirm that callers have moved before removing temporary handlers. Keep the supported reads,
likes and schedule available throughout.

| Phase                | Action                                                                                                                                                                                                                                                                                               | Condition for proceeding                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0 · Inventory       | Identify legacy writers, clients, seed and all public, panel, engagement and schedule readers. Capture a consistent per-tenant and edition manifest of IDs, stored values, associations, grants and current public outcomes. Rehearse on synthetic or anonymised data.                               | Record the migration version and a recoverable backup. Demonstrate restore in isolation. Record counts and discrepancies without copying contact information into logs.                    |
| M1 · Compatibility   | Ship a compatible release that can keep the programme hidden and retire legacy direct mutations at cutover. Drain older writers before backfill. Cover create, patch, delete and speaker replacement by email, including old clients. Keep existing reads and account or tenant cleanup operational. | No direct programme writer can race the copy or bypass the new draft path. This release is the rollback target. Do not proceed if any writer is unaccounted for.                           |
| M2 · Expand and copy | Add the working table, grants and indexes in forward migrations. Copy by tenant, edition and UUID with the mapping below. Keep P1 writes closed. Check each batch in a consistent transaction. Resume only missing identities.                                                                       | Repeating the copy makes no change. Fail on the same ID under a different parent or on differing source and initial working values. Do not overwrite an existing revision.                 |
| M3 · Reconcile       | Compare both directions by key and value, including the associations and grants. Recheck legitimate concurrent likes and deletions at a common snapshot. Validate constraints and remove obsolete write privileges once unused.                                                                      | No missing, duplicate, foreign or extra identities. No changed association, grant, public result or time caused by the migration. Database verification and old-client refusal tests pass. |
| M4 · Cut over        | Use only the scoped draft API for editing. Exercise an authorised write and a denial, compare public outputs and verify a stale write. Keep programme navigation and grants hidden until the approved opening.                                                                                       | A saved draft survives reload. The same item still has its prior public response and schedule entry wherever previously visible. An unpublished edition stays private.                     |

**Field mapping.** Copy `program_items.id`, `tenant_id` and `edition_id` unchanged. Copy title,
nullable description, `starts_at` and `ends_at` into the working values and baseline in the
database, preserving nulls, offsets as instants and timestamp precision. Retain the original
timestamps on the legacy row. Set revision 1 with no pending differences. Mark the baseline as
legacy. Leave missing location, language, code, source mapping and access details unverified.
Do not invent a room, a speaker contact, an external ID or a booking. Keep the original account
links in place. New-item defaults cannot backfill facts about an existing item.

**Visibility at cutover.** Capture the actual public read result for each occurrence at a
consistent cutover point. Reconcile any edition visibility changes since M0 under the
tenant write lock. Preserve the migration origin independently of the current baseline
kind when P3 advances it. Retain the captured classification across retries. An empty
edition gains no synthetic item or version. Reliable archived evidence may inform the
organiser's review. Record its source separately and never turn it into numbered releases.

Keep the current public eligibility of the compatibility row separate from the edition flag.
The M1 rollback build must enforce this distinction before the copy starts. Clear eligibility
for unverified rows when the edition is hidden, atomically with the visibility change.
P3 can restore it only for explicitly released content. Editing a draft cannot set it.
If visibility cannot be reconciled, stop before activation and keep protected rows private.

**Legacy writes.** In M1 disable POST on `/editions/{editionId}/program-items`, PATCH and
DELETE on its item path and PUT on the item's `/speakers` path. Drain all old writers before M2.
During the transition return `410 Gone` with a stable retirement code for an otherwise valid,
authorised request. Check session, tenant, edition, write access and item scope first.
Preserve the usual 401, 403 and 404 outcomes. Do not look up an email, modify a row, translate
a write into a draft or trigger publication. Retain account-deletion cascades. PUT and DELETE
on the item's `/like` path remain available under their existing rules.

**Organiser read.** Temporarily retain GET on `/editions/{editionId}/program-items` for
authorised edition readers. Return only the permitted legacy fields. A programme grant
alone never discloses speaker email or private draft data. Migrate clients relying on
restricted fields before the transition ends. Use the draft collection for saved changes.

**Read compatibility.** Compare public list and detail by the existing tenant slug, edition
slug and UUID, including public speaker names and like counts. Check the original link where
available. Exercise the like and unlike endpoints and `GET /me/schedule`. Retain the existing
account, publication, suspension and end-of-edition checks for each operation. Check unpublished
editions, suspended tenants and items without likes as well as a visible liked item. A newly
created draft has no public row to fetch or like. Do not use a privileged draft join to fill
a gap in a public response. Apply R11 to public lists, direct links, downloads, link previews,
new likes and the personal schedule. Preserve the existing ability to withdraw one's own like
without exposing hidden content.

**Failure and rollback.** Before activation, stop on a mismatch, keep edits closed and repair
by a forward migration. After activation, quiesce writes and drain requests. Record the last
committed revisions, roll the application back to M1 and leave the additive schema, draft-only
items and newer revisions intact. Keep direct legacy writes disabled. Verify the manifest,
public reads, likes, grants and deletion paths again. Resume through reconciliation against the
saved baseline and the recorded revisions, never by replaying M2 over live drafts. A database
restore is a separate recovery procedure for data loss. Rehearse both failure points before
cutover. P3 needs its own rollback plan before writing a new public version.

### Seed and delivery

Give each synthetic occurrence a stable fixture identity. The [existing seed](../../packages/db/src/seed.ts)
looks up items by title. Two equal titles must remain distinct after two seed runs. Include
a published baseline with a speaker and like, a pending edit, a draft-only repeat, an invalid
interval, an unpublished edition and matching labels in another tenant. Use isolated fixtures
for destructive tests and limits. Keep the migration and its Drizzle schema together.

## Tenant isolation and permissions

Follow [tenant isolation](../ARCHITECTURE.md#tenant-isolation), [permissions](../ARCHITECTURE.md#permissions)
and invariants 3, 4 and 8. P1 introduces no cross-tenant read. The existing
[account schedule](../../apps/api/src/common/database/global-db.service.ts) remains scoped
to the session's account, published editions and unsuspended tenants. Filter it further to
publicly eligible occurrences. If the compatibility model needs a visibility flag for that
filter, restrict the additional `globalReads` grant to that flag on `program_items` and test
the exact column permission. Never grant the schedule reader access to draft content.

- Force RLS and `tenant_isolation` on the working table. Use the tenant in
  `TenantContextService.tx()`, named composite constraints, the update timestamp trigger
  and explicit grants checked by [database verification](../../packages/db/src/verify.ts).
  Allow `opos_app` to read, insert, delete eligible rows and update only editable fields
  and the revision. Keep keys, parent and baseline outside draft update privileges.
  Grant no access to the working table to `opos_app_global`, `opos_admin`, anonymous or
  authenticated browser roles.
- **A07.** Require `@RequireEdition('program', 'read')` or `@RequireEdition('program', 'write')`
  on every route as listed. The head has both levels within the enabled scope. No role
  bypasses R12. An org needs the matching unexpired grant
  in this edition. Blocks only filter in MVP 1. A speaker, ticket operator, partner or
  platform admin gains no access from that role. Read access grants no speaker contact rights.
- Use the existing authentication, suspension and membership checks. Reject an unauthenticated
  caller with 401. Return 403 for a non-member or insufficient level without revealing
  protected data. For an authorised parent return 404 on an invalid item ID, wrong edition
  or foreign item, including a repeat source. Apply the same rules to a stale request before
  returning conflict information.
- Removing an account removes its own likes and account-only speaker associations. The
  occurrence and other accounts' links survive. Never reconstruct contact data from orders.
  Deleting an eligible edition or tenant removes the corresponding working data under the
  existing deletion rules. A normal draft discard has none of those effects.

## Tests

Write each failing product test before its implementation. Use [the P1 fixtures](../briefs/0004-programme-across-convention-scales/use-cases.md#running-a-rehearsal)
and [personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas)
as examples. Use the same public codes in A/E1, A/E2 and B/E3 with different IDs. All positive
writes target A/E1. Record the spec, rule and case in the test name.

### Playwright acceptance

Proposed product file `e2e/specs/programme-occurrences.spec.ts`. Use
[application fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts)
and independent signed-in contexts. Tag the phone cases `@mobile`. Assert by accessible name,
notification and state after reload. Until public pages open, use the existing public API and
schedule from independent contexts for non-disclosure assertions. Add the corresponding
browser checks when P4 and P5 open.

| Product case | Source and actors                   | Required result                                                                                                                                                                                          |
| ------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-01        | UC-01 · TP-09, TP-02, TP-01         | Save the move in the worked example. Reopen the editor. Verify the original public item, schedule, like and second draft. No public release or delivery occurs.                                          |
| P1-02        | UC-04 · TP-09                       | Duplicate a run, change both titles and times, reload and compare UUIDs. The copy has no speaker account, likes or source key. Editing the original at the limit succeeds. A further copy fails.         |
| P1-03        | U-06 · TP-09, TP-08                 | Filter to pending changes and return to all rows. Open a row by keyboard. A reader sees saved values and no edit action. A cancelled row explains the restriction. Filtering never writes or publishes.  |
| P1-04        | U-07 · TP-09, TP-15, TP-12          | Revoke write while an editor has an unsaved form. Try saving, going back and opening a direct link after revocation. No field or action leaks. Repeat as an org of A/E2 and B/E3.                        |
| P1-05        | UC-01 and B07 · TP-09, TP-16        | Race two revisions in both orders. The loser sees both versions, reconciles and retries. Preserve unrelated edits and repeat after another intervening save.                                             |
| P1-06        | UC-01 and B06 · TP-09               | Save equal and reversed times. Reload the findings, correct the interval across midnight, then compare touching and overlapping labels. Verify the old public response throughout.                       |
| P1-07        | UC-04 and U-06 · TP-09              | Revert one field, discard after confirmation and delete a never-published repeat. Cancelling each modal changes nothing. A previously public item cannot be deleted.                                     |
| P1-08        | UC-01 and U-07 · TP-09, TP-16       | Change language, go back and reopen a form. No other editor sees unsaved input. Move from a room with directions to one without. Verify the old route is absent from the draft.                          |
| P1-09        | UC-01, UC-04 · TP-09, TP-02, TP-01  | Compare a migrated public item and a hidden liked item. Verify origin, links, protected deletion and private edits. Republish the edition alone. The hidden item stays absent from detail and schedule.  |
| P1-10        | UC-01 · TP-15, TP-09, TP-02         | With P3, review the first full release and confirm it once. Verify version 1, original links and preserved likes. Hide and republish the edition with a pending edit. Only the released values return.   |
| P1-11        | U-07 and R12 · TP-15, TP-09, TP-12  | Compare hidden access through P2 with the pilot panel after P3. Check invitations, old grants, a direct link, revocation and denial in a second edition and another tenant.                              |
| P1-12        | UC-01 and R12 · TP-09, TP-01, TP-02 | Exercise P4 preview and P5 closed testing. Verify no public trace. After P6 acceptance, enable one pilot edition and publish explicitly. Pause and resume without exposing a draft or repeating notices. |

The [prototype journeys](../../e2e/programme/publication.ts) for UC-01 and UC-04 supply
56 runs. The [UX cases](../../e2e/programme/outcomes.spec.ts) U-06 and U-07 supply 28.
The [access matrix](../../e2e/programme/access.spec.ts) adds 28 shared screen checks.
Run these existing examples from the repository root with the [programme configuration](../../e2e/programme/README.md).

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-01 |UC-04 |U-06 |U-07 |@access'
~~~

The prototype covers a move through publication and a sheet through export. P1 owns the
identity and draft assertions. P2 and P3 own the remaining import and publication steps.
U-06's sample-only rows and U-07's switchable personas do not define product permissions.
Use full-mode revocation examples to test the edition grant in MVP 1. The access matrix
observes screens. Test direct requests separately. All twelve product cases remain to be
implemented. P1-09 and P1-10 require migrated fixtures. P1-11 and P1-12 require real rollout
controls and cover the indicated milestones as they become available.

### Unit, integration and migration acceptance

| Test first              | Cases and pass conditions                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract and rule tests | R1–R12. Invalid formats versus a saved invalid interval, title and description bounds, nulls, language changes, local time across midnight and daylight saving transitions, field differences, route clearing, duplicate defaults and unchanged saves.                                                                                                                                      |
| Database and isolation  | Extend [invariants](../../packages/db/test/invariants.test.ts), [RLS](../../packages/db/test/rls.test.ts) and [verification](../../packages/db/test/verify.test.ts). Reject wrong parents, reparenting, foreign inserts and access without context. Test grants, account removal, protected deletion and edition or tenant cascade.                                                         |
| API and races           | Extend [programme tests](../../apps/api/test/program.test.ts), [route needs](../../apps/api/test/route-needs.ts) and [write races](../../apps/api/test/write-races.ts). Cover no membership, expired grant, read-only, demotion, invalid parent and stale responses. Race two creates at 999, two saves at one revision and discard against a save. Only one conflicting operation commits. |
| Public compatibility    | Extend [public](../../apps/api/test/public.test.ts) and [engagement](../../apps/api/test/engagement.test.ts) tests. Compare visibility, exact public values, like counts and own schedule before and after draft changes. Reject likes on draft-only IDs. Check that old mutation routes cannot modify the public baseline.                                                                 |
| Legacy clients          | Test all four retired writes directly in M1, after cutover and on rollback. Assert 410 for authorised requests, unchanged access denials, no email lookup and no changes to baseline or draft. Check the organiser list for redaction. Like and unlike an eligible public item and verify the schedule.                                                                                     |
| Migration rehearsal     | Start from the pre-P1 schema. Cover populated and empty editions, equal titles, same codes, nullable descriptions, different time zones, one account across tenants, suspended tenants and expired memberships. Exercise M0–M4 twice where replayable. Interrupt a batch, introduce a mismatched parent and verify safe refusal.                                                            |
| Legacy visibility       | Compare a visible item, a hidden item with and without likes, a suspended tenant and an empty edition. Hide and republish before version 1. Check direct API reads, new likes, schedule, exports and refusal of permanent deletion through the editor. Retry and roll back without promotion, invented history or messages.                                                                 |
| First release with P3   | Reject an urgent first release. Review and publish the full version once. Check atomic visibility, preserved associations, a single version 1 on retry and no draft exposure after an edition visibility change.                                                                                                                                                                            |
| Recovery                | Roll back before opening writes and after a draft edit plus a new draft-only item. Check ID and value equality, legitimate intervening deletions, preserved revisions, stable grants and no duplicate links after resumption. Verify the previous compatible build against the expanded schema.                                                                                             |
| Rollout                 | Exercise R12 with disabled, pilot and generally available stages. Check the panel, grants, invitations, server-rendered metadata, public and private routes, background delivery and rollback. Pause a later stage and verify earlier stages still work.                                                                                                                                    |
| Panel and accessibility | Test notifications, keyboard row links, return focus, modal cancellation, refusal, error recovery, no stale editor data and accessible conflict comparison in English and Polish on desktop and phone.                                                                                                                                                                                      |

Follow the [feature checklist](../ARCHITECTURE.md#adding-a-feature). Include migration checks,
`pnpm db:verify`, two seed runs, typecheck, lint, unit, integration, script, translation and
format checks. Run full-stack Playwright separately from API tests. Require tenant isolation
and translation review for implementation. Keep the cumulative [A10 and C06 pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
for the assembled MVP 1. Passing the local examples cannot approve migration or public opening.

## Out of scope

- P2 owns spreadsheets, external mappings, uncertain matches and row reconciliation. P3 owns
  releases, cancellations, dependency checks and the public history. P4–P6 own the public UI,
  likes, personal schedule, change distribution and the initial organisational contact.
- S1–S6 own people, calls, assessment, rooms, locking, private ratings and item or room reports.
  P1 creates no new account lookup, contact export, review or registration workflow.
- Bookings, ticket verification, entry, ranked allocation and draws remain in MVP 3–4. Block
  grants, time-range locks, partner workflows, advanced retention and measured limit overrides
  remain in the [full platform plan](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform).
