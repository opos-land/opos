# Full and urgent programme releases

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 1, P3](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
- Depends on: [P1, Programme occurrences and draft editing](0036-programme-occurrences-and-draft-editing.md)
- Decisions: [0018](../adr/0018-start-every-change-of-code-with-its-test.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0207](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md), [0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md) and [0213](../adr/0213-confirm-dependent-programme-moves-before-publication.md)

## Goal

An edition editor can review and publish a complete programme or an urgent correction to
one published occurrence. An attendee following the original link sees the current slot or
cancellation and can tell what changed and when. A second editor can finish unrelated work
without publishing it by accident.

P3 delivers the publication step of the [MVP flow](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow).
P1 supplies occurrence IDs, working revisions, grants and migration safeguards.
[P2](0037-programme-import-and-reconciliation.md) can proceed in parallel. Exercise its
source and import contracts together with P3 before the organiser pilot. The
[decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
distinguishes the owner's rules from rehearsal data. The proposed storage and API below
are for team review.

## Business rules

### What the editor can publish

**R1 · A04, B02.** Each successful publication creates the next complete numbered version
of one edition. The first is version 1. A version has one server publication instant.
An occurrence keeps its P1 UUID, public link, associations and likes. A repeat has its own.
A preview, save, import, refusal or failed transaction creates no release or notice.

| Action              | Starting point                                         | What enters the release                                                                                                                                    |
| ------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First full release  | All saved occurrences, including protected legacy rows | The complete reviewed programme. Show newly visible and previously visible items separately. No urgent action is available yet.                            |
| Later full release  | Latest release and the complete saved draft            | All eligible saved changes together, including new runs. Any blocking finding stops the whole operation. Retain prior cancellations.                       |
| Urgent move         | Latest numbered release                                | Apply only the reviewed change of day, time or location, or their combination, to one active published occurrence. Carry forward every other public value. |
| Urgent cancellation | Latest numbered release                                | Cancel one active occurrence at its last published slot. Keep its last public details and link. Do not publish a pending move or any other edit.           |

A block filter never narrows a full release. An omitted import row, an unchecked filter or
a missing draft cannot remove a public occurrence. Refuse an incomplete candidate. An
unchanged migrated programme still needs an explicit first release. After that, show when
there are no public changes and keep the current number on an unchanged submission.

**R2 · A04, B07.** Only saved changes enter the shared draft. For an urgent move, identify
the affected occurrence and the reviewed time and location fields explicitly. Save edits
through P1 with the expected revision before reviewing a release. Keep a successful save
private if publication fails or the editor backs out. Leave another editor's unsaved values
in that session. Never send a complete draft as the urgent public replacement.

After publication, advance the P1 baseline and revision of each affected occurrence.
Remove just the released differences. A pending title, description, cast credit or entry
instruction stays private, even on the moved item. Preserve a pending time when publishing
only the room. Keep unrelated draft revisions intact. A subsequent full release uses the
new baseline, so it cannot undo the move by replaying the old slot.

**R3 · B02, B08.** Cancellation is a published change. Before confirmation identify the
exact run, its current slot, any outstanding edits and the effect on the original link.
Keep unreleased work private and exclude it from later full releases while cancelled.
Make the occurrence read-only in P1 and prevent P2 from recreating or reactivating it.
Preserve its history and existing likes. Show cancellation in the programme, personal
schedule and changes, with no new booking action. Keep the edition's public problem
contact reachable. Deleting a never-published draft follows P1. Administrative deletion
and interruption are separate workflows.

### Validation and concurrency

**R4 · B05, B06, B07.** Run the same [publication checks](../briefs/0004-programme-across-convention-scales.md#publication-checks)
on the resulting complete candidate at preview and again at confirmation. For an urgent
correction compare with all other **published** occurrences. An unrelated invalid draft
can block a full release and still leave a valid urgent move available.

| Check                | MVP 1 outcome                                                                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Interval and content | Enforce P1 fields and limits. Block an invalid interval, including equal instants. Compare actual instants across midnight and offset transitions. Display dates and the convention time zone, including for online items.                             |
| Move                 | Keep the building and room together. Remove obsolete floor, directions and accessibility details unless replaced for the new location. Show missing information explicitly. Keep online delivery possible without a physical room.                     |
| Overlap              | For overlapping active intervals warn on identical or similar room or speaker labels. Show both runs and the labels for review. Allow the editor to proceed. Endpoints that only touch do not overlap.                                                 |
| Dependency           | A change that needs another move cannot go out alone. Identify the affected runs and direct the editor to review both in a full release. Validate the final assignments together. A label match alone proves neither identity nor exclusive occupancy. |
| Scope                | Reject an unpublished urgent target, a cancelled run, unsupported fields, a foreign ID, a stale comparison or missing authority. Never silently widen a correction to include another item.                                                            |

**R5 · A05, B03, B04, B09.** Recheck the edition's current source and its revision. In A
the editor publishes reviewed OPOS values. In B require explicit confirmation of the
spreadsheet handover with the first full release. Change B to A, advance the source revision
and invalidate old reviews in the publication transaction. A refusal, failure or rehearsal
leaves B intact. In C and D enforce the authorised revision and any approved local exception.
Preserve the continuing source, scoped mappings and booking provider. A partner cannot
publish. Imported conflicts keep their P1 values. Omitted items survive.

**R6 · B07.** Every confirmation refers to the version reviewed, the source revision and
the saved changes it includes. A full review also covers additions and removals since
preview. An urgent review covers its target and any dependencies. A save to an unrelated
private title alone cannot enter or invalidate the urgent release. If the public version,
affected inputs, dependencies or findings have changed, stop and show a fresh comparison.
Keep the attempted change visible to the authorised editor. Never overwrite another save,
silently accept new warnings or publish from a stale browser tab.

### Dependent moves

**R9 · A04, B05–B07.** Follow [ADR 0213](../adr/0213-confirm-dependent-programme-moves-before-publication.md).
Compare saved moves across the edition with the latest published slots. Include P1 edits
entered separately and P2 changes already applied to the draft. Exclude unsaved fields,
unconfirmed imports and skipped rows. Look for an overlapping assignment in the destination
building and room that another pending move would vacate. Include reciprocal swaps. A
filter or a page boundary cannot remove the other run from this check.

Show both public and proposed slots and explain the possible dependency. Let an editor
confirm the link, identify independent moves or manually link moves the comparison missed.
Similar labels and unconfirmed suggestions remain warnings. Neither an import nor opening
the comparison confirms a link. Recording a decision changes no schedule or source.

Share confirmed links with the other editors. Refuse an urgent change that would publish
only part of the linked moves, including a direct request. Offer the full comparison with
all pending changes visible. Validate all linked moves together and retire the links only
with successful publication or a reviewed change of the dependency. If an affected slot
changes or disappears, invalidate the old review and re-evaluate the link before applying
the affected move. An unrelated title edit cannot break a link. Recheck under the P1 lock.

In MVP 2 use the room identities and occupancy rules from S4. Only F2 allows the editor
to release a dependent set without the rest of the draft.

### Public effect and history

**R7 · B08, B10, C01–C05.** Switch the public programme, detail, schedule, change data
and export source together. Each read uses one committed version. Record the previous
and current day, time, building, room, directions, access and cancellation state where
applicable. Show the instant of the occurrence's own latest published change. A later
release that only affects another item leaves this instant and previous slot intact.
A correction is a new release. Keep earlier versions for authorised editors.

Through the end of the edition expose change markers and the current slot for P4–P6.
While the edition remains public keep the final programme and cancellations visible.
Expose only the permitted public differences. Editor history confers no public archive.
Provide P6 with a stable release number, timestamp and change identity per occurrence for
notices, downloads, the old door sign and external copies. A like alone subscribes to
nothing. Never mark an external copy updated as a side effect of publication.

### Worked example

Use [UC-01](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-01--publish-only-the-urgent-move)
in A/E1. Take each row in order. W-18 is an independent repeat.

| Step                  | Public result                                                                      | Private result                                             |
| --------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Start at v3           | TP-02 likes W-17, Saturday 14:00 in A. P-02 is Lore.                               | TP-09 saves W-17 at 14:30 in C and a title change to P-02. |
| Urgent move at 12:04  | v4 shows both W-17 slots at the original link and keeps P-02 as Lore.              | The move leaves the pending list. P-02 remains pending.    |
| Full release at 12:05 | v5 changes P-02. Its change time is 12:05. W-17 still shows 12:04.                 | Both drafts match their released baselines.                |
| Cancel W-17           | v6 shows W-17 cancelled at its own new change time. W-18 keeps its slot and likes. | W-17 cannot be edited or imported as new.                  |

In a separate run, also save a title on W-17 before the urgent move. Both titles stay
private in v4 and appear together in v5. The latter now changes W-17's own timestamp too.

## Shape

### Storage and publication transaction

Use [P1's data contract](0036-programme-occurrences-and-draft-editing.md#data-and-contract)
and the [feature checklist](../ARCHITECTURE.md#adding-a-feature). The proposed model keeps
the current read paths and gives each release a stable comparison point.

| Relation                  | Edition-scoped responsibility                                                                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `program_releases`        | One header per committed version. Keep ID, positive edition-local number, previous release, publication instant, action, source revision and confirmation identity. Enforce unique version and confirmation within the tenant and edition. |
| `program_release_items`   | One row per release and occurrence. Keep its typed public content, cancellation state, last change version and references needed for the previous slot and differences. Use the same occurrence ID across versions.                        |
| Current release           | One pointer per edition to a release of that edition. Absent before version 1. Guard the expected predecessor at commit.                                                                                                                   |
| P1 compatibility rows     | Advance `program_items` in place for published IDs. Insert newly released IDs once. Preserve speaker and like keys and the valid interval constraint. Keep cancellation explicit on every read path.                                       |
| P1 working rows           | Advance the comparison baseline and revision of affected rows, retaining all pending fields outside the confirmation. Restrict baseline updates to the publication path.                                                                   |
| Pending move dependencies | Keep the edition, linked occurrence IDs, reviewed assignments, decision and revision. Bind each endpoint to the same tenant and edition. Reject self-links and duplicate pairs. Keep these records private.                                |

Use tenant-first indexes, named constraints and composite foreign keys including tenant
and edition for the header, predecessor, pointer and item. Use positive revision checks,
standard IDs and timestamps. Prevent cross-edition item references and duplicate membership.
A version must remain readable without consulting a mutable draft. Separate public fields
from the P1 editing baseline. Keep private contacts, account email, operator notes, source
file contents and reviewer data out of release content. Honour account deletion and
redaction across history, comparisons and exports. Never restore withdrawn data by
replaying a snapshot. Preserve edition and tenant deletion under existing rules.

1. Authorise the request in its tenant. For confirmation take the existing tenant write
   lock shared with P1 and P2. Recheck the grant, rollout, edition and publication access.
2. Resolve a retry against the scoped confirmation identity and submitting account. Return
   the previously committed release for an identical request even if a newer version exists.
   Reject reuse with different input. A failed transaction consumes no version.
3. Rebuild the candidate from stored rows. Compare the reviewed predecessor, source,
   affected IDs, revisions, field selection, dependencies and findings. Recheck R1–R6.
   The browser supplies no trusted schedule, release number, ownership or timestamps.
4. Insert the complete version, advance the current pointer and compatibility data, update
   the affected P1 baselines and commit any B-to-A handover together. Use the same instant
   for all changes. A failure anywhere rolls everything back, including the handover.
5. Serve each response from one consistent version, including reads spanning several
   queries. Bind paged results and downloads to that version. Reject a mixed continuation.
   Make committed differences available to P6 once per version and occurrence. A retry or
   preview produces no second delivery. Keep external calls outside the transaction.

### Contract and panel

Use the tenant header `X-Tenant-Slug` and paths under `/editions/{editionId}`.
Use the [contract helpers](../../packages/contract/src/common.ts), strict request and
response schemas and the [API conventions](../ARCHITECTURE.md#api-conventions).
The proposed operations are private to the panel.

| Operation                           | Minimum `program` level | Request and result                                                                                                                                                                                                                                   |
| ----------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/program-releases`             | read                    | Return the current number and paged release history for the edition, including timestamps and change counts.                                                                                                                                         |
| GET `/program-releases/{releaseId}` | read                    | Return the permitted version and its differences against the previous release, including cancellations. Distinguish the unnumbered migration baseline.                                                                                               |
| PUT `/program-release-dependencies` | write                   | Confirm or revise a link for the specified pair against the reviewed slots and dependency revision. Require access to both endpoints. Return the resulting decision and refreshed findings.                                                          |
| POST `/program-releases/preview`    | write                   | Review full, move or cancellation. For an urgent action require the occurrence ID and revision. For a move specify time, location or both. Return scope, previous and proposed values, impact, findings, remaining private work and review identity. |
| POST `/program-releases`            | write                   | Confirm the exact review with a retry identity and explicit handover where required. Return the committed ID, version, publication time, changed IDs and remaining draft count.                                                                      |

Bind a review to the submitting account, tenant, edition and exact reviewed inputs. Use
400 for malformed requests, 401 without authentication, 403 for denied access and 404 for
an unknown or foreign resource under an authorised parent. Use distinct 409 codes for a
stale review, changed source, invalid state, blocked publication and conflicting retry.
Return only findings the caller may see. Never expose a draft in a public error.

Enter the release desk from the programme list or the current item's page. Keep the
edition, current version, source, full scope and pending count visible. Use a table with
keyboard-accessible row links, a draft filter and individual comparisons. Show before and
after values, affected people by permitted counts, unresolved issues and what stays private.
A blocking finding links to its cause. A warning permits confirmation. Returning from a
correction refreshes the comparison and restores focus. Opening or filtering writes nothing.

Use a final confirmation modal naming the edition, action, affected occurrence or count,
irreversible public history and how a later correction works. For cancellation, include R3.
For B, require the handover explicitly. Going back publishes nothing. On success notify the
editor, show the version and time, and link to history and remaining drafts. On refusal or
failure notify the editor and provide a safe retry or fresh review. A cancelled row explains
why editing is unavailable. Use shared UI, page titles, Lingui and Polish translations.
Test visible focus, announcements, zoom and a 360 px viewport without relying on colour.

### Migration, opening and rollback

- Extend the schema additively after P1. Start with no numbered history, including on an
  empty edition. Compare IDs, links, legacy visibility, speaker associations, likes, grants
  and draft revisions before and after deployment. Infer no old version or change time
  from an edit, import, like or edition timestamp. Preserve the P1 protection of hidden
  items even if the edition becomes public again before version 1.
- Apply [P1's controlled rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout).
  After P1–P3, selected organisers may prepare and preview privately. Reject live publication
  even by direct request. Rehearse commits only on isolated fixtures. A private rehearsal
  never consumes a public version or changes a live source. Keep P4 previews and P5 tests
  isolated. Open public publication only after P1–P6 acceptance and the pilot checks, for
  an enabled, public edition in an allowed tenant. Enabling a stage never publishes.
- After version 1, hiding the edition hides its programme. When shown again only released
  values can return. Preserve ordinary suspension, permission and like withdrawal rules.
  Keep [legacy direct writes retired](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md).
- Before live writes, prove that the rollback build can serve released values and
  cancellations, preserve source authority and refuse unsafe writes. On failure pause
  publication and delivery, drain requests and reconcile the latest committed version
  with the pointer, compatibility rows, working revisions and handover. Preserve history.
  If safe reading cannot be verified, keep affected access closed until repaired.
  Resume without replaying releases or notices. Correct published content in a new version.
- Extend the [seed](../../packages/db/src/seed.ts) with deterministic isolated editions,
  legacy and numbered examples, pending changes, a repeat, a cancellation and matching
  codes in other scopes. Run it twice without duplicate versions or links. Create races,
  pilot flags and destructive cases in isolated fixtures.

## Tenant isolation and permissions

**R8 · A07.** Follow [tenant isolation](../ARCHITECTURE.md#tenant-isolation),
[permissions](../ARCHITECTURE.md#permissions) and invariants 3, 4 and 8. Require
`@RequireEdition('program', 'read')` or `@RequireEdition('program', 'write')` as listed.
An enabled head has both. An org needs a current edition-wide grant. A block filter,
speaker link, partner role, ticket grant or platform admin role gives no publication
authority. Check every affected occurrence and both sides of a dependency. A reader
cannot request a publication review or submit a confirmation. Recheck after revocation.

Force RLS and `tenant_isolation` on all new relations. Use `TenantContextService.tx()`.
Grant `opos_app` only the operations and update columns needed for the above transactions.
Forbid ordinary edits to past versions. Verify policies, parent constraints, triggers and
grants in [database verification](../../packages/db/src/verify.ts). No browser, admin or
global access to release history or draft data. P3 adds no cross-tenant query. Keep
`GET /me/schedule` bound to the session's likes, eligible published rows and unsuspended
tenants. Restrict any additional global read to the necessary public compatibility columns
and verify the exact grants. Keep the panel, portal and downloads behind the API.

## Tests

### Playwright acceptance

[UC-01 and UC-04](../../e2e/programme/publication.ts) exercise a move and a repeated
import on seven conventions, in guided and full mode, on desktop and a touch phone.
[U-06](../../e2e/programme/outcomes.spec.ts) covers filtering and cancellation on each
convention and viewport. The [access matrix](../../e2e/programme/access.spec.ts) checks
screen exposure. The prototype cannot prove publication atomicity, access control or
delivery.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(01|04) |U-06 '
~~~

Write product tests first in `e2e/specs/programme-releases.spec.ts`. Use the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas)
in separate sessions. Name each test with the accepted spec, case and observable outcome.
Run desktop and `@mobile` in English and Polish. Assert the notification, reload, and check
the result from the receiving role. Use isolated live-publication fixtures for commit tests.
Verify public API responses at P3 and add the corresponding P4–P6 screens as they arrive.

| Case  | Actors and source                  | Observable result                                                                                                                                                                                    |
| ----- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P3-01 | TP-09, TP-02 · UC-01, P1-10        | Preview legacy and hidden items. Refuse an urgent first release. Publish v1 explicitly. Verify original IDs, links and likes, then hide and republish the edition with a pending edit.               |
| P3-02 | TP-09, TP-01, TP-02 · UC-01        | Save the move. Reload the original URL at v3, publish only W-17 and reload at v4. Check both slots, schedule, unchanged P-02 and the private draft count.                                            |
| P3-03 | TP-09, TP-01 · UC-01               | Add a private title and a pending time to W-17. Publish the room alone. Check that the old time and title remain public and both edits survive in the panel.                                         |
| P3-04 | TP-09, TP-02 · UC-01               | Run the 12:04 and 12:05 example. Check the two item timestamps, previous slots, history and absence of an extra release on an unchanged submission.                                                  |
| P3-05 | TP-09, TP-16 · UC-01               | Prepare a dependent swap across blocks. Refuse either half even under a filter. Open the full comparison and publish both moves in one version.                                                      |
| P3-06 | TP-09 · UC-01                      | Overlap similar speaker and room labels. Inspect both warnings and proceed. Repeat with touching endpoints. Verify that a warning alone never forces a joint move.                                   |
| P3-07 | TP-09 · UC-01                      | Save equal or reversed times on P-02. Block a full release and allow an independent urgent W-17 move. Fix the interval across midnight and review again.                                             |
| P3-08 | TP-09, TP-02 · UC-01               | Move to a room without directions. Check that stale floor, route and accessibility claims disappear. Repeat with new directions and check the same change in the plan.                               |
| P3-09 | TP-09, TP-01, TP-02 · UC-01, U-06  | Back out of cancellation, then confirm W-17. Reopen its link and plan. Check its time, cancellation, contact and disabled editing. Verify that W-18 and its likes are untouched.                     |
| P3-10 | TP-09, TP-16 · UC-01               | Change the reviewed target in another session. Refuse the stale confirmation. Compare both values and review afresh. A separate private edit on another item survives an urgent move.                |
| P3-11 | TP-09, TP-19 · UC-04               | Stage the same sheet twice under A. Publish once. Check one W-18, preserved omissions, the saved local value on conflict and only released data in the partner copy.                                 |
| P3-12 | TP-09, TP-15 · UC-04               | Under B, decline handover, then confirm it with v1. Observe B before and A after. Retry once. Check a stale import review and the preserved mappings.                                                |
| P3-13 | TP-09, TP-19 · UC-04               | Exercise C and D separately. Refuse an unauthorised local correction or partner publish. Release an authorised revision and verify the source and booking provider remain unchanged.                 |
| P3-14 | TP-08, TP-09, TP-15 · U-06         | Open history as a reader, filter and return without writing. Revoke write after preview. Check direct confirmation, refresh and a head acting only within rollout scope.                             |
| P3-15 | TP-12a, TP-12b · UC-04             | Reuse an ID and a review in A/E2 and B/E3 with matching display codes. Deny history, preview and commit without disclosing either draft.                                                             |
| P3-16 | TP-09, TP-16 · UC-01               | Lose a successful response and retry. Recover one release. Compete from the same predecessor with a different change and require a new comparison.                                                   |
| P3-17 | TP-15, TP-09, TP-01 · P1-11, P1-12 | Preview during the organiser pilot. Deny live commit, direct links and metadata leaks. After explicit opening publish once, pause and resume without replay.                                         |
| P3-18 | TP-09, TP-02 · U-06, UC-01         | Use a keyboard and a 360 px phone. Filter pending rows, follow a blocker, return to the comparison and confirm. Check focus, announced outcome and the receiving view.                               |
| P3-19 | TP-09, TP-16 · UC-01, UC-04        | Enter a swap separately, then repeat by importing it. Review both suggested moves across filters, confirm and reload as the second editor. Refuse either urgent half. Publish the entire draft once. |
| P3-20 | TP-09 · UC-01                      | Mark a suggested pair independent and proceed after the warning. Manually link two moves with dissimilar labels. Verify the shortcut is blocked and an unrelated move still works.                   |
| P3-21 | TP-09, TP-16 · UC-01               | Confirm a dependency after another editor previews an urgent change. Reject that stale submission. Change one slot, review again and verify the link survives a failed full release.                 |

### Unit, integration and migration acceptance

| Area         | Required evidence                                                                                                                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projection   | Compare full, urgent and public values field by field. Include simultaneous moves and private edits, a repeat, prior cancellations, draft-only items, stale directions, an online item, changed access and previous-slot history through an unrelated release.                                              |
| Validation   | Test overlap boundaries, midnight, offset changes, spelling variants, distinct buildings, similar personal names, one-way moves and dependent swaps. Check the default 1,000 items and ten speakers using representative data.                                                                              |
| Dependencies | Test R9 across P1 edits and P2 imports, omitted and skipped rows, overlapping times, matching names in distinct buildings, linked chains, self-links, cross-parent pairs, stale decisions and a concurrent publication.                                                                                     |
| Persistence  | Verify forced RLS, exact grants, composite keys, predecessor and pointer scope, unique versions and item membership. Test account deletion, redaction, tenant and edition deletion, suspension and same codes in different scopes.                                                                          |
| API          | Extend [route needs](../../apps/api/test/route-needs.ts), [write races](../../apps/api/test/write-races.ts), [public reads](../../apps/api/test/public.test.ts) and [engagement](../../apps/api/test/engagement.test.ts). Exercise every route, forged fields and changed grants or source.                 |
| Atomicity    | Race two publications, P1 save, P2 import, a new full-draft item, grant revocation and an edition visibility change. Read during commit. Observe one complete old or new version. Inject failure after each write including the source switch. Check no partial rows, pointer, delivery or consumed number. |
| Recovery     | Retry concurrently, after a lost response and after a later release. Reject a changed payload with the same retry identity. Verify a fresh review after a stale comparison. Check that another edition or account cannot recover the result.                                                                |
| Migration    | Rehearse on visible, hidden, empty and previously liked legacy data. Compare public responses and account schedules. Repeat deployment and seed. Roll back before and after the first commit and test recovery without inferred history or repeated delivery.                                               |

Run API and full-stack E2E separately. Apply the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
and [C06 checks](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
including following a move and cancellation with a regular screen reader user. Keep observed
results separate from automation. Test the released data with P4–P6 before public opening.

## Out of scope

P2 owns parsing and matching. P4 owns public navigation and detail, P5 the rebuilt likes
and schedule, P6 change lists, reminders, delivery and external handover. S1 and S4 add
cast workflows, confirmed identities, room assignments and locks. Later stages add review
eligibility, seat guarantees and configurable checks. F2 owns arbitrary selections, block
or pair publication and dependency resolution across those selections. A public release
archive, partner connectors and general collaboration tools are outside P3.
