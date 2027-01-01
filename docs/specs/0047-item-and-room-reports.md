# Item and room reports

- Status: Draft
- Domain owner: programme domain owner with the edition reporting team
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#413-organisational-problems), [MVP 2, S6](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2)
- Depends on: [S4](0045-programme-rooms-and-scheduling.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md), [0095](../adr/0095-count-a-rate-limit-against-what-a-request-proves.md), [0223](../adr/0223-separate-report-handling-from-sender-contact-access.md), [0224](../adr/0224-retain-organisational-report-data-by-purpose.md)

## Goal

Anyone can report an organisational problem about a published occurrence or
room. The designated team receives enough context to investigate. A sender
can request a reply without signing in.

## Business rules

**R1.** The edition selects its channel. Keep the P4 contact path available for a
contact-only edition. Enabling the form requires a designated receiving team.
An unpublished configuration cannot expose an inbox. Respect the channel after
a cancellation, interruption, closing the rating window or disabling reviews.

**R2.** Start anonymous, even for a signed-in visitor. Require a category and offer
optional text. Cover timetable, location, cancellation, accessibility, equipment,
signage, capacity, bookings, infrastructure and other problems. Explain that
free text may identify the sender. Direct urgent danger to emergency services
or convention safety staff. Keep content abuse and speaker feedback separate.

**R3.** Attach only the selected public context. For an item include edition, occurrence,
time, room and block. For a room include the selected building, floor and room.
Show the actual context before sending. A move since preview requires review
of changed details. Preserve a cancelled item's original reference.

**R4.** Anonymous mode stores no account, name, address or private booking reference.
A sender can opt into a reply by email. Validate it without losing their text.
Switching back to anonymous removes it from the request. No contact means no
follow-up. Do not infer identity or history from the session or a matching email.

**R5.** Confirm each committed report once. In MVP 2 each distinct submission starts
a new case. Distinguish a network retry from a deliberate second report.
Apply proportionate abuse checks that allow unrelated senders on shared Wi-Fi.
The rehearsal threshold of 30 is not a production rate limit.

**R6.** The assigned team takes a new case into progress, resolves it or rejects an
unconfirmed report. Closing notes are optional and internal. Show actor and
status changes to authorised staff. Only an independently authorised action
can change the timetable, room status or reviews. A report grants no such right.

### Sender contact access

**R7.** Only the designated team for the case may handle it. Showing the
optional reply email requires both current case access and a separate
report contact permission for the same edition. Check both on each reveal.
Neither permission grants the other. A handler can work on the case without
seeing the address. Reassignment or loss of either right ends reveal access.

**R8.** In MVP 2 and MVP 3 an authorised handler can explicitly reveal the
address supplied for this report for direct follow-up. Never look up an
address from an account, order or booking. On the full platform [F10](0070-cross-module-report-handling.md)
relays replies per report without revealing the address or requiring contact
access. Anonymous reports offer neither action. Follow [0223](../adr/0223-separate-report-handling-from-sender-contact-access.md).

### Report retention

**R9.** Apply [0224](../adr/0224-retain-organisational-report-data-by-purpose.md)
as each category becomes available. Closing a case means resolving or rejecting
it. Ending an edition, cancelling an occurrence or closing ratings starts no
report deadline. Use the following convention-approved defaults in MVP 2–4.

| Category                                     | Starting event         | Default period | Effect at expiry                                                                                                            |
| -------------------------------------------- | ---------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Optional reply email                         | Case closure           | 30 days        | Erase the address and disable email follow-up, including queued retries.                                                    |
| Account link (F10)                           | Case closure           | 90 days        | Unlink the report and remove it from personal history.                                                                      |
| Ticket or booking reference (B8)             | Case closure           | 90 days        | Remove the reference and its attachment. Leave the source record under its own policy.                                      |
| Correspondence                               | Case closure           | 90 days        | Erase message content and delivery copies.                                                                                  |
| Report content and internal notes            | Case closure           | 12 months      | Erase the description, submitted context and notes.                                                                         |
| Case status history                          | Case closure           | 12 months      | Remove the case history and its identifying links.                                                                          |
| Contact access record                        | Each successful reveal | 12 months      | Expire each audit entry on its own deadline. Never retain the address in the entry.                                         |
| Irreversibly anonymised aggregate statistics | Anonymisation          | Indefinite     | Keep only aggregates that cannot identify a sender. Exclude text, correspondence, identifiers and identifying combinations. |

**R10.** Keep unresolved cases active. Flag them for review after 90 days
without case activity. Review alone never closes a case. During a dispute,
temporarily suspend expiry only for the affected data. Record the reason,
responsible owner and next review date. Recheck due categories when the hold
ends. A hold grants no read access. Reopening never restores erased data.

**R11.** Apply earlier source deletion and revocation immediately. Never
extend a ticket or booking lifetime to satisfy a report deadline. Erasing
the reply address preserves the remaining case and independently permitted
channels. Never reconstruct it from correspondence, logs or source data.
On the full platform apply [F11 category controls](0071-archive-and-retention-controls.md#business-rules)
to changes by authorised organisers. Require justification for extensions
and review exceptions. Keep approved defaults until a change takes effect.

## Shape

### Screens and handoff

Start from P4 detail or an S4 room page. Show the selected context, category,
contact choice and free-text warning together. On success show an accessible
receipt and a fresh-report action. Clear the message, context-specific private
input and contact on a change of identity. An invalid email keeps the remaining
fields and focuses the error. A retry preserves the submission key.

In the panel use an edition case table with linked rows and a case page. Show
category, target, time and state before opening the case. On the case page
show whether a reply was requested. Show a separate reveal action only when
authorised and a contact remains. Clear a revealed address on navigation,
session change or loss of access. Keep it out of case notes and history.
Use the existing API mail boundary for OPOS delivery. Provide Lingui
messages, Polish translations, visible keyboard focus and a generic unlisted
portal head for the form. Keep contacts out of receipts, URLs and logs.

Show the assigned team which unresolved cases need review. Show the affected
categories, owner and review date for a dispute hold. Remove expired contact
actions even when the case remains visible. Explain the applicable retention
periods to the sender before submission.

### Data and contract

Keep edition channel settings and team assignment separate from reports,
case status history and optional private contact. Bind a report to the edition
and one public parent with a snapshot of the submitted context. Validate
the target against the published revision. Store no author key for anonymous
submissions. Keep the contact independently erasable. Expire it by category
under the approved owner, deadline and hold. An abuse counter cannot become
a sender directory. Default the contact permission to off. Record each reveal
with actor, report, edition and time, excluding the address. Apply the access
record retention policy independently.

Record closure and last case activity separately. Track policy version,
deadline and any hold per category. Before expiry recheck current case state,
deadline, approved scope and holds in the same tenant transaction. Process
due categories idempotently, including derived copies. Keep only the minimal
execution result. A failed retry cannot restore a contact or erase a different
category. Apply these rules in MVP 2 before F11 configuration is available.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                                         | Authority                                                       | Result                                                                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| POST `/public/tenants/{slug}/editions/{editionSlug}/reports`      | Anyone with an enabled channel                                  | Validate public context and category, commit report and case atomically and return an opaque receipt. No lookup privilege.            |
| PUT `/report-channel`                                             | Edition configuration                                           | Validate receiving team, channel and expected version. Preserve existing cases.                                                       |
| GET `/program-cases` and `/{caseId}` below it                     | Current assigned team                                           | Page only its cases. Return no reply address in lists or details.                                                                     |
| POST `/program-cases/{caseId}/reports/{reportId}/contact-reveals` | Current assigned handler with edition report contact permission | Check current scope and available contact. Record the reveal and return only this report’s reply address in a non-cacheable response. |
| POST `/program-cases/{caseId}/status`                             | Assigned handler                                                | Check case revision and transition. Record closing note when supplied. Return the new status.                                         |
| POST `/program-cases/{caseId}/reviews`                            | Assigned handler                                                | Record the inactivity review against the current case revision. Keep unresolved work active.                                          |
| PUT `/program-cases/{caseId}/holds/{category}`                    | Authorised category owner                                       | Apply, review or release a scoped dispute hold. Require a reason, owner and review date for an active hold. Return no contact.        |

### Migration and rollback

Grant no contact access from existing roles, assignments or speaker contact
permissions. On rollback disable the reveal operation without copying addresses
into case data. Preserve existing public contacts and leave built-in intake off until routing,
mail, team access and retention are approved. Seed an anonymous room case and an
item case requesting a reply in separate editions. Roll back to the configured
contact after draining in-flight submissions. Keep committed cases and prevent
duplicate deliveries when reopening.
For existing reports reconcile closure and access timestamps before expiry.
Flag missing evidence for review. Keep expiry and holds in effect on rollback.

## Tenant isolation and permissions

A public request resolves one published edition with the existing public tenant
resolver. Reject private parent IDs and foreign targets. Recheck team membership
on every open and write. Neither a programme grant, head status nor admin role
alone opens a case. Restrict the address to the dedicated reveal operation.
Check the report belongs to the selected case, edition and tenant. Exclude
the address from lists, ordinary detail responses, exports and notifications.
Prevent caching of reveal responses. A receipt cannot act as case authority.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [publication.ts](../../e2e/programme/publication.ts), [outcomes.spec.ts](../../e2e/programme/outcomes.spec.ts), [roles.spec.ts](../../e2e/programme/roles.spec.ts) for
UC-18, U-01, U-04, TP-12a. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/item-and-room-reports.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-18 |U-01 |U-04 |TP-12 a user from another edition '
~~~

| Case  | Actors and source             | Observable result                                                                                                                                                                                     |
| ----- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S6-01 | TP-01, TP-09 · UC-18          | Disable reviews and cancel W-17. Use the contact-only route, then enable the form. Send a sign report and verify the edition team receives the cancelled item context.                                |
| S6-02 | TP-02, TP-09 · U-01           | Send anonymously while signed in. Verify the receipt once, begin another report and check no account history, contact or previous text remains.                                                       |
| S6-03 | TP-01, TP-09 · U-04           | Correct an invalid reply address without retyping the description. Retry after a lost response. Verify one case, a redacted receipt and only the permitted reply channel.                             |
| S6-04 | TP-01, TP-09 · UC-18          | Switch from email to anonymous. Send a broken lift report from the room without a description. Check no address or item is attached.                                                                  |
| S6-05 | TP-09, TP-15 · UC-18          | Take a case, resolve or reject with and without a note. Verify the public time, room status and ratings stay unchanged.                                                                               |
| S6-06 | TP-12a, TP-12b, TP-20 · UC-18 | Deny a copied case link, status change and list counts from the wrong edition, tenant and admin role. Repeat after assignment removal.                                                                |
| S6-07 | TP-01, TP-02 · U-01, U-04     | Use the keyboard on a phone, change language, submit from separate sessions on shared Wi-Fi and recover from a changed target.                                                                        |
| S6-08 | TP-01, TP-09, TP-15 · U-04    | Submit with email. The assigned handler can close a case without seeing the address. On another case grant contact access, reveal once and revoke it. Deny a repeat reveal while keeping case access. |
| S6-09 | TP-09, TP-15, TP-12a · UC-18  | Retain contact permission but reassign the case. Deny the former team a copied reveal request. Verify the new team needs its own grant and anonymous reports never offer a reveal.                    |
| S6-10 | TP-01, TP-09 · UC-18          | Resolve one case and reject another. Compare just before and at 30 days. The email and reveal action disappear. Notes and history remain. Reopen without recovering the contact.                      |
| S6-11 | TP-09, TP-15 · UC-18          | End the edition with an open case. After 90 inactive days verify a review is due and the case remains active. Compare a case with recent activity.                                                    |
| S6-12 | TP-15, TP-09 · UC-18          | Hold disputed notes with a reason, owner and review date. Verify contact expiry proceeds. Release the hold after the notes are due and confirm their removal.                                         |
| S6-13 | TP-09, TP-15 · U-04           | Reveal a contact after closure. At 12 months verify case content and status history expire before that access record. Verify its separate deadline and anonymous totals.                              |

### Unit and integration acceptance

Use a controlled server clock immediately before and at each deadline. Cover
month ends, leap years, both closure outcomes, an open case and a later reveal.
Race a hold, reopening and a queued reply with expiry. Retry interrupted work
and check that expired data cannot be recovered from caches, history, linked
records or delivery copies. Verify aggregates cannot isolate a sender.

Test the anonymous payload and stored columns with and without a session.
Exercise all four combinations of assignment and contact permission. Race
revocation and contact expiry against a reveal. Reject another report's ID
and check that the reveal history records no address. Inspect ordinary
responses, caches and exports before and after a successful reveal.
Inspect the mail test sink, logs and errors for redaction. Race duplicate
submissions, conflicting closures and loss of team membership. Simulate delivery
failure. Verify no schedule, occupancy or rating mutation. Check independent
Wi-Fi users and the configured abuse response.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

B8 adds verified personal references. F10 adds routing, grouping, in-platform
replies and personal history. S5 and F9 govern ratings and moderation.
