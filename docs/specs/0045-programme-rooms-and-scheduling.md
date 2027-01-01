# Programme rooms and scheduling

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 2, S4](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2)
- Depends on: [P3, Full and urgent programme releases](0038-programme-releases.md), [P4, Public programme and item detail](0039-public-programme-and-item-detail.md) and [S1, Programme people and cast](0042-programme-people-and-cast.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md), [0213](../adr/0213-confirm-dependent-programme-moves-before-publication.md) and [0220](../adr/0220-expire-programme-room-locks-after-five-idle-minutes.md)

## Goal

Two edition editors can schedule different rooms at the same time, see who is
working on the timetable and resolve overlapping edits without losing work.
An organiser links existing programme items to real rooms, checks the cast and
room occupancy and publishes a consistent schedule. Attendees following the original
link see the new location and the directions for that location together.

S4 adds the room directory and scheduling grid in [MVP 2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2).
Use the [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
and [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline).
Manual items work without a call. Use S2 availability and S3 acceptances when those
workflows are present. The contracts and storage below are proposals for team review.

## Business rules

### Buildings, rooms and existing items

**R1 · A02, B02, B05.** Maintain buildings and their rooms within one edition.
Give each a stable ID. A room belongs to exactly one building in that edition.
Distinguish rooms with equal names by building and ID in the directory, timetable,
filters and conflict review. A rename preserves identity. Never identify a room by
its label, floor, import row or position in the grid.

| Record     | Information and use                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Building   | Name and location context for its rooms. A building change identifies every affected room and occurrence before publication.                                                                                     |
| Room       | Name, building, capacity, exclusive or shared use, equipment and verification state, floor, written directions and accessibility information. Distinguish unknown details from confirmed facilities.             |
| Assignment | Exact occurrence and room, slot, mandatory occupancy before and after the item and applicable scheduling requirements. Derive the building from the room. Keep online delivery possible without a physical room. |

Require nonblank names. Validate a supplied capacity as a whole, non-negative count.
Keep unknown capacity distinct from zero. Show the destination capacity and equipment
when comparing a move. A room assignment never grants admission or confirms a booking.
Never remove a referenced room in a way that orphans an assignment or loses a released
location.

**R2 · A05, B02–B05.** Resolve imported building and room text against the edition
directory. Show the original pair, candidate rooms, ambiguity and affected runs.
An editor can confirm a match or create the missing location. Do not silently link
by room name. Confirm the exact affected IDs before applying a group mapping.
Preserve occurrence IDs, public codes, source keys, account associations, likes,
prior versions and unrelated draft changes. A repeat has its own assignment.
A later import cannot silently undo a confirmed mapping. Use P2 conflict handling
when its source or working revision changed.

Keep existing public text available through migration. Resolve the current published
on-site assignments before switching the edition to room-based publication. Allow
editors to work on unscheduled and unmatched drafts throughout reconciliation.
Resolve each on-site destination before its release. Never invent room identities,
capacity, equipment or accessible routes to complete a mapping.

### Working timetable

**R3 · A04, B02, B06, B07.** Schedule a saved occurrence from the unscheduled
list or change an existing slot by occurrence ID. Preserve its duration unless the
editor changes it. Support moving between days, rooms and buildings, correcting
the interval and crossing midnight. Use the convention time zone for all items
including online items. Preserve the reviewed offsets. Require a clear choice for
an ambiguous local time and reject a nonexistent one.

Compare the proposed slot with the current working and published slots. Show
capacity, occupancy, availability, equipment and findings before saving. Keep
unsaved times, room fields and duration private to the editor. Save only against
the reviewed versions. A draft can contain unresolved scheduling conflicts.
An unscheduled item has no occupancy, time confirmation or releasable interval.
A cancelled occurrence retains its public identity and no longer occupies a slot.
Changing a name or directions alone does not move an occurrence.

**R4 · B05, B06, D08, D09, D12.** Calculate room occupancy and speaker availability
independently. Compare actual instants, including across midnight and offset changes.
Use half-open intervals. Two intervals overlap when each starts before the other ends.

| Measure                  | Rule                                                                                                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Programme time           | Include the start and exclude the end. Use this interval for the public running state and confirmed speaker overlap.                                                                               |
| Exclusive room occupancy | Expand programme time by mandatory setup before and mandatory changeover after. Count each required interval once. A request for preparation time alone does not make it mandatory.                |
| Shared room              | Parallel use is permitted. Check the speakers and all other applicable constraints independently.                                                                                                  |
| Cast availability        | Intersect the supplied windows of the assigned cast. Show missing replies, an empty intersection and a slot outside the common window separately. Never infer availability from a role acceptance. |
| Preparation and transfer | Compare available gaps with known preparation and travel requirements. Keep missing information visible. Keep contribution credit separate from these intervals.                                   |

### Concurrent editing

**R5 · B07.** Show active schedule editors and which room each is editing. Presence
alone does not reserve anything. An authorised editor can optionally acquire a
temporary lock for one whole room across all days. An unlocked room remains editable
without first obtaining a lock. A lock on a shared room still protects editing.
It has no effect on physical room use, public display, speaker replies or permissions.

| Situation                                 | Required result                                                                                                                                                            |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two editors request the same room         | Grant one lock atomically. Show the holder and current status to the other editor. Keep the room readable and other rooms editable.                                        |
| Move into, out of or within a locked room | Check every affected room. Refuse a conflicting schedule write without applying half a move. Apply the same rule to the grid, item form, import, repeat and urgent action. |
| Concurrent work                           | Preserve unrelated edits. Editing another room or changing an unrelated title does not renew or take a room lock. An editor cannot use a direct link to bypass the lock.   |
| Release or inactivity                     | The holder can release the current lock. Automatically expire it on inactivity using server time. Another editor can acquire the room without waiting for a cleanup job.   |
| Return after expiry                       | Never restore the old lock implicitly. Refresh the holder and versions. Refuse an obsolete lock reference even if the room has since been acquired by the same account.    |

A lock does not override optimistic concurrency. Compare occurrence and room
revisions, including source and destination, on every save. If another editor has
saved a change, show both versions and identify conflicting fields. Preserve local
input for reconciliation in the same authorised session. Apply only the reviewed
resolution against current versions. Keep unrelated draft changes. A stale release
preview requires a fresh comparison. P2 skips and reports conflicting import rows.

### Room lock lifetime

**R5a · B07.** Apply [0220](../adr/0220-expire-programme-room-locks-after-five-idle-minutes.md)
to all editions in MVP 2. A lock expires after five minutes of inactivity. The
server sets the deadline at acquisition and resets it to five minutes from each
accepted renewal. At or after that instant the old lock is invalid. The holder
can release it immediately without saving or discarding a draft.

- Automatically renew while the holder edits this room's schedule, including
  changing a slot or duration in the form. Report activity without sending unsaved
  field values. Extend only the active lock for that room and editing session.
- Keeping a tab open, browsing, polling, refreshing, reporting presence or editing
  another room cannot extend the lock. A retry of the same activity cannot add time.
- With 60 seconds remaining, warn the holder and offer an explicit extension.
  Renewing clears the warning and starts a fresh interval. A delayed or failed
  renewal must never make the UI claim a later deadline without server confirmation.
- On expiry preserve unsaved input locally for comparison while the editor remains
  authorised. Refresh current ownership and revisions before trying again. A late
  extension cannot regain ownership or overwrite another editor's work.

### Publication and public effect

**R6 · A04, B05–B08.** Apply [P3 validation](0038-programme-releases.md#validation-and-concurrency)
and the [MVP 2 publication checks](../briefs/0004-programme-across-convention-scales.md#publication-checks)
to both full and urgent releases. Evaluate the schedule that would be public after
the change. Check each affected occurrence against unchanged neighbours in that
schedule. Do not let an unrelated private move hide a conflict or prevent a valid
urgent correction. Recheck under the tenant lock on confirmation.

| Result                     | Finding                                                                                                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Block publication          | Missing or impossible interval, unresolved on-site destination, overlapping exclusive occupancy including mandatory changeover, or overlapping appearances of the same confirmed speaker.                  |
| Warn and allow publication | Uncertain speaker identity, missing or unverified equipment, short transfers, three consecutive appearances, a slot outside supplied availability or insufficient preparation outside mandatory occupancy. |
| Show independently         | Missing accessibility information, unknown availability and outstanding replies. Never claim a room is accessible or a speaker has confirmed from missing evidence.                                        |

Identify both occurrences, relevant rooms, conflicting times and the cause. A confirmed
identity comes from S1 associations. Equal manual names alone produce a warning.
A shared room cannot waive a speaker conflict. No warning setting, lock or readiness
flag can override a blocking error. A refused release leaves the public programme,
replies, notifications and pending work intact.

Apply [P3 dependent moves](0038-programme-releases.md#dependent-moves) by room ID
and actual occupancy. Block a one-item shortcut when another move is needed.
Publish a valid pair together in a full release. An urgent move carries the last
released credits and excludes unrelated saved edits. Require current authority
for every affected change. An edit lock is never permission to publish.

**R7 · B05, B08–B10, C01–C06.** Publish the location and its directions as part
of the same numbered release as the slot. A directory edit alone changes no public
view. A revised route applies to every affected occurrence in that room, even
without a time change. Show the impact before publication. Never leak a pending
directory revision through a live lookup or publish a shared route change through
a one-item shortcut.

- Preserve the original P4 link. Show the previous and current slot, building and
  room for a move. Replace the floor, directions and accessibility details together.
  Remove obsolete values even if the destination has no replacements.
- Switch the public timetable, detail, personal schedule and public copies to the
  same version. Show an ongoing item until its end, including when it crosses midnight.
  Keep a cancellation discoverable without marking the room occupied. Neither a gap
  nor a shared slot is an assurance of spare places.
- Invalidate affected slot replies and renew cast coordination for a changed slot
  under [S1](0042-programme-people-and-cast.md#cast-and-publication). Distinguish
  working and published slot revisions. A preview or failed publication cannot
  change the live reply. Keep replies for an unchanged slot and a name correction.
- Hand published changes to [P6](0041-published-programme-changes-and-handover.md).
  Include route-only changes, the old-door task and affected copies. Never send
  unsaved or refused changes. Use S6 for later reports about the exact room or item.

### Worked example

In [UC-16](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-16--schedule-with-another-editor),
TP-16 locks room C in A/E1. TP-09 can inspect C and schedule another room. TP-16
goes idle. After expiry TP-09 saves a change. TP-16 returns, compares the current
draft with the local proposal and reconciles without overwriting TP-09's change.

A confirmed speaker finishes at 15:00. A second appearance at 14:59 overlaps.
At 15:00 the speaker intervals touch. In the same exclusive room a mandatory
ten-minute changeover still prevents a 15:00 start. With no other constraint the
next item can start at 15:10. If another item occupies C until 15:15, that room
remains unavailable at 15:10. A shared room removes only the room conflict.

## Shape

### Panel and portal

In the edition programme use `buildings` and `rooms` for linked tables with
`new` and ID pages for each entity. List building, room, capacity, use and equipment
status. Show written access information on the room page. Preview affected runs
before saving a change. From the import comparison link an unmatched row to the
directory, then return to the same selection. Do not lose other pending choices.

Use `schedule` for the working day and room grid, with an equivalent chronological
list and an unscheduled queue. Show ongoing sessions, changeover, conflicts, editor
presence, lock holder and time remaining with text. Distinguish shared use and
unavailable time without relying on colour. Offer keyboard and touch controls to
choose a room and date, review the move and save it from the occurrence page.
Dragging cannot be the only way to move an item. Keep the originating day, filters,
position and focus on return. Do not require a wide grid on a 360 px phone.

Provide explicit acquire and release actions. Announce the one-minute warning
and offer a keyboard-accessible extension without stealing focus. On return from
a suspended tab fetch the current lock state. Announce any loss of ownership.
On conflict show the saved and local values,
the affected runs and a way to reconcile or leave. Keep unsaved work private to
the current account and edition across in-session navigation and language changes.
Clear protected state on loss of authority or account change. Show save and
publication outcomes separately. Use shared UI, page titles, Lingui, the Polish
catalogue and notifications. Confirm irreversible actions with their consequences.

Use the P4 published timetable, occurrence and P5 personal schedule for attendees.
Offer the same information in a list and on the grid. Distinguish equal room names,
show available written directions and identify missing accessibility information.
The public server head and public files use released fields only. Never expose the
editor list, locks, equipment checks, private availability or unsaved slots.

### Proposed contract

Use [API conventions](../ARCHITECTURE.md#api-conventions), a session,
`X-Tenant-Slug` and `/editions/{editionId}`. Use strict schemas and P1 occurrence
UUIDs. Under the default model require programme read for working views and
programme write for directory edits and scheduling. Check the relevant independent
grant where enabled. Publication always uses its own P3 checks.

| Operation                                                               | Access                                             | Effect                                                                                                                                                                               |
| ----------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/program-buildings` or `/program-rooms` and their ID paths         | Programme read                                     | Paged directory or detail, revision, building context and affected assignments within scope.                                                                                         |
| POST either collection or PATCH its ID path                             | Directory editor                                   | Create or update one building or room. Check the parent, expected revision, affected locks and assignments. Return the saved revision and release impact.                            |
| GET `/program-room-matches`                                             | Programme read                                     | Unresolved occurrences, source labels and candidate rooms. Include stable IDs and versions.                                                                                          |
| POST `/program-room-matches`                                            | Scheduling editor                                  | Apply the reviewed mappings to the specified working occurrences. Recheck all parents, locks and revisions before committing the group.                                              |
| GET `/program-schedule`                                                 | Programme read                                     | Bounded day and room view or unscheduled queue. Include overlapping runs crossing the window, findings, permitted editor presence and lock status.                                   |
| POST `/program-schedule/presence`                                       | Scheduling editor                                  | Record active context for this editor session. No lock acquisition or implicit renewal.                                                                                              |
| POST `/program-rooms/{roomId}/locks`                                    | Scheduling editor                                  | Acquire an available room. Return a new lock ID and server time and expiry to the holder.                                                                                            |
| POST `/program-rooms/{roomId}/locks/{lockId}/renew` or DELETE that lock | Current authorised holder                          | Renew on R5a activity or explicit extension. Check the lock ID and session and deduplicate activity IDs. Return server time and expiry on renewal. Release only this lock on DELETE. |
| POST `/program-schedule/check`                                          | Scheduling editor                                  | Compare proposed intervals and requirements against current working data. No saved changes, publication or lock extension.                                                           |
| PATCH `/program-item-drafts/{programItemId}`                            | Scheduling authority for slot or occupancy changes | Extend P1 with room ID, interval, mandatory occupancy, relevant revisions and held lock references. Validate both rooms. Return the working revision and findings.                   |
| P3 preview and confirmation                                             | P3 publication and applicable scheduling authority | Recheck the exact candidate schedule, dependencies, revisions and locks. Commit only the authorised full or urgent release.                                                          |

Use the same server checks for every path changing a schedule, including discard,
source reconciliation and cancellation. The holder presents the current lock ID.
Without a lock, check for a competing holder at commit. A read or a background
poll cannot prolong ownership. Stop honouring locks after lost membership,
suspension or revoked scheduling authority. Never rely on a browser timer or a
close-window event. Recheck the current instant and generation inside the transaction
even when expiry cleanup has not run.

Use increasing activity IDs within each acquisition. Ignore duplicates and
out-of-order renewals without shifting the deadline. The client uses the
confirmed server deadline for the warning and rechecks it on return to the tab.

Use 400 for malformed input, 401 without a session, 403 for denied actions and 404
for unknown or foreign parents. Distinguish 409 outcomes for a conflicting lock,
expired ownership, stale version, invalid mapping and a blocked release. A valid
draft save can return blocking findings for publication. Return only permitted
comparison data. Keep private responses non-cacheable.

### Persistence

| Edition-scoped data | Boundary                                                                                                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Building and room   | Stable IDs, edition parent, revision, labels and R1 attributes. Keep mandatory occupancy rules and equipment evidence separate from public directions.                                                                       |
| Room assignment     | Reference the P1 working occurrence and the room in the same edition. Preserve source labels and matching evidence. Enforce one current destination per on-site run.                                                         |
| Working schedule    | Use P1 slot instants and revision. Store mandatory occupancy inputs and distinguish an unscheduled occurrence from a cancelled one. Keep release and slot revisions distinct.                                                |
| Presence and lock   | Short-lived authorised editor session, room, lock ID, holder membership, last accepted activity ID, activity and expiry instants. One current lock per room. Reacquisition uses a new identity. Exclude from public history. |
| Released location   | Bind the room identity and the reviewed public location fields to the P3 occurrence snapshot. Keep historical labels and directions independent of current directory edits.                                                  |

Use tenant-first indexes for room assignments, intervals, cast identities and
expiry. Use named constraints and composite edition parent keys. Serialise acquisition,
renewal, release, schedule writes and publication under the tenant write lock.
Hold no database transaction open during human editing. Enforce overlap rules on
the publication candidate. The database must allow unresolved conflicts in drafts.
Validate stale inputs even when the editor still holds a lock.

### Migration, opening and rollback

1. Inventory [existing items](../../packages/db/src/schema/program-items.ts), P1
   working data, P2 source bindings, P3 snapshots, S1 associations, online items,
   repeated names, missing labels and unpublished differences. Agree the room
   directory scope with the programme owner and team before implementation.
2. Add the directory, optional working references and lock data behind the pilot
   gate. Reconcile labels per edition under R2. Keep online items unassigned.
   Flag ambiguous rows for the editor. Rerun without creating duplicate buildings,
   rooms or assignments. Preserve separately edited public and working content.
3. Compare counts, occurrence IDs, item links, cast, likes, previous releases and
   P4–P6 responses. No synthetic publication, reset of replies, lock, notification
   or occupancy inferred from a similar name. Require resolved current on-site
   mappings before cutover. Report existing conflicts for review without changing
   the public version. Recheck unresolved working drafts before publication.
4. Extend the [seed](../../packages/db/src/seed.ts) for A/E1, A/E2 and B/E3 with
   namesakes in different buildings, exclusive and shared rooms, a route with no
   accessibility information, an online item, an overnight run and two editors.
   Run twice. Use controlled clocks and transient lock fixtures outside the seed.
5. Follow [controlled rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout).
   On rollback pause affected writes and publication, drain transactions, invalidate
   transient lock references and retain mappings, drafts, outcomes and history.
   Serve the last safe release through P4–P6. Never allow a legacy write to bypass a
   confirmed conflict. Reconcile revisions and require fresh locks before resuming
   any previously locked edit.

## Tenant isolation and permissions

Apply [tenant isolation](../ARCHITECTURE.md#tenant-isolation),
[permissions](../ARCHITECTURE.md#permissions) and invariants 3, 4 and 8. Force RLS
and `tenant_isolation` on new tenant relations. Use `TenantContextService.tx()`,
the tenant write lock, explicit column grants and
[database verification](../../packages/db/src/verify.ts). No new cross-tenant read.
Keep directory internals, presence and locks out of global schedule and admin reads.
Expire transient records within the relevant tenant. Retain no activity history
beyond its operational purpose.

Check tenant suspension, pilot, edition, active membership, expiry and authority
at every operation. Apply scope before filtering, paging and counts. A head cannot
overwrite a newer edit or impersonate a lock holder. A room volunteer, speaker,
ticket operator, partner or platform admin has no scheduling authority by role
alone. A lock grants no publication, contact, assessment, export or booking rights.
Where later scoped permissions apply, checking a conflict with another block must
not expose that block's private details.

## Tests

### Playwright acceptance

Use [UC-16 and UC-01](../../e2e/programme/publication.ts) for concurrent editing
and the urgent move. Use [U-03](../../e2e/programme/outcomes.spec.ts) for the
public running state. Run both journeys in guided and full mode and the UX check
once per convention and device across all seven conventions. Use the
[lock regression](../../e2e/programme/sync.spec.ts) for the five-minute lifetime,
warning and renewal. The local clock and simulated editors cannot prove server
enforcement or isolation.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(01|16) |U-03 '
~~~

Write product cases first in `e2e/specs/programme-scheduling.spec.ts` with the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas).
Use two independent authenticated editor contexts, a visitor, a speaker and an
attendee as applicable. Control server time. Run desktop and `@mobile` in English
and Polish. Verify visible outcomes on both sides after reload.

| Case  | Actors and source                  | Observable result                                                                                                                                                                                                  |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S4-01 | TP-09, TP-01 · UC-16               | Create two buildings with identically named rooms. Distinguish both in the directory and timetable. Rename one and keep its identity. Refuse an orphaned assignment.                                               |
| S4-02 | TP-09, TP-16 · UC-04, UC-16        | Reconcile a unique label and ambiguous imports. Confirm a group mapping, retry and compare IDs, likes and source keys. Reject a stale mapping. Preserve independent repeats.                                       |
| S4-03 | TP-09, TP-01 · UC-16               | Schedule a manual item and an accepted unscheduled occurrence. Keep an online run without a room. Save an unresolved physical location and refuse its publication.                                                 |
| S4-04 | TP-09, TP-16 · UC-16               | Show active editors. Work concurrently without locks. Keep an unsent duration and a private slot out of the other editor's view, conflict calculations and release.                                                |
| S4-05 | TP-16, TP-09 · UC-16               | Race for room C. Exactly one editor obtains the whole room. The other sees its holder and can inspect C and edit another room. Confirm protection on another day and for a shared room.                            |
| S4-06 | TP-16, TP-09 · UC-16               | Try to move into and out of C using the form, grid, import and urgent path. Deny a conflicting edit without partial effects. Preserve an unrelated title edit.                                                     |
| S4-07 | TP-16, TP-09 · UC-16               | Test immediately before, at and after five idle minutes. Poll from both sessions. Acquire after expiry with cleanup stopped. Deny another editor's release and a late renewal of the old lock.                     |
| S4-08 | TP-16, TP-09 · UC-16               | Release and reacquire the same room. Retry an obsolete release and save from a second tab of the original account. The new lock survives.                                                                          |
| S4-09 | TP-16, TP-09 · UC-01, UC-16        | After expiry save a new time as the other editor. Return with an unsaved change. Refuse the stale save, show both versions and reconcile. Repeat in reverse order.                                                 |
| S4-10 | TP-15, TP-09, TP-08 · UC-16        | Revoke scheduling during a lock. Reject renewal, save and urgent move. Check a reader cannot take a lock. Restore authority without reviving stale ownership.                                                      |
| S4-11 | TP-09, TP-05 · UC-16               | Compare starts at 14:59 and 15:00 after a 15:00 finish. Add mandatory ten-minute changeover. Block 15:09 in the same exclusive room and allow 15:10. Check mandatory setup separately.                             |
| S4-12 | TP-09, TP-05 · UC-16               | Compare shared and exclusive use. Keep parallel shared use possible. Block the same confirmed speaker in different rooms and in a shared room. Warn for equal manual names alone.                                  |
| S4-13 | TP-09, TP-05, TP-07 · UC-06, UC-16 | Intersect two availability windows, then make the intersection empty. Distinguish missing availability. Show the 18:00 availability warning for a 15:00 slot on reply and release.                                 |
| S4-14 | TP-09, TP-16 · UC-16               | Check missing and unverified equipment, short transfer, three consecutive appearances and insufficient optional setup. Show affected runs. Allow warning-only publication and block mandatory occupancy conflicts. |
| S4-15 | TP-09, TP-01 · UC-16               | Save a reversed interval. Refuse release. Correct it across midnight. Check the local day, overnight overlap and a time zone offset change. Preserve the actual instants on reload.                                |
| S4-16 | TP-09, TP-16 · UC-01, UC-16        | Stage a room swap. Refuse one urgent move by UI and direct request. Recheck both destinations and publish the valid pair in a full release. No half swap is visible.                                               |
| S4-17 | TP-09, TP-01 · UC-01, QA-20        | Publish W-17 alone. Keep the saved title, cast edits and P-02 draft private. Verify ON-01 and the unchanged run's timestamp. A private move cannot free a public destination.                                      |
| S4-18 | TP-09, TP-16 · UC-16               | Change a room, assignment, mandatory buffer or confirmed cast after preview. Refuse a stale release and compare again. Preserve the current public version and all unrelated drafts.                               |
| S4-19 | TP-05, TP-07, TP-09 · UC-01, UC-06 | Compare preview, refused release and published move. Reconfirm both affected speakers after the move. Preserve replies for a name correction and a separate occurrence.                                            |
| S4-20 | TP-01, TP-02, TP-09 · UC-01, U-03  | Publish a move to another floor. Follow the old link and a like. Check building, room, floor and directions together. Move to a room with missing information and remove old access instructions.                  |
| S4-21 | TP-02, TP-09, TP-10 · UC-18        | Change directions alone. Check all affected occurrences, P6 change data and copies. Leave a namesake in another building unchanged. Verify the old-door task after a move.                                         |
| S4-22 | TP-01, TP-09 · U-03                | At 14:15 show W-17 running until 15:00. Switch days and return. At 15:00 it has ended. In another run cancel it and preserve the cancellation link without ongoing occupancy.                                      |
| S4-23 | TP-12, TP-10, TP-20 · UC-16        | Copy room, presence and lock links across A/E2 and B/E3. Deny A/E1 data and mutations to unrelated memberships, room volunteers and admin alone. Check counts and error bodies.                                    |
| S4-24 | TP-09, TP-01 · UC-01, UC-16, U-03  | On a 360 px phone and by keyboard choose a slot without dragging, resolve a conflict, change language and return to the same day. Check notifications, status announcements and restored focus.                    |
| S4-25 | TP-16, TP-09 · UC-16               | Edit a duration in C without saving. Verify renewal for five minutes from activity. The other editor sees the new expiry and no private value. Retry the activity without another extension.                       |
| S4-26 | TP-16, TP-09 · UC-16               | At four idle minutes hear the warning. Extend by keyboard, check the fresh deadline and release early. The other editor acquires C immediately. Preserve the local draft.                                          |
| S4-27 | TP-16, TP-09 · UC-16               | Leave C open, refresh, poll and edit another room. C expires on time. Return from a suspended tab after a competing save. Refuse late renewal and compare both versions without losing local input.                |

### Unit and integration acceptance

| Area                    | Evidence required                                                                                                                                                                                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scheduling              | Table-test R1–R4 across zones, midnight, equal boundaries, compulsory setup and changeover, repeated runs, shared use, missing data and empty availability. Compare confirmed identity with equal labels.                                                                                                                                        |
| Concurrency             | Test R5 and R5a with separate connections and a controlled clock. Race acquisition, renewal, expiry, release, revocation and reacquisition. Exercise both rooms of a move, a stale holder, two tabs and an expired session. Verify no transaction spans user interaction.                                                                        |
| Publication             | Compare full and urgent candidates under R6–R7 with the P3 baseline. Verify swap dependencies, route fan-out, stale previews, release rollback, S1 replies, P4 views, P5 schedule and P6 handover. Test failed and retried writes.                                                                                                               |
| API                     | Extend [programme tests](../../apps/api/test/program.test.ts), [route needs](../../apps/api/test/route-needs.ts), [public reads](../../apps/api/test/public.test.ts) and [write races](../../apps/api/test/write-races.ts). Cover malformed inputs, forged parents, suspension, membership expiry, duplicate operations and private projections. |
| Persistence             | Extend [RLS](../../packages/db/test/rls.test.ts), [invariants](../../packages/db/test/invariants.test.ts) and [verification](../../packages/db/test/verify.test.ts). Exercise wrong parents, reparenting, foreign lock attempts, referenced rooms, seed stability, repeat migration and rollback.                                                |
| Accessibility and scale | Check grid and list parity, keyboard movement, focus recovery, translated messages, status announcements and missing access information. Exercise the P1 edition limit with overlapping runs, repeated names and ten-person casts.                                                                                                               |

Keep API and full-stack E2E separate. Apply the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
and [C06 checks](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
to MVP 2 and the preceding stage. Rehearse simultaneous editing with organisers
using the Dni Fantastyki and Pyrkon profiles. Follow an urgent move through the
personal schedule and old-door handover within five minutes. Check all four A03
profiles and include a regular screen reader user. Keep observed results separate
from automated evidence. S4 alone cannot open MVP 2.

## Out of scope

S3 owns invitations and readiness. S6 owns room reports. MVP 3 adds booking capacity
protection, reservations and room admission. F1 adds narrower permissions. F2 adds
time-range locks, real-time collaboration, conflict escalation, selective publication
and configurable exceptions. F4 adds shared locations and map routes. No lock
overrides a later guarantee or physical capacity rule.
