# Programme calls and applications

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 2, S2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2)
- Depends on: [P1, Programme occurrences and draft editing](0036-programme-occurrences-and-draft-editing.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md) and [0218](../adr/0218-give-requested-programme-revisions-an-independent-deadline.md)

## Goal

An organiser opens a call for one edition. A signed-in speaker proposes a programme
item or applies for a specific role in a team item. Each applicant can check what
they shared, follow the application and work with the team to correct or withdraw it.

S2 covers intake in [MVP 2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2).
Use the [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
and [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline).
Build S1 and S2 independently. S2 can receive applications without creating a cast.
S3 joins the two for decisions and invitations. The contracts and storage below are
proposals for team review.

## Business rules

### Opening a call

**R1 · A06, A07, D01.** Recruitment is optional per edition. It can run before
the first programme release. Leave manual entry and external forms available
independently. Neither importing a schedule nor enabling bookings opens a call.
Programme write permits edition configuration under the default model. With separate
grants require edition-wide configuration. A block filter cannot change that scope.

Publish the formats, questions, available topics and roles, receiving team, applicable
documents and intake window together. Keep drafts private. Show dates and times in
the convention's time zone. Validate that opening precedes closing. Accept new
applications from opening until the closing instant, exclusive, by server time.
Closing stops new submissions even from an open form. Preserve existing receipts,
status, team handling and the ability to ask the team for help. Closing alone does
not decide any pending application.

**R2 · D02, D03, E05, E06.** OPOS supplies platform notices. The organiser supplies
edition terms. Confirm responsibilities, wording and versions with the legal reviewer
and record the approved retention settings under R8 before opening. Publish a stable
revision of the form and each document. A changed text under the same label gets a new
identity. A label alone cannot identify the text agreed to.

Show the applicable text before sending. Require explicit acceptance of the edition
terms presented for agreement and an explicit action to share this contact. Never
carry either choice across applications. Store a receipt for the submitted revision
with the applicant, tenant, edition, form revision, exact platform and edition
document revisions, required responses, sharing scope and server time. Retain the
corresponding texts under the approved policy. A later publication cannot rewrite a
receipt. If the published form, documents, recipient or target changed while the
applicant was editing, show the difference, preserve compatible input and require
a fresh review before submission. Never infer agreement from an account or a ticket.

### Applying

**R3 · A06, D01–D05.** Bind each application to the session account and edition.
Collect the common fields and the applicable format fields below. Validate both in
the form and on the server. Trim required text for validation. Keep the submitted
language independent of the interface language. Offer only questions published for
this format. Clear irrelevant answers when switching formats.

| Route or format | Input and checks                                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Common          | Require title, description, positive whole minutes of programme time, language, the applicant's role and availability. Collect proposed cast and equipment needs. Require answers to required edition questions.   |
| Own item        | Take the speaker's own proposal with its format. A proposed cast name creates no account link, invitation or authority to share someone else's contact.                                                            |
| Team role       | Select an offered topic and role for the exact team occurrence. Record motivation and availability. Show the selected context and any known time and room. Keep the team's programme data under editorial control. |
| RPG             | Collect minimum and maximum player counts, experience and content warnings. Require positive whole counts and a maximum at least as large as the minimum.                                                          |
| Workshop        | Collect materials and setup time. Validate setup as non-negative whole minutes. Keep it separate from programme duration, room changeover and contribution credit.                                                 |

Use dated availability in convention time. Reject invalid times and inverted ranges.
Preserve separate responses for the S4 intersection of cast availability. An unknown
slot remains explicitly unknown. Neither supplying availability nor seeing a slot
confirms attendance.

**R4 · A06, E01, E03.** Show the contact value, receiving organisers, tenant, edition,
proposal or role and known slot together before sharing. Show the account's optional
public name with the translated Anon fallback. Anon changes the credit only. Use a
separate contact reference for each submission even if the value is identical.
Do not search accounts by email, create an expert directory or reuse a contact from
another application. An independent talk and an application to join W-17 can coexist.
Submitting consumes no programme item or cast allowance, gives no speaker rights,
creates no slot, publishes nothing and issues no invitation, discount or ticket.

### Corrections and withdrawal

**R5 · D06, D07.** After submission, use requests through the team. The applicant
cannot overwrite a submitted version. Keep the last submitted content, the team's
request, a proposed correction and the S3 decision distinct. Show the current state,
who acts next and any applicant-facing instructions to the applicant and the assigned
team after reload. Never include an assessor's private note in those instructions.

| Action                                | Who may act and when                                                       | Visible result                                                                                                                                                                 |
| ------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Submit                                | Applicant during open intake                                               | One application and receipt. The team sees the submitted version.                                                                                                              |
| Ask for a correction                  | Applicant on a submitted, invited or accepted application                  | The team sees a pending request. Preserve the existing version. Pause any open offer's acceptance.                                                                             |
| Return for revision                   | Authorised reviewer on a submission or in response to a correction request | Show the applicant what to correct. Allow a revision only for that application. Retire a superseded offer before a fresh decision.                                             |
| Keep the original                     | Authorised team member handling a request                                  | Close the request without altering the submission. A coordinator may keep an original invitation only if still valid.                                                          |
| Resubmit                              | Original applicant against the outstanding revision request                | Validate changes and applicable documents again. Record a new revision and receipt on the same application. Show the revised content to the reviewer. No automatic acceptance. |
| Resolve a correction after acceptance | Authorised reviewer with a returned revision                               | Apply the correction or close without changes. Preserve the accepted role in either case. Route any programme edits through the draft and publication checks.                  |
| Ask to withdraw                       | Applicant while submitted, returned for revision or invited                | Show the pending withdrawal to both sides. Block competing edits, offers and acceptance.                                                                                       |
| Confirm withdrawal                    | Authorised reviewer handling that request                                  | Mark withdrawn, remove from active contact lists and clear pending revisions, actions and open invitations. Show the outcome to the applicant.                                 |

A confirmed withdrawal cannot be undone by a late resubmission or invitation reply.
Declining a role, invitation expiry, rejection and withdrawal are distinct outcomes.
Do not treat a request to correct an accepted item as a request to cancel it.

### Deadline for a requested revision

**R5a · D06, D07.** Apply [0218](../adr/0218-give-requested-programme-revisions-an-independent-deadline.md)
to an explicit request from the team, including one issued after closing. The edition
sets a default response period, initially seven days. Start it when the team issues
the request, even if the applicant asked for a correction earlier. Store an absolute
deadline for that request. Changing the edition default affects future requests only.
The assigned coordinator may shorten or extend the deadline for that application.
Show the effective date, time and convention time zone to both parties.

Accept a revision only from the applicant, for that request and application, while
server time is strictly before the current deadline. This permission never reopens
intake or authorises a new application. At the deadline stop accepting revisions and
return the outstanding request to the coordinator. Keep the application, prior
decision, accepted role and earlier receipts intact. Never auto-reject or clear an
acceptance hold on expiry. The coordinator can set a fresh future deadline on the
unresolved request or refer it for resolution under R5. A completed request, pending
withdrawal or withdrawn application cannot be reopened by a deadline change.

### Authority and handoff

**R6 · D04, D07–D09, D12.** The head or an assigned reviewer with current programme
access and assessment authority can handle requests in scope. Configuration, cast
membership and contact access alone grant no assessment authority. An applicant
who is also an org or the head cannot assess their own application, read
others' private assessment notes or handle their own request for the team. Refer it
to a different authorised person. Keep it pending if none is available. Apply the same
boundary after recusal. One authorised reviewer can request changes. No ranking,
scoring or committee sequence is required.

**R7 · B01, B02, D08–D12.** Pass the current submitted revision, target, request
state and availability to S3. Check pending requests again at decision and reply.
S3 owns acceptance of an independent item, invitation and verified role acceptance.
Recheck item and cast limits at the applicable transitions. A corrected description
does not confirm a role or slot. Keep contribution assessment, manual tickets
decisions and payments separate. A later change of slot follows S1 and S4.

**R8 · E03–E07.** Record the owner, deadline and hold policy per convention and
category for proposals, receipts, contacts and access events before collection.
Apply [S1 contact protection](0042-programme-people-and-cast.md#contacts-and-access-history)
to every organiser disclosure. Until that path is available keep organiser reveals
disabled. Programme write and assessment alone cannot reveal contacts. Keep contact
exports and mediated messaging unavailable in MVP 2. Honour withdrawal immediately
on confirmation. A hold preserves only permitted records and gives no access.
Account deletion ends access, removes links and account-only data, clears pending
actions and leaves existing programme items for coordinator review. Never recover
removed data from a receipt, import, release or account match.

### Worked example

In [UC-06](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-06--apply-and-confirm-independently),
TP-07 sends an own talk for A/E1 and separately selects the Q&A topic and host role
for W-17. TP-09 coordinates W-17 only. That assignment cannot reveal the talk's contact.
Changing the edition text under v1 leaves the first receipt readable against its own
revision. The second application shows the new text before submission.

In [UC-15](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-15--correct-an-application-and-separate-decisions),
TP-07 sends a workshop and requests a correction. TP-09 returns it. TP-07 corrects
the description and resubmits. TP-09 sees the new version. Repeat with TP-09 as
applicant and TP-15 handling the request. Only the private reviewer view shows notes.

## Shape

### Panel and portal

In the panel list calls under the edition programme. Use `calls/new` and
`calls/{callId}` for the form, preview, publication and closing. Keep questions,
role options and document references with the call. Preview the exact form for
each format. Show the effective time zone, window, recipient and publication status.
A failed publication leaves the current form in place. Keep the application queue
and each application's page separate. Use linked table rows, keyboard links and
independent controls. Show outstanding requests, current version, permitted history
and next action. Partition reviewer instructions from private assessment notes.
Set the default response period in edition settings. Show the effective deadline
beside the revision instructions in both applications. Offer the coordinator a
per-request date and time control and a queue of overdue requests. On expiry
replace resubmission with the current status and the team's next action.

In the portal link published calls from the edition at `/:tenantSlug/:editionSlug`.
Open a call at `calls/{callId}` beneath it. Preserve this destination through sign-in.
Use `applications/new` under the call to choose the path, fill in details, review
the contact and documents, then send. Show the receipt and a link back to the
applicant's list. Use `applications/{applicationId}` under the call for state,
requests, revised input and receipts. Keep this list and existing applications
reachable after intake closes. Register portal server heads. Use public call text
only for the public route and generic unlisted heads for private routes.

Preserve unsent fields through validation, navigation and language changes within
the same account, edition, call and form revision. Clear private state on sign-out,
account switch or loss of authority. Show what needs review on conflict. Keep focus
on the first invalid field, announce outcomes and support return to the originating
list. Use shared UI, page titles, Lingui and the Polish catalogue. Notify every write
and confirm irreversible actions in a modal naming their consequences. Check the
entire flow with a keyboard and at 360 px.

### Proposed contract

Use [API conventions](../ARCHITECTURE.md#api-conventions). Public paths are under
`/public/tenants/{slug}/editions/{editionSlug}`. Other paths require a session,
`X-Tenant-Slug` and `/editions/{editionId}`. Use strict request and response schemas.
In the table, `{id}` is the application UUID. Authorise each command independently.

| Operation                                                                   | Access                                                     | Outcome                                                                                                                                                                                          |
| --------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/program-calls` and `/program-calls/{callId}` under the public edition | Public, published edition and call within the active pilot | Call summary or published form, accepted formats, offered topics and roles, approved slot information, documents and intake state. No working occurrence, applicant or private address.          |
| GET `/program-calls` and `/program-calls/{callId}`                          | Programme read                                             | Edition call list or configuration preview. No applicant data.                                                                                                                                   |
| POST `/program-calls` and PATCH `/program-calls/{callId}`                   | R1 configuration                                           | Create or revise the working call. Preserve the published revision.                                                                                                                              |
| POST `/program-calls/{callId}/publish` or `/close` on that call             | R1 configuration                                           | Check expected revision and opening conditions on publication. Return the effective version and intake state.                                                                                    |
| POST `/program-calls/{callId}/applications`                                 | Signed-in applicant                                        | Validate R1–R4, save the submission, contact and receipt together and return the application ID, state and receipt.                                                                              |
| GET `/my-program-applications` and `/my-program-applications/{id}`          | Session owner                                              | Paged own list or detail with submitted revisions, own receipts, requests and permitted actions. No account selector.                                                                            |
| POST `/my-program-applications/{id}/requests`                               | Session owner under R5                                     | Request correction or withdrawal. Return the new state.                                                                                                                                          |
| POST `/my-program-applications/{id}/revisions`                              | Session owner with an open revision request within R5a     | Recheck the deadline, request ID, changes, reviewed documents and current state. Return a new receipt.                                                                                           |
| GET `/program-applications` and `/program-applications/{id}`                | Authorised team within R6                                  | Paged queue or application and outstanding work within scope. Exclude contact values and private assessment notes.                                                                               |
| POST `/program-applications/{id}/actions`                                   | R5 and R6 for this action                                  | Request revision, keep original, apply or close a returned correction, or confirm withdrawal. Require coordinator authority for invitation handling. No application decision through this route. |
| PUT `/program-revision-period`                                              | R1 configuration                                           | Set the positive default duration for future revision requests in the edition. Return the new setting and revision.                                                                              |
| PUT `/program-applications/{id}/requests/{requestId}/deadline`              | Assigned coordinator under R5a and R6                      | Set a future instant on this unresolved request, checking its current revision. Return the new deadline and state.                                                                               |

Bind every write to its parent, actor, action and expected revisions. Use an operation
key for submissions and commands. An identical retry after a lost response returns
the same result subject to current access and retention. Refuse changed input with a
reused key. Serialise competing actions, recheck state under the tenant lock and commit
the version, receipt and request transition together. Never trust a client-supplied
role, account, clock, eligibility flag or decision.

Use 400 for malformed input, 401 without a required session, 403 for denied actions,
404 for an unknown or out-of-scope record and 409 for conflicting revisions, closed
intake or incompatible workflow state. Distinguish the remedies. Keep private responses
non-cacheable. Return no protected fields in errors, conflict comparisons or totals.

Compute the initial seven days as 168 elapsed hours. Check the deadline under the
lock even if the overdue queue has not refreshed. Derive overdue work from current
unresolved requests. A stale timer or retry cannot undo an extension or create
another task. Return a distinct 409 for an elapsed deadline and preserve unsent input
for review in the same authorised session.

### Persistence

| Edition-scoped data            | Boundary                                                                                                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Call and published revisions   | Stable ID, edition, revision, window, receiving team and lifecycle. Bind formats, questions, terms, platform notice references and offered occurrence roles to each published revision.               |
| Application                    | Stable ID, call, applicant, kind, current revision and workflow state. An own proposal has no required occurrence. A team application references the exact offered role and occurrence.               |
| Submitted revision and receipt | Append submitted content, answers, availability and the R2 evidence atomically. Keep a proposed post-acceptance change separate from the effective version.                                           |
| Submission contact             | One private record bound to the exact application. Integrate with the S1 disclosure path without copying values to receipts, queues, audit events or public projections.                              |
| Request and action             | Bind actor, time, type, status, expected version, applicant-facing instructions and resulting revision. Prevent two effective resolutions of one request. Preserve S3 decision references separately. |
| Revision timing                | Edition default and revision. Store request issue time, effective deadline, revision and any override with actor, time and prior value. Index unresolved deadlines by tenant and edition.             |
| Operation record               | Scope retries to tenant, edition, account, action and key. Reference the outcome without duplicating personal data. Apply the approved retention policy.                                              |

Use tenant-first indexes, named constraints and composite parent keys. Enforce
unique revision numbers within each parent, one receipt per submitted version and
consistent application kind and target. Keep document revisions immutable for the
life of their receipts. Never deduplicate proposals by title, public name or contact.

### Migration, opening and rollback

1. Inventory P1 occurrences, existing speaker associations, manual credits, edition
   permissions and external intake channels. Align speaker identity and handoff with
   programme, profile and tickets owners. Preserve all existing IDs, releases and
   grants. No inferred application, account, agreement, contact or invitation.
2. Add the relations with intake closed. Verify the migration on empty and populated
   editions and repeat the reconciliation. External proposals remain with their
   source. Do not convert an imported schedule into accepted applications.
3. Extend the [seed](../../packages/db/src/seed.ts) for A/E1, A/E2 and B/E3 with
   independent call revisions, an own talk, a team role, a returned workshop and a
   reviewer who also applies. Run twice. Verify stable counts and no mail or grants
   outside the fixtures.
4. Follow [controlled rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout).
   Verify the approved opening conditions, permissions and recovery before enabling
   the pilot. Until S1 and S3 are ready keep disclosure and decision actions closed.
5. On rollback stop new intake and commands, drain pending writes, preserve committed
   receipts and outstanding requests under R8 and keep the last safe programme
   available. Reconcile requests and receipts by ID before resuming. Never resubmit,
   publish a draft or restore deleted contacts during recovery.

## Tenant isolation and permissions

Apply [tenant isolation](../ARCHITECTURE.md#tenant-isolation),
[permissions](../ARCHITECTURE.md#permissions) and invariants 3, 4 and 8. Force RLS
and `tenant_isolation` on new tenant relations. Use `TenantContextService.tx()`,
the tenant write lock, explicit column grants and
[database verification](../../packages/db/src/verify.ts). No new cross-tenant read.
Keep private data out of global schedules, admin access and browser database roles.

Check the pilot, tenant suspension and edition eligibility on every route.
Require a published edition for public access and intake. Check membership and
expiry for team operations.
Bind personal reads and writes to the authenticated owner without requiring org
membership. Apply assignment, assessment authority and recusal before filtering,
counting and paging. The head's permission bypass cannot override self-recusal,
retention or tenant isolation. The admin role alone confers no application access.
Separate configuration, assessment, coordination, contact disclosure and history.
A caller can hold several roles. Evaluate self-interest by account across all of them.

## Tests

### Playwright acceptance

Use [UC-06 and UC-15](../../e2e/programme/participation.ts) on all seven conventions
in guided and full mode on desktop and a touch phone. The prototype exercises a panel
role and a workshop revision. Its later decision and ticket steps belong to other
specs. It cannot prove database isolation, receipt durability or server deadlines.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(06|15) '
~~~

Write product cases first in `e2e/specs/programme-applications.spec.ts` with the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas).
Use independent sessions, a controlled clock, English and Polish, desktop and
`@mobile`. Check outcomes from both sides after reload. Use scoped fixtures for S1,
S3 and S4 inputs until those workflows are available, then repeat against them.

| Case  | Actors and source                  | Observable result                                                                                                                                                                                            |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S2-01 | TP-09, TP-01 · UC-06               | Leave intake off. Compare manual entry, an external form and an imported item. No OPOS application or receipt exists. A private call preview stays private.                                                  |
| S2-02 | TP-08, TP-09, TP-15 · UC-06        | Deny configuration to a reader. Refuse missing approvals or retention settings. Publish a question per format and a window. Verify the public form before programme publication.                             |
| S2-03 | TP-01, TP-07 · UC-06               | Open a call as a visitor. Sign in and return to it. Try before opening, at opening, just before closing and at closing with a stale form. Check the displayed zone and recovery.                             |
| S2-04 | TP-07, TP-09 · UC-06               | Submit an own talk. Check the language, proposed cast, availability, equipment and public name or Anon. No draft occurrence, appearance or speaker rights until the S3 handoff.                              |
| S2-05 | TP-07, TP-09 · UC-06, QA-07        | Apply separately as Q&A host on W-17. Verify motivation, edition, contact, recipient and known slot. Repeat without a slot. With S1, the W-17 assignment cannot reveal the talk's contact.                   |
| S2-06 | TP-07 · UC-06                      | Try a blank title, role, description, language and required answer, invalid time and fractional or zero duration. Fix each field without losing valid input. No partial submission.                          |
| S2-07 | TP-07, TP-09 · UC-06               | Submit RPG counts of zero, fractional and reversed counts, then equal positive bounds. Check experience and content warnings. Switch to a workshop and verify no RPG answers leak.                           |
| S2-08 | TP-07, TP-09 · UC-15               | Supply workshop materials and setup. Refuse negative or fractional setup. Show separate setup and programme time. No contribution or ticket effect.                                                          |
| S2-09 | TP-07, TP-09 · UC-06               | Try without agreement and without explicit sharing. Complete both and inspect the receipt against both documents. Change edition text under v1. The next receipt references a different text.                |
| S2-10 | TP-07, TP-09 · UC-06               | Change a question, document, role, slot or receiving team in another session. Refuse the stale form. Review current information and retry. The earlier receipt stays unchanged.                              |
| S2-11 | TP-07, TP-09 · UC-15               | Request a correction. Refuse a direct overwrite. Return for revision and resubmit. Verify the new description, one application, earlier receipt and next action for both roles.                              |
| S2-12 | TP-07, TP-09 · UC-15, R5a          | Request a revision before closing and again in a separate run after closing. Check seven days from issue and the local deadline. Resubmit only that application after closing. Refuse a new submission.      |
| S2-13 | TP-07, TP-09 · UC-06               | With an open offer request a correction. Block acceptance. Keep the valid invitation in one run and request a revision in another. An obsolete offer cannot be accepted.                                     |
| S2-14 | TP-07, TP-09 · UC-15               | After acceptance, return corrected text. Apply or close it in separate runs. Preserve the role, slot reply and public version for a description-only correction.                                             |
| S2-15 | TP-07, TP-09 · UC-15               | Request withdrawal after submission, during revision and while invited. Confirm as reviewer. Remove pending actions and active contact access. Deny a late reply or revision. Compare a declined invitation. |
| S2-16 | TP-09, TP-15 · UC-15               | Apply as the reviewer, then as the head. Refuse own team actions by direct link. Refer to another authorised person. Repeat after voluntary recusal and without a replacement.                               |
| S2-17 | TP-07, TP-05, TP-09 · UC-06, QA-21 | With S3 private notes present, check applicant, fellow speaker and public views including network responses. Only applicant-facing instructions reach the applicant.                                         |
| S2-18 | TP-08, TP-12, TP-16, TP-20 · UC-06 | Try unrelated accounts, A/E2, B/E3, a revoked assignment and admin access alone. Reject copied receipts, actions and foreign role IDs. Check counts as well as rows.                                         |
| S2-19 | TP-07, TP-09 · UC-15               | Lose a response and retry submission and revision. Verify one result each. Race withdrawal against invitation acceptance. Only a valid transition from the current revision commits.                         |
| S2-20 | TP-07, TP-09 · UC-06, UC-15        | Navigate by keyboard at 360 px, change language, correct an error and reopen a receipt. Verify focus, notifications and status. Switch accounts and check private form data is gone.                         |
| S2-21 | TP-07, TP-15 · UC-15, UC-19        | Check withdrawal, separate expiry, a hold and account deletion. Deny stale access, preserve an accepted item for review and verify no contact reconstruction.                                                |
| S2-22 | TP-07, TP-09 · UC-06, QA-33        | Submit at the programme limit. With S3, block creation of another item at acceptance and a role offer at the cast limit. Keep the application available to the team.                                         |
| S2-23 | TP-07, TP-09, TP-15 · UC-15        | Change the edition default. Check existing deadlines stay fixed. Shorten one request and extend another. Verify both views after reload. Deny an unrelated coordinator and self-extension.                   |
| S2-24 | TP-07, TP-09 · UC-15               | Try immediately before, at and after expiry. Verify one overdue request, no automatic rejection and no lost role. Extend it, retry with the current revision and check the queue clears once.                |
| S2-25 | TP-07, TP-09 · UC-15               | Race a deadline change with resubmission and withdrawal. Reject stale actions, preserve the committed receipt and keep resolved requests closed.                                                             |

### Unit and integration acceptance

| Area                    | Evidence required                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Form and window         | Table-test each format, required questions, availability, time zone transitions, exact intake and R5a cutoffs, daylight saving changes, concurrent overrides, delayed expiry handling, changed documents and repeated labels. Compare stored texts and receipts across revisions.                                                     |
| Workflow                | Exercise each R5 transition from valid and invalid states. Include self-recusal, expired invitations, wrong request IDs, late replies and two concurrent resolutions. Test that a failed receipt write rolls back the entire submission.                                                                                              |
| API                     | Extend [programme tests](../../apps/api/test/program.test.ts), [route needs](../../apps/api/test/route-needs.ts), [public reads](../../apps/api/test/public.test.ts) and [write races](../../apps/api/test/write-races.ts). Cover session changes, suspension, forged fields, stale writes and retry keys across tenants.             |
| Persistence             | Extend [RLS](../../packages/db/test/rls.test.ts), [invariants](../../packages/db/test/invariants.test.ts), [verification](../../packages/db/test/verify.test.ts) and [account deletion](../../apps/api/test/account-deletion.test.ts). Check parent references, grants, expiry, holds, repeat migration, rollback and seed stability. |
| Privacy and integration | Inspect logs, errors, caches, page heads and downloads. Verify one S1 event per successful organiser reveal and no reveal before S1. Test the latest revision at S3 handoff and passing availability to S4. No automatic ticket operation.                                                                                            |
| UI                      | Check server head parity, accessible labels, translated outcomes, validation focus, review of changed text, sign-in return, protected navigation and recovery from stale forms.                                                                                                                                                       |

Keep API and full-stack E2E separate. Apply the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
and [C06 checks](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
to MVP 2 and the preceding stage. Rehearse both intake paths, correction and withdrawal
with organisers using the Dni Fantastyki and Pyrkon profiles. Confirm all four A03
reference cases and include a regular screen reader user. Keep observed results
separate from automated evidence. S2 alone cannot open MVP 2.

## Out of scope

S1 owns cast entries and organiser contact disclosures. S3 owns assessments, private
notes, decisions, invitations, readiness and referral for manual ticket decisions.
S4 owns scheduling. F1 adds narrower permissions and F5 links manual appearances.
External batch intake, contact export, mediated messaging, a speaker directory,
automatic discounts and changes to orders are outside S2.
