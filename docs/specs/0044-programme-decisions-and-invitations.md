# Programme decisions and invitations

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 2, S3](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2)
- Depends on: [S1, Programme people and cast](0042-programme-people-and-cast.md) and [S2, Programme calls and applications](0043-programme-calls-and-applications.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md), [0218](../adr/0218-give-requested-programme-revisions-an-independent-deadline.md) and [0219](../adr/0219-set-a-response-period-for-programme-role-invitations.md)

## Goal

An authorised reviewer decides on a submitted proposal. A coordinator offers a
specific team role. The invited person decides for themselves and can answer about
the time separately. The coordinator can review the whole cast before publication
and refer an accepted contribution to the tickets team for a manual decision.

S3 connects the two intake paths in [MVP 2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2).
Use the [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
and [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline).
The contracts and storage below are proposals for team review.

## Business rules

### Assessment and decision

**R1 · D04–D07.** Review the current submitted version in its edition. Show the
format answers, motivation, availability, role, proposed cast and equipment needed
for the decision. Separate the applicant-facing outcome from private assessments
and technical notes. Only assigned assessors and authorised decision makers can
read private assessments. A note is optional. Reject a blank note and preserve
the author, server time and reviewed revision. An assessment alone changes no
application state. One authorised person can decide without a committee, ranking,
score or prior note.

Apply [S2 recusal](0043-programme-calls-and-applications.md#authority-and-handoff)
by account, including the head and an org switching between panel and portal.
A candidate cannot assess or decide their own application, read colleagues' notes
on it, issue their own offer or approve their own contribution. A reviewer can
also declare a conflict. Remove the case from their active review queue and refer
it to another authorised person. If nobody qualifies, flag the unassigned case
for reassignment and leave it pending. Keep the applicant's own view available.

**R2 · A05, A06, B01, B02.** Decide on the application kind and target agreed at
submission. Recheck the version, source authority, active status, permissions,
open requests and applicable limits under the tenant lock.

| Decision                                | Result                                                                                                                                                      | What the applicant sees                                              |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Request changes                         | Use the S2 revision request and its deadline. Record no final decision.                                                                                     | Instructions, deadline and a way to return a revision.               |
| Decline application                     | Close this submission without creating an occurrence, appearance or invitation.                                                                             | Declined application, distinct from a declined role.                 |
| Accept an own item                      | Create one working occurrence under P1 and its S1 appearance for the author in the same transaction. Keep the submitted language and agreed public content. | Accepted item in My items. Show an unknown slot as unscheduled.      |
| Approve a team application for an offer | Identify the existing occurrence, topic, role and application revision for the coordinator. Keep the candidate outside the cast until acceptance.           | Awaiting invitation. A decision by the team gives no speaker rights. |

An authorised decision maker who also coordinates the occurrence can approve and
offer in one action. Record both facts. A workshop can be an independent proposal
or a role in a team workshop. Format alone never determines which path applies.
Never convert a proposed cast name into another account's acceptance. Keep the
[manual path](0042-programme-people-and-cast.md#identity-and-rights) independent.

Count a new working item once against the edition allowance, 1,000 by default.
An existing team occurrence needs no new item. Apply the cast limit, ten by
default, to all origins. At a limit refuse the affected operation without a partial
decision or lost application. Never publish from the decision screen.

### Invitation and response

**R3 · A06, D08, D09.** Only a coordinator responsible for this occurrence may
issue an invitation. Bind it to one approved application revision, candidate
account, occurrence, topic and role. Display the edition, coordinator, item, topic,
role, current slot and room if known, time zone and response deadline before the
reply. Show any availability conflict. An account with a matching email or name
cannot claim the offer. Keep the invitation in the applicant's private portal view.

| Event                    | Permitted transition and effect                                                                                                                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Issue                    | Recheck the cast limit and active application. Create one pending invitation for this target. It gives no appearance, slot reply, review access or public credit.                                                                   |
| Accept role              | Only the intended verified account can accept a current, pending invitation before its deadline. Recheck the target and capacity, consume the offer and create exactly one S1 appearance atomically. Show the separate slot action. |
| Decline role             | The invited account can decline its pending invitation. Preserve the application decision and all other roles. Show the decline to the coordinator.                                                                                 |
| Expire                   | At the deadline an unanswered invitation stops accepting replies. Surface it once to the responsible coordinator. Do not reject the proposal or grant a role.                                                                       |
| Offer again after expiry | Revalidate authority, current revision, candidate, role, occurrence, requests and capacity. Issue a new invitation with a fresh ID and deadline. The expired link stays inactive.                                                   |

Check the deadline by server time on every reply even if the expiry worker has not
run. A response at the deadline is late. Do not allocate a cast place just by
sending an invitation. If another acceptance takes the last place, refuse a later
acceptance without granting rights and show the coordinator the conflict. Distinct
runs, roles and candidates have independent outcomes. A cancellation prevents a
new offer or acceptance. A slot change requires the candidate to review current
details before replying. Never silently substitute another role or occurrence.

### Invitation deadline

**R3a · D08, D09.** Apply [0219](../adr/0219-set-a-response-period-for-programme-role-invitations.md)
to each role invitation. Use the edition's default response period, initially seven
days from issue. Changing the default affects future invitations only. The assigned
coordinator can shorten or extend the deadline for an individual invitation at issue
or while it is pending and unexpired. Require a future instant. Show the effective
date, time and convention time zone to both parties before and after a change.

An adjustment cannot restart an expired invitation, clear a pending correction,
change the S2 revision deadline or bypass a withdrawal. The coordinator can issue
a new invitation after expiry under R3. Apply the current edition default or a
fresh explicit override. Preserve the old invitation as expired.

### Interaction with application requests

**R4 · D06–D09.** Use the [S2 request states](0043-programme-calls-and-applications.md#corrections-and-withdrawal).
A pending correction pauses acceptance. The coordinator can keep a still-valid
invitation or return the submission for revision. A returned submission invalidates
the old offer. Review the new version before a fresh offer. A request to withdraw
blocks new decisions and invitation replies until resolved. Confirmation of withdrawal
closes outstanding invitations and removes active contact access.

The [revision deadline](0043-programme-calls-and-applications.md#deadline-for-a-requested-revision)
starts when the team requests changes. It never sets or extends an invitation deadline.
An overdue revision goes back to the coordinator. No automatic rejection, resumption
of an offer or loss of an accepted role follows. A post-acceptance correction uses
S2, retains the role and changes the working item only through authorised editing.

### Slot replies and readiness

**R5 · B06, B08, D09, D12.** Track the following facts separately per occurrence.
Show the team which replies are missing, current or outdated. Present the proposed
slot in convention time with its zone and distinguish it from the public schedule.

| Fact                  | Who records it                           | Scope and effect                                                                                                                                                    |
| --------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Role acceptance       | Invited verified account                 | One offered role. No answer about the time.                                                                                                                         |
| Individual slot reply | Speaker on their own accepted appearance | Confirm or report inability to attend the reviewed slot. Show a negative reply to the coordinator for follow-up. No automatic role withdrawal or item cancellation. |
| Telephone response    | Responsible coordinator                  | Record the appearance, reviewed slot, answer, recorder and time. Keep it distinguishable from the speaker's own response, even if they disagree.                    |
| Collective readiness  | Responsible coordinator                  | Review the actual cast, slot, outstanding replies and conflicts. Record readiness for this cast and slot. Leave each personal response and pending offer untouched. |

An unscheduled or cancelled occurrence accepts no time confirmation. A changed
slot invalidates affected replies and requires renewed coordination. Recheck
readiness on cast changes. Do not transfer a reply to another appearance or a
repeat. A display-name correction preserves the replies and readiness. No telephone
record or collective action links an account, accepts a role or answers on behalf
of the signed-in speaker.

**R6 · A04, B06, B08.** Provide S4 with the intersection of cast availability
and the identity of each confirmed speaker. Surface availability conflicts at
reply and publication. Apply [publication checks](../briefs/0004-programme-across-convention-scales.md#publication-checks)
to the resulting schedule. An overlap for the same confirmed speaker blocks
publication in MVP 2. A similar name alone warrants a warning. A coordinator's
readiness cannot waive a blocking error.

Expose readiness and unresolved work to the publishing editor. Publish eligible
cast changes only in a P3 full release. An urgent move carries the last published
credits and invalidates affected slot confirmations. Keep private notes, proposals,
contacts, invitations, replies, readiness and contributions out of public content.
Use the S1 credit and Anon fallback. Never publish an unanswered invitation as a
confirmed appearance.

### Contribution and tickets

**R7 · D10, D11.** Only after acceptance can an authorised programme reviewer
record the person's contribution for that appearance and refer it for manual
consideration by tickets. Keep contribution separate from stage duration, room
occupancy, setup, time confirmations, readiness, bookings and token balances.
Prevent duplicate referrals on retry. Show the programme team the referral status
and the speaker that a separate decision is required. Promise no benefit.

Pass only the edition, beneficiary reference, contribution and referral identity
needed by the authorised tickets team. Give no programme contact, assessment, cast
list or schedule privileges through the referral. Tickets handles any code,
delivery, redemption or review of a prior purchase under its own permissions.
A paid-ticket review can end without adjustment. S3 never creates or redeems a
[discount code](0008-discount-codes.md), changes an order or issues a refund.

### Worked examples

In [UC-06](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-06--apply-and-confirm-independently),
TP-07 applies to host the W-17 Q&A. TP-09 writes a private note, approves and offers
the role. TP-07 sees the role and slot, accepts and answers about the time. TP-05's
reply is unchanged. TP-09 records readiness and publishes the cast. Moving W-17
requires both speakers to answer again. Neither sees the private note.

In [UC-15](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-15--correct-an-application-and-separate-decisions),
TP-07 returns a revised workshop application. TP-09 reviews that revision and
offers the role. In one run let it expire and issue a new offer. In another accept
as TP-07. Only then can TP-09 refer the contribution to TP-13. A paid order remains
unchanged throughout the programme workflow.

## Shape

### Panel and portal

Extend the S2 application page with the reviewed version, a separate private
assessment area, recusal, decision and next action. Use the edition queue to
distinguish work awaiting a reviewer, a coordinator or the applicant. Mark expired
invitations and overdue corrections separately. Give a coordinator the exact
occurrence and role to offer, the capacity check and a preview of the applicant's
view. Show the default period in edition settings and the individual deadline in
the offer preview and pending invitation. Show the current deadline after reload.
Include no private assessment in that preview. On a stale action show what
changed and require a fresh review.

Use the S1 occurrence page for the cast, individual slot replies, phone records,
readiness and referral status. Show offers separately from accepted appearances.
Link to the current working item and the published item where available. Keep the
tickets handoff separate from programme editing. Use linked table rows for lists,
independent row controls and the entity's own page for editing.

In the portal show the decision on the S2 application and the invitation on its own
private page beneath it. Preserve the destination through sign-in and verification.
Identify expired or replaced offers explicitly. After acceptance link to the S1
appearance in My items. Show current role, proposed slot, response, conflicts and
the way back to the application. An unscheduled speaker can return later. A moved
slot has a fresh reply action. An account without permission gets no private
details or page metadata. Register generic unlisted portal server heads.

Use shared UI, page titles, Lingui and the Polish catalogue. Confirm irreversible
actions in a modal naming the application, role or referral and its consequences.
Notify every write. Preserve permitted unsent input across validation and language
changes in the same context. Clear private data on account switch or loss of access.
Support keyboard operation, visible focus, announced results and 360 px layouts.

### Proposed contract

Use [API conventions](../ARCHITECTURE.md#api-conventions), a session,
`X-Tenant-Slug` and `/editions/{editionId}`. Use strict schemas for each audience.
Here `{id}` is the application UUID and `{itemId}` is the working occurrence UUID.

| Operation                                                                 | Access                                       | Effect                                                                                                                                                |
| ------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/program-applications/{id}/assessment`                               | R1 assessor or decision maker                | Current review input, scoped notes, history and permitted actions. No contact values.                                                                 |
| POST `/program-applications/{id}/notes` or `/recusal` on that application | R1 reviewer                                  | Add a private assessment or remove the actor from handling this case. No applicant-facing text from notes.                                            |
| POST `/program-applications/{id}/decisions`                               | R2 decision maker                            | Decline, accept own item or approve a role for invitation. Check coordinator authority separately for a combined offer. Use S2 for revision requests. |
| POST `/program-applications/{id}/invitations`                             | Assigned coordinator under R3                | Issue a scoped invitation. Reference the expired predecessor on reissue. Refuse an active duplicate.                                                  |
| PUT `/program-invitation-period`                                          | Edition configuration under S2 R1            | Set a positive response period for future invitations only. Return the setting and revision.                                                          |
| PUT `/program-invitations/{invitationId}/deadline`                        | Assigned coordinator under R3a and R4        | Check the current invitation revision and expiry under the tenant lock. Set a future deadline and return the revised invitation.                      |
| GET `/my-program-invitations/{invitationId}`                              | Invited session account                      | Applicant-facing context, current state, deadline and allowed replies. No account selector.                                                           |
| POST `/my-program-invitations/{invitationId}/reply`                       | Invitee under R3–R4                          | Accept or decline the reviewed offer. Require verification for acceptance. Return the resulting state and own appearance reference on acceptance.     |
| GET `/program-item-drafts/{itemId}/participation`                         | Authorised programme team in scope           | Current cast, role and slot status, readiness and authorised actions. No private assessment or contact.                                               |
| PUT `/my-program-appearances/{appearanceId}/slot-reply`                   | Session speaker on this appearance           | Answer for the reviewed slot revision. Refuse a stale, missing or cancelled slot.                                                                     |
| POST `/program-item-drafts/{itemId}/phone-replies`                        | Responsible coordinator                      | Record a separate phone response for one appearance and slot revision.                                                                                |
| PUT `/program-item-drafts/{itemId}/readiness`                             | Responsible coordinator                      | Record the result against the current cast and slot revisions. Return outstanding responses separately.                                               |
| POST `/program-appearances/{appearanceId}/contribution-referrals`         | R7 reviewer                                  | Record the contribution and a single manual referral. No ticket mutation.                                                                             |
| GET `/program-contribution-referrals`                                     | Authorised tickets operator for this edition | Paged minimal referrals for a manual decision. Do not expose the programme queue.                                                                     |

Use the S2 owner projection for application status and the S1 appearance projection
for the speaker. Never return private notes through either. Recheck the actor,
current assignment, expected application version, invitation, slot and cast as
applicable under the tenant write lock. Use an operation key scoped to actor,
edition and command. Replay a committed outcome only for the same input and current
access. Never create a second appearance, invitation or referral on retry.

Return 400 for malformed input, 401 without a session, 403 for denied actions,
404 for an unknown or out-of-scope record and distinct 409 outcomes for a changed
version, elapsed offer, unresolved request, cancellation or exhausted allowance.
Do not disclose a protected value in an error or conflict response. Mark private
responses non-cacheable.

### Persistence

| Edition-scoped data         | Invariant                                                                                                                                                                                                                    |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assessment and recusal      | Bind reviewer, application, reviewed revision and server time. Keep private text separate from the applicant-facing decision. Retain the recusal across resubmission.                                                        |
| Decision                    | Reference the exact S2 submission and revision, decision maker, result and time. Bind an accepted own proposal to one P1 occurrence and one S1 appearance.                                                                   |
| Invitation                  | Stable ID, approved revision, candidate, occurrence, offered role, coordinator, issued and expiry instants, state, response and optional predecessor. One effective offer per application and target.                        |
| Invitation timing           | Keep the edition default separate from S2 revision settings. Record the initial expiry and adjustments with the coordinator, server time, previous and new instants and revision.                                            |
| Role acceptance             | Consume one valid invitation once and reference one S1 appearance. Never infer acceptance from a phone record, readiness or a matching name.                                                                                 |
| Slot response and readiness | Bind the source, actor and time to the reviewed slot revision. Personal and phone records use an appearance. Readiness uses the cast revision. Preserve prior responses as historical under the applicable retention policy. |
| Contribution referral       | Bind the accepted appearance, responsible reviewer, contribution and referral status. Use the referral ID for deduplication. No code, order contents or contact in the referral.                                             |

Use tenant-first indexes, named constraints and composite parent keys. Keep the
application, offer, occurrence and appearance in the same edition. Store instants
with time zone. Compute the initial seven days as 168 elapsed hours. Index outstanding
offers by tenant, edition and deadline. Check the current offer identity, revision,
state and deadline before processing expiry. An old timer cannot expire an extended
offer or its replacement. Commit a decision and its dependent writes together.

For an accepted but unscheduled item allow an explicitly unscheduled working state
with no start or end until S4 assigns a slot. Preserve P1 validation for scheduled
items. Require a valid interval before release. Never invent a placeholder time or
create a public compatibility row at acceptance.

### Migration, opening and rollback

1. Reconcile P1 occurrences, S1 appearance identities, manual credits, legacy account
   associations and current S2 versions, requests and receipts. Confirm the minimal
   handoff with the programme, profile and tickets owners. Check the existing
   [speaker associations](../../packages/db/src/schema/program-item-speakers.ts)
   and the public projection before opening.
2. Add the relations behind the pilot gate. Preserve published items, links,
   appearance rights and S2 deadlines. Leave existing pending submissions pending.
   No inferred assessments, invitations, confirmations, readiness, referrals,
   contacts or discounts. Initialise the edition invitation period independently of
   the S2 setting. Keep existing overrides on retry. Check counts and parent references.
3. Extend the [seed](../../packages/db/src/seed.ts) for A/E1, A/E2 and B/E3 with
   independent and team proposals, repeated roles, a recused reviewer, an expired
   invitation, a revised slot and a referral. Run twice. Verify no real delivery,
   code creation or order mutation. Use isolated clocks for expiry and race tests.
4. Follow [controlled rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout).
   Enable decisions only after S1 and S2 checks. Verify S4 scheduling and P3 release
   checks before the integrated MVP 2 pilot. On rollback pause new actions, drain
   writes and preserve committed decisions, acceptances, deadlines and referrals.
   Keep the last safe public release available. Reconcile elapsed deadlines and
   pending work before resuming. Never replay a delivery or reinstate deleted data.

## Tenant isolation and permissions

Apply [tenant isolation](../ARCHITECTURE.md#tenant-isolation),
[permissions](../ARCHITECTURE.md#permissions) and invariants 3, 4 and 8. Force RLS
and `tenant_isolation` on new tenant relations. Use `TenantContextService.tx()`,
the tenant write lock, explicit column grants and
[database verification](../../packages/db/src/verify.ts). No new cross-tenant read.
Process expiry within one tenant at a time. Keep private records out of public,
global schedule, admin and browser database roles.

Check pilot, tenant suspension, edition and current membership for team actions.
Apply scope, assignment, expiry and recusal before paging or counting. Programme
read or write alone grants no private assessment, invitation or contact authority.
The head's permission bypass cannot impersonate the applicant, bypass self-recusal
or substitute for the responsible coordinator. Platform admin status alone grants
no access. Check the session owner on every personal route. A speaker needs no org
membership. Keep [S1 contact access and history](0042-programme-people-and-cast.md#contacts-and-access-history)
independent from assessment, cast readiness, contribution and tickets.

Confirm category owners, retention deadlines and exceptions before collection.
Apply S1 and S2 deletion and withdrawal rules to linked records. Remove account-only
data, end access and pending actions on account deletion, keep the occurrence for
coordinator review and respect independently governed ticket records. A hold cannot
restore access. Never regenerate a removed association from a historical invitation.

## Tests

### Playwright acceptance

Use [UC-06 and UC-15](../../e2e/programme/participation.ts) as the primary journeys.
Compare manual entry in UC-05 and moves and conflicts in
[UC-01 and UC-16](../../e2e/programme/publication.ts). Run all seven conventions
in guided and full mode on desktop and a touch phone. The prototype uses accelerated
timers. It cannot prove deadline enforcement, real permissions or concurrent writes.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(01|05|06|15|16) '
~~~

Write product cases first in `e2e/specs/programme-decisions.spec.ts` with the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas).
Use independent sessions, controlled time, desktop and `@mobile` in English and Polish.
Verify the result, refusal and next action after reload on both sides. Use scoped
fixtures for S4 and tickets until the integrated workflows are available.

| Case  | Actors and source                  | Observable result                                                                                                                                                                                                          |
| ----- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S3-01 | TP-07, TP-09 · UC-06               | Accept SUB-01 without a score or committee. Check one working item and one appearance, submitted language and public name or Anon. An unscheduled item has no slot action or public entry.                                 |
| S3-02 | TP-07, TP-09 · UC-15               | Decline a workshop proposal. Check the applicant's status, no invitation, appearance, public item or contribution action. Compare declining a role.                                                                        |
| S3-03 | TP-07, TP-09, TP-05 · UC-06, QA-21 | Refuse blank notes. Save one private note and reload. Check the candidate, another speaker and their network responses before and after acceptance. No note or technical text leaks.                                       |
| S3-04 | TP-09, TP-15 · UC-15               | Apply as a reviewer and then as the head. Refuse self-assessment, decision, offer and own contribution approval. Refer to an independent reviewer. Repeat after voluntary recusal, resubmission and without a replacement. |
| S3-05 | TP-07, TP-09, TP-16 · UC-06        | Approve a role without coordinator authority. Refuse an offer by that reviewer. Have the assigned coordinator offer the exact Q&A host role. Check the combined action when one person holds both responsibilities.        |
| S3-06 | TP-07, TP-05 · UC-06, QA-07        | Check topic, role, time zone, room and deadline. Deny a copied link and acceptance before verification. Accept as the intended account. No time confirmation or rights on another run.                                     |
| S3-07 | TP-07, TP-09 · UC-06               | Decline one offer. Preserve a separate talk and a second independent invitation. Check that the declined role cannot be accepted by replaying the old page.                                                                |
| S3-08 | TP-07, TP-09 · UC-15               | Reply immediately before, at and after the deadline in separate runs. Stop the expiry worker. Late acceptance still fails. Verify one follow-up, a fresh offer and a permanently inactive predecessor.                     |
| S3-09 | TP-07, TP-09 · UC-06               | Request correction during an offer. Block acceptance. Keep the original in one run and request a revision in another. Let the original expire while paused. Never restore an expired offer.                                |
| S3-10 | TP-07, TP-09 · UC-15, QA-26        | Request changes after call closure. Test the seven-day S2 default and an override. Expiry returns work to the coordinator. Resubmit after extension and review the revised content before issuing a new invitation.        |
| S3-11 | TP-07, TP-09 · UC-15               | Request withdrawal while invited. Refuse a reply. Confirm withdrawal, remove outstanding work and active contact access. Retry from a stale page.                                                                          |
| S3-12 | TP-07, TP-09 · UC-15               | Apply or close a description correction after acceptance. Keep the accepted role, slot reply and last public release in both runs.                                                                                         |
| S3-13 | TP-09, TP-15 · UC-06, QA-33        | At the edition limit reject another independent item without losing its application. Allow an offer on an existing item with space. Refuse an offer when the cast is full.                                                 |
| S3-14 | TP-07, TP-09, TP-16 · UC-06        | Race two verified invitees for the tenth place. Check exactly one new appearance, an actionable refusal and no partial rights. Retry the winning response after a lost connection.                                         |
| S3-15 | TP-05, TP-07, TP-09 · UC-06        | Confirm the time as one speaker. Record a phone response for another and mark collective readiness. Check the second personal reply is still outstanding and no open invitation was accepted.                              |
| S3-16 | TP-05, TP-07, TP-09 · UC-01, UC-06 | Correct a name, then move W-17. Preserve replies for the name and require fresh replies and coordination after the move. Refuse an old slot reply. Leave the repeat unchanged.                                             |
| S3-17 | TP-07, TP-09 · UC-06               | Report inability to attend. Check coordinator follow-up and unchanged role. Cancel the item. Refuse further slot replies and pending role acceptance.                                                                      |
| S3-18 | TP-05, TP-09, TP-16 · UC-16        | With S4 show the availability warning at reply and release for a 15:00 slot when available from 18:00. Block overlapping confirmed assignments. Compare uncertain names and touching intervals.                            |
| S3-19 | TP-01, TP-07, TP-09 · UC-01, UC-06 | Stage an accepted credit. Publish an urgent move and then the full cast. Compare visitor, preview, export and personal views. No private notes, offers, contact, contribution or stale confirmations.                      |
| S3-20 | TP-06, TP-09 · UC-05               | Add a manual namesake with matching email. A phone record and readiness give no role, invitation, account association or My items access.                                                                                  |
| S3-21 | TP-07, TP-09, TP-13 · UC-15        | Refuse contribution assessment before acceptance. Refer once afterwards. Retry and check one minimal tickets entry. No programme roster, code, refund or order change.                                                     |
| S3-22 | TP-09, TP-13 · UC-15               | Compare manual code delivery and a paid-ticket review closed with no adjustment in the tickets workflow. Check no automatic action from a booking, slot confirmation or readiness.                                         |
| S3-23 | TP-08, TP-12, TP-15, TP-20 · UC-06 | Test a reader, revoked coordinator, A/E2, B/E3 and admin alone. Deny direct links, assessments, offers, replies and referrals. Check paged totals and hidden contact values.                                               |
| S3-24 | TP-07, TP-09 · UC-06, UC-15        | At 360 px use the keyboard to review a role, recover from a changed slot, switch language and return to the application. Check focus, notifications and cleared private input on logout.                                   |
| S3-25 | TP-07, TP-09 · UC-06, UC-19        | Delete the account with pending and accepted work in separate runs. Deny old links and clear account-only records. Preserve the occurrence for coordinator review. Check retention expiry and holds.                       |
| S3-26 | TP-07, TP-09, TP-15 · UC-06        | Check seven days from issue across a daylight saving change. Change the edition default. Verify a new offer uses it, an existing one keeps its deadline and S2 timing is unchanged.                                        |
| S3-27 | TP-07, TP-09, TP-16 · UC-15        | Shorten one invitation and extend another. Check local deadlines after reload in both views. Reject an unrelated editor, stale revision, past date and an attempt to extend an expired offer.                              |
| S3-28 | TP-07, TP-09 · UC-06, UC-15        | Race an adjustment with reply and expiry. Ignore a superseded timer. Issue a new invitation after expiry and verify the old link and pending correction cannot be bypassed.                                                |

### Unit and integration acceptance

| Area          | Evidence required                                                                                                                                                                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Decisions     | Table-test R1–R4 by actor, source, application version, request, recusal and invitation state. Check verified acceptance, wrong recipient, duplicate offers, expiry without a worker, replacement and cancellation.                                                                                                                 |
| Participation | Test separate facts under R5–R6, overlapping and touching availability, invalidation on a move, preservation on a corrected name, stale readiness, published projections and no publication of an unscheduled item.                                                                                                                 |
| Transactions  | Race acceptance against expiry, withdrawal, resubmission, cancellation, cast edits and a second invitee. Race own proposals at the item limit. Fail the appearance insert and prove rollback. Test operation key reuse and independent slot revisions.                                                                              |
| API           | Extend [programme tests](../../apps/api/test/program.test.ts), [route needs](../../apps/api/test/route-needs.ts), [public reads](../../apps/api/test/public.test.ts) and [write races](../../apps/api/test/write-races.ts). Inspect errors, logs, caches, page heads and downloads. Test suspension and membership expiry mid-flow. |
| Persistence   | Extend [RLS](../../packages/db/test/rls.test.ts), [invariants](../../packages/db/test/invariants.test.ts), [verification](../../packages/db/test/verify.test.ts) and [account deletion](../../apps/api/test/account-deletion.test.ts). Exercise foreign parents, uniqueness, migration, rollback, repeat seed, holds and deletion.  |
| Tickets       | Inspect the R7 handoff. Fail and retry it. Check a single referral and unchanged codes, orders, tickets, payments and token balances. Verify a tickets grant gives no access to assessment or contacts.                                                                                                                             |
| UI            | Check signed-in return, verification, unlisted heads, translations, keyboard operation, focus, decision feedback and recovery from stale pages.                                                                                                                                                                                     |

Keep API and full-stack E2E separate. Apply the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
and [C06 checks](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
to MVP 2 and the preceding stage. Rehearse both paths with organisers using the Dni
Fantastyki and Pyrkon profiles. Include an expired invitation, a revised slot and a
manual referral. Check all four A03 profiles and involve a regular screen reader user.
Keep observations separate from automated evidence. S3 alone cannot open MVP 2.

## Out of scope

S1 governs manual credits and contact history. S2 owns calls, application receipts
and requested revisions. S4 owns rooms, scheduling and locks. S5 owns reviews.
F1 adds narrower permissions and F5 links manual appearances. Ticket issuance,
discount administration, payment changes, automatic benefits, external messaging
and profile enrichment are outside S3.
