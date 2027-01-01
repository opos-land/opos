# Cross-module report handling

- Status: Draft
- Domain owner: edition reporting team with the responsible module owners
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#413-organisational-problems), [Full platform, F10](../briefs/0004-programme-across-convention-scales/implementation-plan.md#full-platform)
- Depends on: [B8](0055-verified-individual-reports.md), [F1](0061-scoped-programme-permissions.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0095](../adr/0095-count-a-rate-limit-against-what-a-request-proves.md), [0224](../adr/0224-retain-organisational-report-data-by-purpose.md)

## Goal

An edition can route related reports to one team, count repeated reports
and reply privately to individual senders across programme and venue contexts.

## Business rules

**R1.** Preserve S6 anonymous reporting and B8 individual verification. Show the
chosen context before submission. Explicit account linking alone adds a report
to personal history. Email-only and verified cases never join history implicitly.

**R2.** Route items to the programme or block team, rooms to the location team,
booking issues to bookings, map barriers to infrastructure, booths to the
exhibitor coordinator and edition problems to the main team. Fall back to the
designated edition team if a specific assignment is absent. Escalate with
a recorded destination and preserve prior status and correspondence.

**R3.** Group reports of the same problem in the same edition. Keep distinct reports
and their submission times. Compare open case, context, category, destination
and compatible descriptions before suggesting a group. Never merge individual
cases. Show report count and case count separately. Neither counts people.

**R4.** Relay replies through OPOS without exposing private email. An assigned
responder needs no [S6 contact permission](0047-item-and-room-reports.md#sender-contact-access)
to reply. Grouping and escalation confer no reveal rights. Require an opted-in
channel. Each sender sees only their own thread even if other reports join the
same case. Anonymous reports without a channel receive no reply. A failed
delivery can be retried without duplicating a message or reopening a case.

**R5.** Preserve S6 status and optional closing notes. A case action never updates
a route, room, booth, reservation or programme. Moderation remains separate.

## Shape

### Screens and handoff

Explain the destination and attached context on the report form. Display a
private account history only after explicit linking. In the case table show
counts and assignee. Use the case page for comparison, grouping, assignment,
escalation and per-report replies. Confirm the selected thread before sending.

### Data and contract

Keep edition routing revisions, report-to-case membership, assignment history,
per-report sender consent, messages and delivery attempts. Keep reply addresses
in the protected delivery boundary. Reference S6 or B8 origin and category
retention rules. A shared case never owns a common sender identity.
Apply [S6 retention](0047-item-and-room-reports.md#report-retention) per
report. Grouping and reassignment cannot reset a deadline. At email expiry
stop delivery and retries for that channel. Preserve an independently chosen
account channel until its link expires. Remove correspondence and account
links after 90 days from closure by default. Keep only irreversibly anonymised
aggregates indefinitely.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                              | Authority                                   | Result                                                                |
| -------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------- |
| PUT `/report-routing`                  | Edition configuration                       | Validate destination teams and mandatory fallback before saving.      |
| POST `/program-cases/{id}/assignments` | Current authorised handler                  | Assign or escalate in the same edition and record the reason.         |
| POST `/program-cases/{id}/grouping`    | Authorised team for all selected reports    | Check compatible targets and versions. Refuse individual cases.       |
| POST `/reports/{id}/replies`           | Assigned responder with an opted-in channel | Commit one private message and a delivery intent.                     |
| GET `/my-reports`                      | Signed-in sender                            | Return only explicitly linked reports and that account's own threads. |

### Migration and rollback

Preserve S6 submissions separately and B8 privacy. Infer no account links
from email. Disable new grouping and relay on rollback while preserving
case membership, pending replies and recipients for authorised reconciliation.

## Tenant isolation and permissions

Recheck destination team, underlying rights and sender scope per operation.
No platform-wide inbox. An escalated case cannot confer access to a referenced
booking. Keep anonymous context and sender data out of aggregate exports.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [participation.ts](../../e2e/programme/participation.ts), [outcomes.spec.ts](../../e2e/programme/outcomes.spec.ts) for
UC-25, UC-14, U-01, U-04. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/cross-module-report-handling.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-25 |UC-14 |U-01 |U-04 '
~~~

| Case   | Actors and source    | Observable result                                                                                                                                                                      |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F10-01 | TP-25, TP-09 · UC-25 | Select B from A and report a barrier. Inspect the B case. Remove its assignment and verify the edition fallback.                                                                       |
| F10-02 | TP-02, TP-11 · U-01  | Group two explicitly linked reports. Reply separately and confirm each sender sees only their message and reply.                                                                       |
| F10-03 | TP-01, TP-15 · U-04  | Correct an invalid address, send and reply through the relay without contact permission. Verify no account history and no email in staff responses.                                    |
| F10-04 | TP-09, TP-12 · UC-25 | Group 30 repeated sign reports into one case. Repeat in another edition. Count reports separately and preserve both contexts.                                                          |
| F10-05 | TP-17, TP-03 · UC-14 | Escalate a verified booking issue. Deny grouping and underlying access without authority. Verify the former holder cannot attach a transferred ticket.                                 |
| F10-06 | TP-20 · UC-25        | Reject a direct inbox link. Confirm no automatic location or timetable update.                                                                                                         |
| F10-07 | TP-02, TP-09 · U-04  | Close grouped reports. Verify an email retry stops at 30 days. At 90 days remove the account link, personal history entry and messages. Verify the case remains without these details. |

### Unit and integration acceptance

Test concurrently grouped reports, redirected assignment, revocation during
reply, duplicate mail handling and independent sessions. Simulate shared Wi-Fi.
Verify sender address redaction and no cross-thread history or status leakage.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

No emergency dispatch, public complaint stream or automatic correction of another module.
