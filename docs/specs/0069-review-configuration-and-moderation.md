# Review configuration and moderation

- Status: Draft
- Domain owner: reviews domain owner
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#attendee-reviews), [Full platform, F9](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [B9](0056-rating-eligibility.md), [F5](0065-linking-an-appearance.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0221](../adr/0221-limit-earlier-programme-ratings-to-authorised-speakers.md)

## Goal

An edition can enable optional review features while each author controls
who sees text. Moderators can investigate the exact reported version.

## Business rules

**R1.** C07–C11. Default likes and ratings on. Keep public averages, speaker-only
comments and public comments independently off. Enabling public comments
requires functioning moderation and an assigned team. Refuse an unstaffed
configuration. Switching off a feature never widens existing audiences.

**R2.** Apply edition then format then occurrence settings, most specific first.
Require B9 verification capability for stricter eligibility. Open at published
start or end. Close at edition end, 24 hours later, end of local day 3, 7,
14 or 30 afterwards or end of an inclusive custom date. Keep S5 defaults.
Recheck effective rules and server time on both submission and edit.

**R3.** Separate a score, the audience of text and author anonymity. Speakers see
permitted private feedback. Named text uses the public name. Anonymous text
hides identity from speakers, organisers and visitors. A private comment never
becomes public by configuration or by editing its stars. Require new public
text and moderation. Extending an earlier speaker audience requires the author's
separate choice. S5 score grants stay independent.

**R4.** Public text waits for approval. Each replacement begins its own moderation
cycle. Retain the exact reported version, outstanding reports and referral
while permitted. Revoking a moderator immediately closes access. Only the
authorised platform admin handling a referred case can resolve the reported
anonymous identity within that case. No general identity search.

**R5.** Pause blocks new feedback until resume and completion of the same occurrence.
Apply S5 outcomes to earlier reviews too. Keep incomplete interruptions private
with optional speaker text. Exclude them and cancellations from public statistics.
After the rating deadline keep reporting and moderation available.

## Shape

### Screens and handoff

Show inheritance, audience, anonymity and readers before saving. Keep speaker
and public text controls distinct. Disabled fields must not overwrite hidden
content. Show pending text to its author. Provide a report action on public text
and a private moderation queue with version comparison and restricted referral.

### Data and contract

Keep effective policy revisions, separate comment versions, reader grants,
moderation states, reports and referrals under the review's occurrence. Keep
author links outside public projections. Derive averages from eligible completed
items only. Apply category retention to evidence without restoring deleted content.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                                                            | Authority                           | Result                                                                          |
| -------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------- |
| PUT `/review-settings/{scopeId}`                                     | Authorised edition or scoped editor | Validate precedence, admission coverage, dates and staffed moderation.          |
| POST `/my-reviews/{id}/comments`                                     | Eligible author                     | Save one audience-specific version. Preserve hidden text on a rating-only edit. |
| POST `/public/tenants/{slug}/editions/{editionSlug}/comment-reports` | Visitor                             | Report a visible version without revealing the author.                          |
| POST `/review-reports/{id}/actions`                                  | Assigned moderator                  | Decide, remove or refer the reviewed version. Keep another version independent. |
| GET `/review-referrals/{id}`                                         | Assigned platform reviewer          | Restrict evidence to the active referred case and audit access.                 |

### Migration and rollback

Preserve S5 scores and grants. Enable no comments or average by migration.
On rollback close public projections and retain private evidence and authorised
handling for outstanding reports.

## Tenant isolation and permissions

Separate public, author, linked speaker, moderator and referral projections.
Check current assignment before returning text or identity. A role change,
account deletion or closed referral cannot restore hidden data through a cache.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts) for
UC-10, UC-19. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/review-configuration-and-moderation.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-10 |UC-19 '
~~~

| Case  | Actors and source           | Observable result                                                                                                                                                |
| ----- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F9-01 | TP-15, TP-02 · UC-10        | Start with all public options off. Enable each independently. Refuse public text without a team. Check format override, item override and return to inheritance. |
| F9-02 | TP-02, TP-05, TP-01 · UC-10 | Compare named and anonymous speaker-only and public text, before and after approval. Refuse converting private content by changing settings.                     |
| F9-03 | TP-01, TP-09, TP-20 · UC-19 | Report a public version. Refer it and replace the text. Inspect only the original under referral. Deny a closed referral.                                        |
| F9-04 | TP-02, TP-06 · UC-10        | Link later and edit only stars. Keep earlier private text hidden until explicit sharing. Preserve it across disabling and restoring speaker comments.            |
| F9-05 | TP-09, TP-05 · UC-19        | Pause then resume. Separately interrupt permanently or cancel late. Check public suppression, preserved pending reports and private interruption labels.         |
| F9-06 | TP-02 · UC-10               | Exercise every closing choice at both sides of the boundary. Keep reporting available after closing.                                                             |

### Unit and integration acceptance

Table-test precedence and deadlines over offset changes. Race report, replacement
and refusal. Verify no private text or identity leaks through files, totals or
cached public views. Exercise retention and deletion during a referral.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

S6 covers organisational issues. Changing comment visibility never changes booking authority.
