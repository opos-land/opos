# Linking an appearance

- Status: Draft
- Domain owner: programme domain owner with the profile owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#45-programme-person), [Full platform, F5](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [S1](0042-programme-people-and-cast.md), [S3](0044-programme-decisions-and-invitations.md), [S5](0046-private-programme-ratings.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0221](../adr/0221-limit-earlier-programme-ratings-to-authorised-speakers.md)

## Goal

A manually credited speaker can link one appearance to a verified account
without merging namesakes or changing another occurrence.

## Business rules

**R1.** A06. Manual entry remains independently usable. Only the assigned coordinator
can invite a person to link an existing manual appearance. Require deliberate
issuance with the exact edition, occurrence, role and credit. Never discover
accounts by contact or infer consent from matching names.

**R2.** Only the intended recipient with a verified account may accept a current
invitation. Consume it once. Decline or expiry leaves the manual appearance,
other invitations and public credit intact. Apply S3 reply checks and the
edition invitation policy. A role invitation cannot consume a linking invitation.

**R3.** Acceptance binds the existing appearance once and unlocks that occurrence in
My items. The cast count is unchanged. Confirm the current slot separately.
Follow S1 and P3 for any public credit change. Never copy a contact into a profile.

**R4.** S5 R6b applies to earlier scores. A new link gets no earlier private text
automatically. Only the author may extend the relevant audience explicitly.
Unlinking or account deletion ends access immediately. Retain the occurrence
for review and preserve independently sourced manual data.

## Shape

### Screens and handoff

Open a manual entry on the cast page, review the target and invite. The private
portal page shows one invitation, verification, decline and acceptance. After
acceptance link to the appearance and separate time reply. Keep the private
head unlisted. Show inaccessible or used invitations without private data.

### Data and contract

Keep invitation purpose, appearance, eligible recipient proof, issue time,
deadline, state and revision. Create a fresh association identity on acceptance.
Bind rating access to the association, never the display name. Reuse S1 contact
protection and record delivery independently from acceptance.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                         | Authority                                   | Result                                                                           |
| ------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------- |
| POST `/program-appearances/{id}/link-invitations` | Assigned coordinator                        | Issue for an unlinked manual entry. Check active assignment and target revision. |
| GET `/my-appearance-links/{id}`                   | Intended recipient                          | Show just this invitation and its state.                                         |
| POST `/my-appearance-links/{id}/reply`            | Intended recipient, verified for acceptance | Decline or atomically link. Return the appearance without confirming the slot.   |

### Migration and rollback

Keep all existing manual entries unlinked. Migrate no historical consent.
On rollback close pending links and preserve accepted associations, revocations
and manual credits. Never send invitations during migration.

## Tenant isolation and permissions

Recheck recipient, invitation purpose, tenant and occurrence at reply. Protect
delivery credentials from logs and page metadata. Recheck author grants on
every feedback read. A coordinator cannot reply for the recipient.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts) for
UC-27, UC-05. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/linking-an-appearance.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-27 |UC-05 '
~~~

| Case  | Actors and source    | Observable result                                                                                                                 |
| ----- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| F5-01 | TP-27, TP-09 · UC-27 | Invite one of two appearances. Decline and check both manual credits. In a separate run accept after verification.                |
| F5-02 | TP-06 · UC-05        | Use a matching email on another entry. Verify no automatic link, extra appearance or invitation.                                  |
| F5-03 | TP-27, TP-05 · UC-27 | Open My items after acceptance and confirm time separately. Check the second run remains inaccessible.                            |
| F5-04 | TP-02, TP-27 · UC-27 | Link after feedback. Edit only stars and verify no new reader. Explicitly share the score in time and keep private text separate. |
| F5-05 | TP-09, TP-27 · UC-05 | Remove the speaker account. Deny an old link, preserve the item and inspect independent credits.                                  |

### Unit and integration acceptance

Race two replies and a concurrent manual edit. Check rejection after expiry
and after account replacement. Test deletion, stale private URLs, revocation
and audience separation for text and scores.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No profile enrichment, bulk linking or retroactive access through a contact match.
