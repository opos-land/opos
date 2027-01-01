# Programme people and cast

- Status: Draft
- Domain owner: programme domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md), [MVP 2, S1](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2)
- Depends on: [P1, Programme occurrences and draft editing](0036-programme-occurrences-and-draft-editing.md) and [P3, Full and urgent programme releases](0038-programme-releases.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0207](../adr/0207-preserve-programme-reads-and-retire-direct-writes.md), [0208](../adr/0208-preserve-programme-visibility-without-inventing-release-history.md), [0209](../adr/0209-reopen-the-programme-through-staged-pilots.md), [0217](../adr/0217-separate-speaker-contact-history-from-contact-access.md) and [0116 on develop](../adr/0116-name-an-account-to-everyone-by-a-name-it-types.md)

## Goal

An edition editor can prepare and publish a cast even when the convention runs no
call for proposals and a speaker has no OPOS account. An assigned coordinator can
retrieve a contact for the exact appearance they handle. A visitor sees the published
credit. A speaker's access to one appearance cannot expose another person's work.

S1 starts [MVP 2](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-2).
Use the [decision guide](../briefs/0004-programme-across-convention-scales.md#decision-guide)
and [target baseline](../briefs/0004-programme-across-convention-scales/develop-status.md#december-baseline).
S1 and S2 can proceed independently. S1 owns appearance identity, cast membership,
public credits and contact protection. S2 supplies submissions. S3 supplies decisions
and invitations. The storage and operations below are proposals for team review.

## Business rules

### Identity and rights

**R1 · A06, B02, E01.** A cast entry identifies one appearance in one occurrence of
one edition. Give it a stable ID distinct from the occurrence and account IDs. Keep
the appearance, its role, the source of the credit and any private contact separate.
The same person may appear on several items. A name, contact, row position or public
code never identifies an appearance for a write.

| Origin                   | Public credit                                                            | Access                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Manual entry             | Required display name entered by the editor. Contact is optional.        | No account lookup, invitation, account association or speaker rights.                                                     |
| Accepted self-submission | The account's public name with the translated Anon fallback.             | Only the accepted occurrence belongs in the speaker's own items. Access to reviews follows S5.                            |
| Accepted co-speaker role | The accepting account's public name with the same fallback.              | A verified account accepts the specific role under S3. Other roles, runs and slot confirmations remain independent.       |
| Migrated association     | Preserve the existing account association and its permitted public name. | Preserve verified existing relations. Infer no invitation, contact disclosure, slot reply or previous review entitlement. |

**R2 · A06, E02.** An authorised edition editor may enter and correct a manual credit
without running recruitment. Require a nonblank name. Keep the entered spelling,
including repeated names. Even an exact match to a confirmed account email cannot
trigger an account search, merge entries, send mail or reveal account existence.
Saving a contact grants no right to sign in, accept a slot or read speaker-only text.
A coordinator can record a conversation without acting as the account.
Optional linking of one appearance belongs to F5.

**R3 · A06, D04–D09.** A submission remains bound to its author and edition. S2 shows
the contact, receiving organisers and known time and room before explicit sharing.
Do not reuse a contact across applications. A separate talk belongs to its own
occurrence even if its author also applies for W-17. On acceptance consume the scoped
S3 decision once. A repeated acceptance cannot create a duplicate cast entry. A
pending, declined, expired or withdrawn application alone grants no appearance rights.
Keep decision notes and technical details outside the public cast and the speaker view.

### Cast and publication

**R4 · B01, B02, B07, D08, D09, D12.** Count all cast entries against the occurrence's
limit, ten by default, regardless of origin. Count each preserved association once.
Recheck at save, offer and acceptance under the same tenant lock. A stale change
cannot replace a newer cast or take the last place twice. Keep both versions available
for authorised comparison without disclosing contacts. Surface an existing excess for
resolution without dropping speakers. A copied run can carry public labels under P1
but starts with fresh identities, no account rights, contacts, replies or readiness.

Keep each role decision, each slot reply, a coordinator's record of a telephone reply
and collective readiness separate. No team action accepts a role or confirms a slot
for a speaker. Use the intersection of supplied availability for scheduling. Surface
conflicts at reply and publication. Recheck readiness when cast membership changes.
A slot change invalidates affected slot confirmations and requires renewed coordination.
A name correction preserves confirmations. A cancelled occurrence accepts no slot reply.
S3 governs invitations and S4 governs confirmed scheduling conflicts.

**R5 · A04, B08, E01.** Save cast changes to the P1 working occurrence. Publish the
cast through the P3 full release. An urgent move carries forward the released credits
and keeps edits private. A private contact edit by itself never changes the public
programme, its version, the last published change time or delivery recipients. Saving
a cast entry never issues a ticket, discount, invitation or reminder.

Use [P4 public rendering](0039-public-programme-and-item-detail.md#reading-an-occurrence).
Return only the manual display name or current account public name. Show Anon if the
account has no public name. Omit legal names, email, profile links, photos, biographies,
account IDs and assessment notes. Apply the same rule to list, detail, search, preview,
metadata, the plan and public files. A public name withdrawal must not leave the old
account name in cached copies served by OPOS. Never infer identity from public text.

### Contacts and access history

**R6 · A07, E03, E04.** Apply the [contact rules](../briefs/0004-programme-across-convention-scales.md#410-personal-data)
to each contact independently, including contact values in edit forms. The head manages
access. For an org, check active programme access and the exact assignment or separate
edition contact grant on every retrieval. Keep the platform's head permission semantics
and record head disclosures too.

| Actor                                                      | Permitted action in MVP 2                                                                                                                       |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Visitor or unrelated account                               | Read only published credits. No private action or contact metadata.                                                                             |
| Speaker                                                    | Review their own submitted contact in the owning workflow. No cast-wide contact access.                                                         |
| Programme reader                                           | Read permitted names, roles and occurrence context. No contact through ordinary programme read.                                                 |
| Programme editor                                           | Manage manual credits. Programme write alone cannot reveal an existing contact, replace it through a hidden field or clear it by saving a name. |
| Assigned coordinator                                       | Reveal contacts only for the specific assignment, including the correct submission or appearance.                                               |
| Org with a separate edition contact grant                  | Reveal eligible contacts in that edition. This grant alone confers no cast editing or export right.                                             |
| Head                                                       | Manage assignments and grants within the tenant. A contact reveal follows the same logging and retention checks.                                |
| Ticket operator, room volunteer, partner or platform admin | The role alone gives no contact, cast management or edition-wide history access.                                                                |

An editor may supply a new optional contact with a manual entry. A save returns no
contact value. Require both cast editing and applicable contact access to change an
existing manual contact. Omission preserves it. Keep correcting a display name possible
without revealing a contact. No contact export, relay messaging or contact directory in
MVP 2. A grant to read contacts cannot bypass this limit. Do not treat P6 service
notifications as permission to use a manually entered address.

**R7 · E03.** Hide contacts initially. On each successful organiser disclosure record the
viewer, contact record ID, tenant, edition, exact assignment or submission, access basis
and server time. Do this even if two contacts have the same value or the same person
opens the record twice. For a combined view check each row and record each disclosure.
Commit the access record before returning the value. Failure to record access prevents
disclosure. A denied read produces no successful view entry. Do not store the contact
value in access history. History access never implies access to the underlying contact.

Apply [0217](../adr/0217-separate-speaker-contact-history-from-contact-access.md)
within the selected tenant and edition. Every active org can inspect their own
retained disclosures, including after losing a coordinator assignment, programme
access or a contact grant. Only the head and an active org with a separate edition
history grant can inspect other organisers' disclosures. The head manages this grant
independently. Revoking it restores the own-records limit immediately. Ending membership
ends both views. The admin role alone grants neither view. No organiser, including
the head, may alter or delete an event. Revocation never erases earlier events.

**R8 · E05–E07.** Confirm the category owner, retention deadline and exceptions before
collecting contacts or access records. Keep their policies separate. Withdrawal removes
a submission from active contact lists immediately. Expiry uses the recorded owner,
deadline and hold status. A hold does not extend ordinary viewing rights. Account
deletion ends account access and removes its links, pending deliveries and data supplied
only by that account. Preserve the occurrence for coordinator review and separately
governed manual entries. Do not reconstruct a contact from an order, public profile,
prior release or another edition.

### Worked example

In [UC-05](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-05--enter-a-speaker-without-an-account),
TP-09 coordinates W-17 in A/E1. Add two manual entries named Atlas, one with no contact
and the other with an address matching an existing account. Save both. TP-08 sees two
distinct rows and no address. TP-09 reveals the second contact and the history records
that exact entry. TP-15 grants TP-08 contact access and later revokes it. A fresh
request with the old link is denied. A visitor sees both names only after publication.

In [UC-06](../briefs/0004-programme-across-convention-scales/use-cases.md#uc-06--apply-and-confirm-independently),
TP-07 supplies a contact for SUB-01 and applies separately for a role in W-17. The W-17
assignment cannot expose the SUB-01 contact. Only the accepted role gives rights to
that appearance. A move requires fresh slot replies while an edited credit leaves
the replies in place.

## Shape

### Panel and portal

Use the P1 edition programme pages and the occurrence's own form for its cast. Present
the edition's programme people as a table of appearances, with the occurrence, public
credit, role and state. Use keyboard-reachable row links to the item's page and separate
controls for authorised actions. Distinguish repeated display names by occurrence and
entry context. No contact text in the table payload, search index or page metadata.

Add or edit a manual credit in the working item. Keep unsaved input local to that
editor, tenant and edition through in-session navigation and language changes. Never
restore private fields into another account. Hide a revealed value on leaving the
authorised context. Clear protected state on revocation, sign-out or account change.
A name-only save must not resend a previously revealed address. Explain when a changed
revision needs review. Show the outcome of every write and confirm irreversible loss.

Offer a reveal action with a scoped contact reference only for eligible rows. Check
the current grant even if returning to an open
form. Show only the authorised record, with a way to hide it. Provide a separate
history table reachable from the edition even without current programme access.
Default to the viewer's own disclosures. Offer the whole edition only to R7 readers
with that scope. Show who viewed which record, when and under which authority.
Omit contact values and reveal controls. The head manages assignments, contact
access and history access independently of the programme level.

In the signed-in speaker view show only the account's own authorised occurrences.
Distinguish role, current proposed slot, individual reply and cast readiness. Reuse
the P4 public occurrence link only for released content. Keep the private route behind
the session and register an unlisted generic head in the portal's server routes.
Use shared UI, page titles, English Lingui messages and the Polish catalogue. Keep
controls, refusal messages, keyboard focus and status announcements usable at 360 px.

### Proposed contract

Use the [API conventions](../ARCHITECTURE.md#api-conventions), `X-Tenant-Slug` and
the edition path `/editions/{editionId}`. Use strict inputs and separate response
schemas for public credits, working cast, contact disclosures and history. Treat
`{itemId}` as the P1 UUID. Reuse the P1 working revision for cast changes.

| Operation                                                           | Access                                       | Result                                                                                                                                                                      |
| ------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/program-people`                                               | Programme read                               | Paged appearance summaries for this edition. Filter by occurrence or block within the current scope.                                                                        |
| GET `/program-item-drafts/{itemId}/cast`                            | Programme read                               | Saved cast, role state, revision and available actions. No contact value or private assessment.                                                                             |
| POST `/program-item-drafts/{itemId}/cast`                           | Programme write                              | Add one manual entry, check the source, revision and limit, and return its ID and updated revision. Accept no caller-supplied account association.                          |
| PATCH or DELETE `/program-item-drafts/{itemId}/cast/{appearanceId}` | Programme write, plus R6 for contact changes | Correct or remove that manual appearance in the draft. Preserve unrelated contacts, associations and the public release. Apply retention to any detached private data.      |
| POST `/program-contacts/{contactId}/reveal`                         | R6 for this exact record                     | Recheck active status and assignment, write the R7 event and return the contact privately. No automatic prefetch or background retry.                                       |
| GET `/program-contact-history`                                      | Active membership under R7                   | Default to the session actor. Require the head or the edition history grant for edition scope. Apply scope before filters, counts and pagination. Return no contact values. |
| PUT `/program-contact-history-access/{membershipId}`                | Head of the current tenant                   | Set or revoke only the edition history grant for an active membership against the expected revision.                                                                        |
| PUT `/program-contact-access/{membershipId}`                        | Head of the current tenant                   | Set or revoke the edition contact grant against the expected revision. Preserve unrelated permissions.                                                                      |
| PUT `/program-coordinators/{assignmentId}`                          | Head of the current tenant                   | Set or revoke the responsible coordinator for a defined occurrence or submission. Reject a foreign parent or inactive member.                                               |
| GET `/my-program-appearances`                                       | Authenticated account in this tenant         | Return the session's own appearances in this edition. No account selector, team membership requirement or other person's submission.                                        |

Keep S2 submission and S3 acceptance behind their own contracts. Validate the decision's
tenant, edition, target occurrence, role, account and revision in the server transaction.
Manual entry operations cannot set an acceptance state. A pending correction pauses
acceptance under S3. Publishing uses P3. Keep P1's legacy speaker replacement by email
retired.

Return 400 for malformed fields, 401 without a session and 403 for insufficient
authority. Return 404 for a foreign or unknown child under an authorised parent. Use
distinct 409 outcomes for stale revisions, a cancelled run, a source restriction or
a full cast. Never echo a hidden value in validation, error details or a conflict diff.
Use a private, non-cacheable response for contact reads and history.

### Persistence

| Edition-scoped data              | Boundary                                                                                                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cast appearance                  | Stable ID, tenant, edition, P1 occurrence, origin, role and revision. Keep the manual credit separate from an optional verified account association or accepted source reference. |
| Contact                          | Private value and its exact manual appearance or submission, with its own retention category. Keep away from P1 baselines, P3 public snapshots, search, logs and public exports.  |
| Responsibility and contact grant | Active assignment to a specific record or a separate edition grant for an existing membership. An assignment never propagates by equal name, account or email.                    |
| History grant                    | Separate revisioned permission for an active membership and edition. Never infer it from assignment, programme or contact rights.                                                 |
| Access event                     | Append one event per successful organiser disclosure. Preserve the R7 identifiers and time separately from the private value. Ordinary editing cannot alter the history.          |
| Released credit                  | Carry the appearance identity internally through P3. Serve a public projection of the permitted name. Never include a contact or editorial fields.                                |

Use tenant-first indexes, named constraints and composite parent keys. An appearance
must reference the working occurrence of the same tenant and edition, including before
first publication. Keep the current programme item and account association unique
where it already exists. Bind accepted source references idempotently. Never deduplicate
manual entries by display text or address. Keep individual responses separate from
team decisions and key slot confirmations to the reviewed slot.

### Migration, opening and rollback

1. Inventory [existing associations](../../packages/db/src/schema/program-item-speakers.ts),
   P1 text credits, drafts, public responses, P3 releases, grants and clients using the
   [legacy contract](../../packages/contract/src/program.ts). Compare by parent and ID.
   Align the transition with programme, profile and tickets owners. Keep contribution
   credit and room enforcement in their planned workflows.
2. Add the new relations and grants without exposing the feature. Preserve one stable
   appearance per existing association and preserve unlinked P1 credits without
   inferring accounts. Reuse reliable source identities only. Flag ambiguous mappings
   for review. A rerun must neither double-count a credit nor merge equal names.
3. Preserve occurrence UUIDs, links, likes, speaker relations, public eligibility,
   working differences and release history. No inferred contact, blanket grant,
   consent, invitation, confirmation or notification. A repeat migration sends no
   mail. Compare the public projection with P4 and keep legacy API compatibility
   separate from the rebuilt display.
4. Seed deterministic examples in A/E1, A/E2 and B/E3, including equal display names,
   an account without a public name, a private contact, distinct assignments and
   unlinked credits. Run the [seed](../../packages/db/src/seed.ts) twice. Keep
   destructive tests and retention clocks in isolated fixtures.
5. Apply [P1 rollout](0036-programme-occurrences-and-draft-editing.md#controlled-rollout)
   to MVP 2. A closed cast pilot cannot expose contacts through a live MVP 1 route.
   On rollback pause new writes and reveals, drain requests and retain mappings,
   private data under its retention rules, access records and released credits.
   Verify the last safe P1–P6 reads. Never revive email-based assignment or undo
   an account deletion. Reconcile revisions before resuming.

## Tenant isolation and permissions

Apply [tenant isolation](../ARCHITECTURE.md#tenant-isolation),
[permissions](../ARCHITECTURE.md#permissions) and invariants 3, 4 and 8. Force RLS
and `tenant_isolation` on all new tenant relations. Use `TenantContextService.tx()`,
the tenant write lock, composite membership and parent checks, explicit column grants
and [database verification](../../packages/db/src/verify.ts). No new cross-tenant read.
Keep contacts and access history out of the global schedule, admin and browser roles.

Use the existing edition programme guards for programme operations and an additional
record-level check for R6. Check membership, expiry, suspension, stage and scope on
every sensitive operation. Authorise R7 independently of R6. Reject an unauthorised
edition scope even on a saved link. A head bypasses permission levels within
the tenant but never the tenant, edition, disclosure log or retention boundary.
Changing a filter cannot extend access. Never expose a hidden contact through a
preview, download, background request, cache or notification. Contact access never
grants assessment, publication, ticket or export rights.

## Tests

### Playwright acceptance

[UC-05 and UC-06](../../e2e/programme/participation.ts) cover manual entry, publication
and separate speaker decisions. Use UC-13 for grant changes and UC-19 for deletion.
[UC-01 and UC-18](../../e2e/programme/publication.ts) exercise a move and delivery
through P3 and P6. Run all seven conventions in guided and full mode on desktop and a
touch phone. Keep invitation handling, room rules, reviews and later linking in their
own stages. The prototype cannot prove real account isolation or the absence of an
account lookup.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-(05|06|13|19) '
~~~

Write product cases first in `e2e/specs/programme-cast.spec.ts` with the
[fixtures](../../e2e/fixtures/index.ts), [UI helpers](../../e2e/fixtures/ui.ts) and
[personas](../briefs/0004-programme-across-convention-scales/personas.md#pilot-personas).
Use independent sessions, desktop and `@mobile` in English and Polish. Assert the visible
result, receiving role, denial and persistence after reload. Until S2–S4 are available
use scoped fixtures for their inputs, then repeat against the integrated workflows.

| Case  | Actors and source                  | Observable result                                                                                                                                                                                            |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1-01 | TP-09, TP-01 · UC-05               | With recruitment off, add a manual speaker with only a display name. Refuse blank input. Save, reload and verify that the public occurrence has not changed.                                                 |
| S1-02 | TP-09, TP-06 · UC-05               | Create two Atlas entries sharing a display name. Supply an existing account's email and repeat with an unknown address. Observe the same result, distinct IDs, no invitation and no account rights.          |
| S1-03 | TP-09, TP-16 · UC-05, QA-09        | Edit the second entry, navigate and switch language. Preserve unsaved input only for the authorised editor. Check an independent editor, then sign out.                                                      |
| S1-04 | TP-09, TP-08 · UC-05               | Save a private address. Compare reader, editor and assigned coordinator views. Check list and edit responses before reveal. Save a name alone and preserve the hidden value.                                 |
| S1-05 | TP-09, TP-15 · UC-05               | Reveal one of two equal names twice. Check two events tied to the correct ID and actor in authorised history. Hiding or filtering reveals nothing.                                                           |
| S1-06 | TP-08, TP-15 · UC-13, QA-25        | Grant edition contact access to a reader. Reveal the address, refuse editing and export, revoke access and retry an open form and direct request.                                                            |
| S1-07 | TP-09, TP-07 · UC-05, UC-06        | Coordinate W-17 only. Verify an independent SUB-01 contact stays unavailable, even with equal names. Withdraw the submission and recheck active contact access.                                              |
| S1-08 | TP-12a, TP-12b · UC-13, QA-04      | Reuse codes and copied links in A/E2 and B/E3. Deny foreign cast edits, contact reads, history and assignment changes without leaking data.                                                                  |
| S1-09 | TP-10, TP-13, TP-20 · UC-13        | Check room, ticket and platform roles independently. No contact through ordinary permissions, files, release previews or copied links.                                                                       |
| S1-10 | TP-09, TP-01 · UC-05               | Stage a cast change and publish an urgent room move. Verify previous credits, then publish the full draft. Check names in the portal and public files, including the absence of contacts.                    |
| S1-11 | TP-05, TP-01 · UC-06               | Verify public name and translated Anon fallback. Withdraw the account name and refresh. Check no profile link, legal name, biography, photo or email in the rebuilt view.                                    |
| S1-12 | TP-06, TP-05 · UC-05               | A same-name manual entry grants no My items, time reply or private review access. Preserve the existing account's independent appearance. No linking action in MVP 2.                                        |
| S1-13 | TP-07, TP-09 · UC-06, QA-07        | With S2 and S3, show the target edition, contact recipient, role and known slot. Compare pending, declined, expired and accepted decisions. Only the accepted appearance grants access.                      |
| S1-14 | TP-05, TP-07, TP-09 · UC-06        | Record a telephone reply and collective readiness. Neither accepts another person's role nor supplies their own slot reply. Keep assessment notes private.                                                   |
| S1-15 | TP-05, TP-07, TP-09 · UC-01, UC-06 | With S4, correct a display name and preserve replies. Move the slot and require fresh individual replies. Cancel and refuse further confirmation.                                                            |
| S1-16 | TP-09, TP-16 · UC-06               | Race entries at nine of ten speakers. Only one takes the last place. Keep an existing entry editable at the limit. Recheck a concurrent S3 offer and acceptance.                                             |
| S1-17 | TP-09, TP-16 · UC-05               | Save conflicting edits to the same entry. Refuse the stale write, compare permitted values and preserve other entries. Repeat after contact permission is revoked.                                           |
| S1-18 | TP-09, TP-05 · UC-19               | Compare migrated and manual entries. Delete the account. Preserve the item for review and the independent manual row. No restored contact, invitation or notification on migration retry.                    |
| S1-19 | TP-15, TP-09 · UC-13, UC-19        | Exercise contact expiry, a hold and separate access-record expiry. Verify withdrawn contact values stay unavailable and a history row contains no address.                                                   |
| S1-20 | TP-08, TP-09 · UC-05               | Use keyboard and a 360 px phone to distinguish equal names, reveal, hide and return with visible focus. Open personal history and check only the viewer's events.                                            |
| S1-21 | TP-09, TP-08, TP-15 · UC-13        | Revoke assignment, contact and programme rights after two disclosures. Each active org still sees their own rows. Deny a reveal and a forged viewer filter.                                                  |
| S1-22 | TP-15, TP-08, TP-09 · UC-13        | Compare head, history-only and contact-only access. Check edition totals, paging and direct links. Revoke history access in another session. Refresh to own scope. No values or edit actions in either view. |
| S1-23 | TP-15, TP-08, TP-20 · UC-13, UC-19 | Try A/E2, B/E3, a former member and an admin alone. Deny access to A/E1 events. The A/E1 head retains the events until their own retention deadline.                                                         |

### Unit and integration acceptance

| Area                | Evidence required                                                                                                                                                                                                                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and rights | Table-test R1–R5 across both origins, repeated runs, same names and addresses, accepted decisions, duplicate input, source changes, cancellation and corrected slots. Verify no account lookup, messaging, ticket mutation or automatic discount on manual save.                                                                                           |
| Disclosure          | Exercise every R6 and R7 combination including a writer without an assignment. Inspect response bodies, errors, caches and logs. Fail the audit insert and prove that no value reaches the client. Verify one event per disclosed contact and scope history on the server. Test revoked grants, filtered totals and refusal of event edits even by a head. |
| API                 | Extend [programme tests](../../apps/api/test/program.test.ts), [route needs](../../apps/api/test/route-needs.ts), [public reads](../../apps/api/test/public.test.ts) and [write races](../../apps/api/test/write-races.ts). Cover malformed inputs, forged origin, competing saves, acceptance, release, revocation and membership expiry.                 |
| Persistence         | Extend [RLS](../../packages/db/test/rls.test.ts), [invariants](../../packages/db/test/invariants.test.ts) and [account deletion](../../apps/api/test/account-deletion.test.ts). Check parent references, history integrity, grants, deletion, retention, repeated seed, forward migration, reconciliation and rollback.                                    |
| Integration         | Round-trip P2 public credits, P3 full and urgent projections, P4 public names and P6 notices. A manually entered address is never a reminder destination. Test S2–S5 handoffs when available.                                                                                                                                                              |
| Accessibility       | Verify page titles, portal head parity, no private metadata, accessible names for duplicate entries, notifications, refusal recovery, language changes and focus after disclosure or removal.                                                                                                                                                              |

Keep API and full-stack E2E separate. Apply the [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
and [C06 checks](../briefs/0004-programme-across-convention-scales.md#programme-accessibility)
to MVP 2 and the preceding stage. Rehearse manual entry and a separate application with
organisers using the Dni Fantastyki and Pyrkon profiles. Confirm all four reference
profiles, access denials and recovery. Include a regular screen reader user. Keep
observed results separate from automated evidence. S1 alone cannot open MVP 2.

## Out of scope

S2 owns recruitment and terms. S3 owns assessment, invitations, readiness and referral
for manual ticket decisions. S4 owns scheduling and locks. S5 owns reviews and their
visibility. F1 adds narrower permissions and F5 optional linking of an individual
appearance. Contact exports, mediated messaging, profile enrichment, cross-edition
directories and automatic speaker discounts are outside S1.
