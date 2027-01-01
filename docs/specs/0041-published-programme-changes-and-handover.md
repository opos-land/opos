# Published programme changes and handover

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 1, P6](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
- Depends on: [P5, Likes and personal schedule](0040-likes-and-personal-schedule.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md), [0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md), [0214](../adr/0214-check-public-programme-versions-while-visible.md) and [0216](../adr/0216-offer-portal-notices-with-optional-email-for-programme-changes.md)

## Goal

After an urgent move, a visitor can check the original link and a signed-in attendee can
find the same change in their plan. An editor can tell which door sign and external copies
still need updating. A recipient who requested a reminder can find the notice for the
affected occurrence. No private draft, contact or list of recipients travels with a copy.

P6 completes the [MVP 1 flow](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
through the handover at the old room. Use the [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
and the [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline).
The proposed storage, delivery and route contracts below are for review. Completing P6
makes the private dress rehearsal possible. Public opening still requires the pilot gates.

## Business rules

### One published change across all views

**R1 · A04, B02, B08.** Use the [P3 release](0038-programme-releases.md#public-effect-and-history)
as the source of every public difference. Compare it with its committed predecessor,
by tenant, edition and occurrence UUID. Keep one change per affected occurrence and
release even if several fields changed. A new release of an unrelated item leaves the
occurrence's previous slot and last change instant intact. Never infer a change from
draft timestamps, a like, an import, migration or a preview.

| Event                                   | Visible result                                                                                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First full release                      | Supply the complete numbered programme. Establish a baseline without inventing previous slots, cancellations, historical notices or earlier releases.                                     |
| Addition or public edit                 | Identify the run and the changed public fields. A repeat has its own ID and link. A text correction alone does not imply a move.                                                          |
| Time or location change                 | Show previous and current date, time, building and room, the publication time and current written directions. Include the convention time zone.                                           |
| Changed directions or accessibility     | Identify every affected occurrence even if its time and room are unchanged. Remove obsolete instructions. Mark missing access information explicitly.                                     |
| Cancellation                            | Retain the original link, last slot and public cancellation. Remove joining actions and directions inviting attendance. Preserve P5 likes and access to the configured organiser contact. |
| Failed, refused or repeated publication | No extra change, task, notice or version. Keep the last complete release available.                                                                                                       |

**R2 · B05, B08, C01, C02.** Offer an edition-wide list of published changes without
sign-in. Show the newest release first, its number and publication time, and the affected
runs with stable detail links. Distinguish the change at that release from the current
destination if the same item moved again. Keep the visitor's place on return. A move
outside the current plan filters remains discoverable. With no differences show an
empty state and a link to the current programme.

Through the edition end, show changes in the public list, detail, personal schedule and
change list. Apply [P4 refresh and visibility](0039-public-programme-and-item-detail.md#checking-for-changes)
and [P5 schedule rules](0040-likes-and-personal-schedule.md#reading-the-schedule). Use
one version for each response and display the last successful refresh separately from
publication. After the edition keep the final programme and cancellations available
while public. An editor's release history grants no public archive.

### Personal change notices

**R3 · C03, C04.** In MVP 1 an account explicitly enables reminders for a liked occurrence.
Explain which changes qualify and where notices arrive before enabling the choice.
Show the same setting on the occurrence and in the plan. A like alone supplies no
subscription. Enable, disable and retry without creating duplicate preferences. Turning
reminders off keeps the like. Withdrawal removes the associated preference atomically
under [P5](0040-likes-and-personal-schedule.md#one-choice-per-account-and-occurrence).
Adding the like again starts with reminders off.

Follow [ADR 0216](../adr/0216-offer-portal-notices-with-optional-email-for-programme-changes.md).
Offer one setting per liked occurrence in both views. The public change list and the
personal schedule update under all three choices.

| Choice           | Portal notice                   | Email                                                |
| ---------------- | ------------------------------- | ---------------------------------------------------- |
| Off, the default | None                            | None                                                 |
| OPOS only        | One personal notice in the plan | None                                                 |
| OPOS and email   | One personal notice in the plan | One message to the account's confirmed email address |

Recheck each channel against the choice at publication and the uninterrupted opt-in
through dispatch. Enabling email later never sends an earlier change. Switching to
OPOS only suppresses pending email without losing a pending portal notice. Never
resend a completed notice on a settings change. Reject an email-only mode and
caller-supplied recipient addresses.

**R4 · B08, C03, C04.** A published change to the day, time, location, route or
cancellation qualifies for a personal notice. Include the affected public slot, the
change, release number, time, current directions where applicable and the original
link. Do not copy another occurrence's change from the same release into the notice.
Public text edits remain visible in the edition list. A reminder for one run gives
no rights to a repeat.

| Recipient at publication                   | Delivery rule                                                                                                                                                                      |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visitor or account with a like alone       | Public information and the applicable plan update only. No personal notice.                                                                                                        |
| Account with an active reminder            | Queue one delivery per selected channel for the affected run. A later opt-in cannot subscribe to earlier changes. A cancellation still reaches the account that requested updates. |
| Cast and confirmed attendees               | Add these independent reasons when their respective workflows are live. A manual name, ticket purchase or external link alone establishes no recipient.                            |
| Several eligible reasons for one recipient | Deliver once per selected channel and change. Removing an optional reminder does not remove a separate valid reason.                                                               |

**R5 · C04, E07.** Check eligibility again before dispatch. Honour withdrawal, deletion,
suspension, visibility and rollout changes. An opt-out followed by a new opt-in cannot
revive an old queued message. A successful send completes that delivery task. A read,
download or acknowledgement is never required. A missing acknowledgement cannot cancel
a place. A failure remains visible to the responsible editor without identifying the
recipient. Retry only outstanding deliveries. Never delay publication, a sign or another
copy while a channel is unavailable.

### Public downloads and the old room

**R6 · B09, B10, C05.** Supply the [public copy](../briefs/0004-programme-across-convention-scales.md#partners-and-public-copies)
for apps and printers. Identify the edition, release number, publication instant and
convention time zone on every public artefact. Keep the time of generation separate.
A downloaded copy remains a snapshot. Provide a way to check the current programme.
Never silently combine a v4 table with v5 differences. If a requested version is no
longer current, direct the user to the new release before generating the copy.

| Artefact               | Content and boundary                                                                                                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public programme table | UTF-8 TSV with a declared layout, stable OPOS IDs, public codes, titles, slots with offsets, building and room, public credits, language, status, entry information, directions and release context. Keep cancellations identifiable. |
| Public change download | Structured current release differences, including cancellations, keyed by occurrence ID. Preserve prior and current values, the applicable version and the link. Include no private workflow state.                                   |
| Saved personal notices | An authenticated recipient may download their own delivered changes. Scope the file to the selected edition and account. Exclude recipient addresses, other accounts, delivery keys and unrelated changes.                            |
| Old-door sign          | A printable notice for the affected occurrence, with the old location, revised slot and destination or cancellation, written directions where available, original link, release number and publication time.                          |

Apply [P2 exchange rules](0037-programme-import-and-reconciliation.md#exchange-layouts).
A re-import of the public table uses the OPOS ID for matching, the edition and version
for validation and only the title as editable content. Preserve Polish characters,
literal quotes, tabs, line breaks and formula-like text safely. Keep all exports free
of unpublished edits, account identifiers, contacts, private notes, rosters and lists
of likes. An aggregate count never identifies a recipient. Generating a public copy
does not grant access to the working export.

**R7 · B09, B10, C05.** Track each affected sign and each external destination
independently of personal notices. Identify the responsible person for every copy.
Record what needs updating, the target version, who confirmed the work and when.
Printing or downloading does not confirm replacement. A partner can receive a public
copy without programme access. A copy assignment never grants authority to edit or
publish the schedule.

- For a move, direct staff to the old room. For a cancellation identify the last
  published slot and make the cancellation explicit. For revised directions update
  each affected sign. A purely online change creates no physical door task.
- Keep print, app and other configured destinations separate. One acknowledgement
  cannot complete another task. The convention handles booklet layout. Manual
  confirmation records the external action and never claims an automatic partner sync.
- A later move or cancellation invalidates obsolete instructions. Keep evidence of
  completed work. If an earlier sign is still outstanding, show the current destination
  at every affected old location. Refuse stale confirmations. A later unrelated release
  cannot reopen a completed sign for an unchanged occurrence.

### Worked example

Use [UC-18](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-18--reach-people-after-a-move)
and [UC-01](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-01--publish-only-the-urgent-move).
In A/E1, TP-02 enables a reminder for W-17. TP-03 likes the same run without a reminder.
TP-01 has a printed v3 showing Saturday 14:00 in A. TP-09 saves a move while P-02 has
a private title correction.

1. Before publication both plans and the public copy still show v3. No task exists.
2. At 12:04 TP-09 publishes just the W-17 move in v4. The original link, both plans,
   change list and new file show 14:30 in C. The change identifies 14:00 in A.
   Neither P-02's draft nor the unchanged online item ON-01 appears in the difference.
3. TP-02 receives one notice. TP-03 sees the same public move without a personal notice.
   TP-01 can follow the old link and the written route. The printed v3 remains dated v3.
4. The team hands the v4 sign to staff at A and records replacement. Confirm the app
   copy separately. The print task remains outstanding until its own confirmation.
5. Release only P-02 at 12:05. W-17 retains its 12:04 change time. Repeat with a
   directions-only correction and then cancellation. The original W-17 link survives.

## Shape

### Portal and panel

- Add `/:tenantSlug/:editionSlug/program/changes` to the [P4 portal](0039-public-programme-and-item-detail.md#portal-and-page-metadata).
  Match the fixed path before the occurrence parameter. Link from the programme, item
  detail and plan. Use the same publication checks, convention time zone, stable links,
  version checks and return focus as P4. Expose a public document head through the
  [server routes](../../apps/portal/src/server/routes.ts) using sessionless public reads.
  No inbox, recipient or assignment data appears in a shared link or head.
- In the P5 plan and item detail, let the account choose reminders and read its notices
  under the same signed-in session. Identify the edition and affected occurrence on
  every notice. Link to the current detail even if the notice is older. Keep delivered
  notices distinct from the public change list. Explain an empty result, unavailable
  data and a failed download separately. Clear private data on account changes.
- In the release desk, show the version, publication time and outstanding tasks by
  destination and occurrence. Give each task a linked row and detail page. Show the
  expected version, old location and new instructions before confirmation. Give
  explicit outcomes for assignment, confirmation, refusal and retry. A separate action
  to simulate sending is confined to the rehearsal. Publication schedules real work.
- Use shared UI, page titles, English Lingui messages and Polish translations. Preserve
  programme content in its source language. Use accessible names for repeated titles,
  text for status, keyboard navigation and visible focus. Announce relevant changes
  without moving focus. Confirm irreversible actions under ADR 0023.

### Proposed contract

Use the [contract conventions](../ARCHITECTURE.md#api-conventions). Public paths are
relative to `/public/tenants/{slug}/editions/{editionSlug}/program`. Private paths
are relative to `/editions/{editionId}` with `X-Tenant-Slug`. Resolve the actual
tenant and edition before any resource lookup.

| Operation                                                                  | Access                                                     | Result                                                                                                                                                            |
| -------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/changes`                                                             | Public under P4                                            | Ordered public differences with stable links and the current release identity. Bind continuations to the same version.                                            |
| GET `/table` and GET `/changes/download`                                   | Public under P4                                            | P2-compatible public table and structured public differences. Check the requested release against the current one.                                                |
| GET, PUT and DELETE `/program-items/{programItemId}/reminder`              | Signed-in account, own preference                          | GET the R3 setting. PUT OPOS only or OPOS and email. DELETE returns to off. Require an active own like for enabling. Repeated changes to the same state are safe. |
| GET `/program-notices` and GET `/program-notices/download`                 | Signed-in account, own notices                             | Return only delivered notices for the caller in this edition. Recheck visibility and ownership for the file.                                                      |
| GET `/program-handover`                                                    | Edition programme read                                     | Release, destination and task status. Include aggregate delivery outcomes only.                                                                                   |
| GET `/program-handover/{taskId}` and GET `/program-handover/{taskId}/sign` | Edition programme read or current assignment for this task | Return permitted instructions for this task. A sign requires the matching occurrence and old location.                                                            |
| PUT `/program-handover/{taskId}/assignment`                                | Edition programme write                                    | Assign or replace the responsible account against the current task revision. Recheck authority on both sides.                                                     |
| POST `/program-handover/{taskId}/confirm`                                  | Current assignee or authorised edition editor              | Confirm a specific task revision and target version. A retry of the same confirmation returns its recorded outcome.                                               |

Use strict input and response schemas. Reject malformed input with 400, unauthenticated
private calls with 401, insufficient authority with 403 and unavailable or foreign
resources under an authorised scope with 404. Use distinct 409 codes for stale versions,
changed assignment revisions and ineligible reminder choices. Recheck grants before any
retry. Do not reveal whether someone else likes an item. Use bounded downloads, safe
filenames, explicit content types and the repository's file response rules. Keep private
responses and downloads out of shared caches.

### Persistence and delivery

| Edition-scoped data  | Contract                                                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Published difference | Use the P3 predecessor and immutable release membership. Identify a change by tenant, edition, release and occurrence. Do not maintain a second editable schedule.                                              |
| Reminder preference  | Bind the owning account and occurrence to the current P5 like. Keep one current preference per account and run, with the R3 mode and an independent identity per channel that changes only on renewed opt-in.   |
| Delivery work        | Keep the change, eligible recipient, reason, preference identity where applicable, channel, attempt state and outcome. Enforce uniqueness per change, recipient and channel. Keep recipient details private.    |
| Personal notice      | Bind the delivered result to its owning account and change. Permit one durable result for an identical delivery. Retain the public facts needed for the notice subject to current redaction rules.              |
| Handover task        | Bind the release to a destination or affected occurrence and previous location. Keep task revision, assignee, status and confirmation actor and instant. Enforce one task per affected target for that release. |

1. In the P3 transaction persist the release and the durable work needed for notices
   and handover. Record eligible channels and their opt-in identities at publication.
   Keep external calls outside the write lock. Rollback leaves no work. Preserve P3 confirmation
   identity on retries. A rehearsal cannot consume a live version or queue live messages.
2. Claim outstanding work in bounded batches. Recheck R3–R5 and the current release
   before dispatch. Suppress stale unsent directions when a later published correction
   supersedes them. An unrelated release does not supersede a move. Keep the public
   difference available under R2 even if a notice cannot be delivered.
3. For a portal notice commit the recipient-visible record and delivery outcome
   together. For email use the [API mail service](../../apps/api/src/modules/mail/mail.service.ts)
   and the recipient's locale. Resolve the current confirmed account address just before
   sending. Never take it from a speaker contact, an order, a queued address or the
   organiser. If no eligible address remains, withhold email and preserve portal delivery.
   Include the R4 change and original public link. Keep addresses out of the panel,
   exports and logs. Track SMTP acceptance separately from a read. Retry only failed
   work and reconcile uncertain outcomes before retrying. Do not claim exactly-once
   external delivery without provider evidence.
4. Confirm a sign or copy under the tenant write lock. Match the task ID, assignment,
   revision and target version. A stale action cannot complete newer work. Use the
   current public destination on reprint. Neither a release retry nor a second worker
   duplicates a task or overwrites the original confirmation.

### Migration, opening and rollback

Use the [feature checklist](../ARCHITECTURE.md#adding-a-feature). Introduce the schema
additively. Preserve existing P1 IDs, P2 mappings, P3 releases and P5 likes. Existing
likes start with no reminder. Derive permitted public differences from verifiable P3
releases only. Never backfill sends, acknowledgements or delivery times. For existing
external copies let the editor inspect the current release before recording their state.
Extend the [seed](../../packages/db/src/seed.ts) with deterministic scoped releases,
repeat occurrences, preferences, a cancellation and separate outstanding destinations.
Run it twice without creating duplicate tasks or contacting real recipients.

Follow [ADR 0209](../adr/0209-reopen-the-programme-through-staged-pilots.md). Use
isolated sample data and test recipients through the dress rehearsal. Verify paused
workers, direct requests and already open tabs. Before rollback stop new dispatches,
drain in-flight work, reconcile uncertain outcomes and preserve the last committed
release, choices and confirmations. Resume by rechecking outstanding work against
current access and superseding corrections. Never resend completed work on reopening.

## Tenant isolation and permissions

**R8 · A07, E03, E04.** Apply [tenant isolation](../ARCHITECTURE.md#tenant-isolation).
Force RLS and `tenant_isolation` on new relations. Use tenant-first indexes, named
constraints, composite tenant and edition references, standard IDs and timestamps.
Keep releases, occurrences, tasks and deliveries under the same parent. Verify policies,
trigger behaviour, cascades and exact column grants in [database verification](../../packages/db/src/verify.ts).
Remove account-bound preferences and private notices on deletion, stop pending sends and
preserve unrelated programme entries. Respect edition and tenant deletion.

Use the authenticated tenant context for personal operations. Resolve the account from
the session. Programme read or write, a head role, a ticket, a partner relationship or
an admin role never authorises reading another account's notices. Use the current
edition programme grant for editorial operations. An assigned person can inspect and
confirm only their own task. A partner assigned one app copy receives no panel grant.
A volunteer assigned another room cannot retrieve this sign. In MVP 1 an editor can
hand staff the sign directly. Room operations and roster access remain separate.

The only proposed additional cross-tenant read is the API job's bounded scan for due
work identifiers, through [GlobalDbService](../../apps/api/src/common/database/global-db.service.ts).
Skip suspended tenants. Resolve each task inside its own tenant transaction. Expose no
address, notice content or recipient list to the global role. Register the bound and
minimum identifier grants with the architecture and verification at implementation.
No global change to the personal schedule query. Keep all clients behind the API.

## Tests

### Playwright acceptance

[UC-18 and UC-01](../../e2e/programme/publication.ts) rehearse the release, old room,
external copy, notice download, original link and personal schedule. UC-03 supplies the
reminder choice and UC-04 the public file round trip. Run the seven convention samples
in guided and full mode on desktop and a touch phone. Apply only the MVP 1 behaviour of
each example. A simulation proves neither delivery nor a physical sign replacement.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(01|03|04|18) '
~~~

Write product tests first in `e2e/specs/programme-changes.spec.ts`. Use the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas)
in separate sessions. Name tests with the accepted spec, case and observable result.
Cover desktop and `@mobile` in English and Polish. Assert the sender's outcome, the
receiving view after reload and the contents of actual downloads. Use controlled time,
isolated destinations and a separate recipient without an opt-in.

| Case  | Actors and source                         | Observable result                                                                                                                                                                                               |
| ----- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P6-01 | TP-09, TP-01 · UC-01                      | Compare an empty change list, first release, saved draft and refused publication. Verify no invented history, notice or sign.                                                                                   |
| P6-02 | TP-09, TP-02, TP-01 · UC-01, QA-20        | Publish W-17 alone. Check v4 and both slots on the same link, change list, plan and file. Exclude ON-01 and the P-02 draft.                                                                                     |
| P6-03 | TP-09, TP-02 · UC-18                      | Change directions without moving the slot. Check every affected occurrence and saved notice. Remove old accessibility instructions. Leave an unrelated building with the same room label intact.                |
| P6-04 | TP-09, TP-01 · UC-01                      | Publish two moves and then an unrelated edit. Check the latest destination, each move's time and the unchanged timestamp on the third release.                                                                  |
| P6-05 | TP-09, TP-02 · UC-01, UC-18               | Cancel W-17. Check the link, change list, cancellation sign, public contact, existing like and requested notice. W-18 remains active.                                                                           |
| P6-06 | TP-02, TP-03 · UC-03, QA-28               | Only TP-02 requests reminders. Publish the move. Both plans update, only TP-02 receives a notice. A visitor sees neither account's choices.                                                                     |
| P6-07 | TP-02 · UC-03                             | Disable reminders and retain the like. Enable again, withdraw the like and restore it before cancellation. Verify that reminders remain off in all views.                                                       |
| P6-08 | TP-02, TP-09 · UC-18                      | Opt in after publication and receive no old notice. Pause delivery, opt out and back in. The old work stays suppressed. A later qualifying move generates one new notice.                                       |
| P6-09 | TP-02, TP-03 · UC-18                      | Download personal notices. Check edition, time zone, version, directions and only the permitted occurrences. Change account and deny reuse of the private result.                                               |
| P6-10 | TP-19, TP-09 · UC-04, P2-09               | Download the public TSV. Re-import unchanged, then correct a title. Verify the restricted editable fields, stable IDs and absence of private data.                                                              |
| P6-11 | TP-01, TP-09 · UC-18                      | Keep a v3 download. Request v4 files while v5 commits. Reject mixed versions, refresh and verify a single complete result. Check the timestamp on the original copy.                                            |
| P6-12 | TP-09, TP-10 · UC-18                      | Print the v4 sign for A. Check the old slot, new room C and directions. Download alone leaves the task open. Record replacement and reload.                                                                     |
| P6-13 | TP-09, TP-16 · UC-01                      | Move A to C and then C to B before confirmation. Refuse an obsolete confirmation. Verify current directions at both affected doors.                                                                             |
| P6-14 | TP-19, TP-09 · UC-18                      | Assign the app and print copies separately. Confirm the app only. Check the print and door tasks stay outstanding. Deny release and private export to the partner.                                              |
| P6-15 | TP-10, TP-15 · UC-18                      | Give an assignment for R-12 alone. Deny the W-17 sign. Assign W-17 explicitly, then reassign it. Refuse the former assignee's stale direct link.                                                                |
| P6-16 | TP-08, TP-12a, TP-12b · UC-18             | Test read-only inspection, denied assignment and mixed parents with equal codes. Check the public and private routes, file responses and page heads.                                                            |
| P6-17 | TP-02, TP-09 · UC-18                      | Fail dispatch, complete one copy independently and retry. Observe one delivered result. No read confirmation is needed. A second retry changes no completed task.                                               |
| P6-18 | TP-09, TP-02 · UC-01                      | Preview, pause rollout and resume. Verify isolation of rehearsals, no live recipient, no duplicate release or delivery and no draft in shared links.                                                            |
| P6-19 | TP-01, TP-02 · UC-18, C06                 | At 360 px and by keyboard follow the changed slot, compare written directions and return to filtered results. Verify visible focus and that the update is announced once.                                       |
| P6-20 | TP-15, TP-09, TP-02 · UC-04, UC-01, UC-18 | Rehearse import twice, correct, publish, request a reminder and release an urgent move. Time the public change, personal plan and staff handover separately. Confirm no rating or booking.                      |
| P6-21 | TP-02, TP-03 · UC-03, UC-18               | Exercise all three settings across detail and plan. Reload and publish a move. Check zero, one portal notice, or one portal notice and one test email respectively. Verify the same public update for everyone. |
| P6-22 | TP-02, TP-09 · UC-18                      | Pause delivery, disable only email and enable it again. The pending portal notice survives. Only the next qualifying change reaches both channels. Check withdrawal and renewed like start with reminders off.  |
| P6-23 | TP-02, TP-09 · UC-18                      | Fail email after portal delivery. Reconcile and retry only email. Inspect the test mailbox, content, local time and link. Verify a single portal notice and no recipient details in editorial outcomes.         |

### Unit and integration acceptance

| Area             | Evidence required                                                                                                                                                                                                                                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projection       | Compare predecessor and candidate by ID. Test repeats, unrelated titles, midnight and offset transitions, online items, shared directions, removed instructions, cancellations and redaction.                                                                                                                                           |
| Transactions     | Inject failure before and after each release and queue write. Race confirmation, reassignment, cancellation, reminder withdrawal and two workers. Check the last committed version and no duplicate tasks.                                                                                                                              |
| Delivery         | Use controlled recipients and a test transport for each approved channel. Exercise failure, uncertain acceptance, retry, opt-in timing, independent reasons, account deletion and supersession. Verify aggregate status without exposing identities.                                                                                    |
| Mail boundary    | Use isolated mailboxes. Test confirmed address replacement, loss of confirmation, deletion, two languages, forged destinations, a late opt-out and uncertain SMTP acceptance. Verify no real send during rehearsal.                                                                                                                     |
| API and database | Extend [route needs](../../apps/api/test/route-needs.ts), [write races](../../apps/api/test/write-races.ts), [public reads](../../apps/api/test/public.test.ts) and [engagement](../../apps/api/test/engagement.test.ts). Check parent references, forced RLS, exact global grants, job bounds, suspension, repeated seed and rollback. |
| Files            | Check release consistency during concurrent publication, access on each request, content type, quoting, formula safety, timezone offsets, P2 round trips and no personal data in public files.                                                                                                                                          |
| Portal and panel | Verify [head parity](../../apps/portal/src/server/routes.router.test.ts), private cache eviction, action outcomes, refusal, retry, accessibility, translations, print legibility and performance with 1,000 items.                                                                                                                      |

Run API and full-stack E2E separately. Verify backlog recovery and estimate dispatch
latency under representative load. Record any simulated outcomes separately from
confirmed staff or recipient actions.

### MVP 1 pilot acceptance

Apply [A10](../briefs/0004-programme-across-convention-scales.md#11-checks-with-real-people),
[C06](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
and the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
to P1–P6 together. Aim for two organisers before implementation, covering the Nordcon and
Dni Fantastyki profiles. Verify all four reference profiles including Fantasmagoria and
Pyrkon, plus access denials and recovery. Keep additional configurations and deferred
later-stage checks identifiable.

Before opening, require passing unit, integration and E2E tests, no known critical defects
and a rehearsal on the working product with at least one organiser using a real or
anonymised programme. For an urgent move, within five minutes the change must be public,
visible in the personal schedule and handed over to staff at the old room. Record the
start, each observed time, edition configuration, actor, device, build and evidence.
Check actual sign replacement separately. Outstanding external copies stay visible.

Include automated accessibility checks in CI and independent completion with a regular
screen reader user at the pilot. Record keyboard, zoom, focus, contrast and announcements
on NVDA, VoiceOver and TalkBack separately. Pause for a blocking barrier. Require the
WCAG 2.2 AA audit before general opening and after substantial UI changes. Successful
prototype runs alone cannot open a stage.

## Out of scope

Later stages add cast and booking delivery reasons, room operations, partner integrations,
push, last-visit filters, intentional offline browsing and a public archive. A downloaded
snapshot has no live synchronisation. The convention lays out the booklet. P6 does not
allocate seats, record admission, handle reports or replace the ticket reminder service.
