# Ranked preferences and closing

- Status: Draft
- Domain owner: bookings domain owner with programme
- Brief: [0004, Programme across convention scales](../briefs/0004-programme-across-convention-scales.md#ranked-choices-and-draws), [MVP 4, D1](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-4)
- Depends on: [B4](0051-active-limits-and-token-balances.md), [B5](0052-pools-and-waiting-lists.md), [S4](0045-programme-rooms-and-scheduling.md)
- Decisions: [0002](../adr/0002-isolate-tenants-by-row-under-postgres-rls.md), [0008](../adr/0008-serialize-the-writes-of-a-tenant.md), [0022](../adr/0022-tell-the-outcome-of-every-write-in-a-notification.md), [0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md), [0067](../adr/0067-list-entities-in-a-table-whose-row-opens-the-entitys-page.md), [0053](../adr/0053-lock-the-rows-that-carry-a-limit-in-one-fixed-order.md)

## Goal

An eligible attendee can rank competing activities before a published deadline.
The coordinator freezes one reproducible set of inputs across purchase channels.

## Business rules

**R1.** H01–H03. Use a simple lottery for one item or individual ranked lists for
competing games. Announce method, opening, cutoff, result time, binding nature,
decline consequences, distinct-choice cap and edition award cap before opening.
Keep the announced door pool separate. Lock live rules when opening.

**R2.** Accept one current list per attendee per round through B2. Let the controller
add, remove, reorder and withdraw before closing. Reject repeated choices,
out-of-edition items and excess selections. No joint submissions or nonbinding
extras. Competing times can be ranked as alternatives. Exclude presentation
slots and show why. Give speakers no priority.

**R3.** At closing freeze the applicable rules and eligible versions by server time.
Recheck ticket days, other confirmed commitments, remaining allowance,
cancellations and speaker intervals. Record exclusion reasons. Include eligible
entries from every channel. A late submission cannot alter frozen input.

**R4.** Keep a closed round closed until explicitly opened for new input. A later
round preserves earlier evidence and excludes cancelled games. Latecomers can
use released seats or the on-site allocation. Never rerun to include them.

## Shape

### Screens and handoff

Provide a keyboard-operable ordered list with move controls, remaining choices,
conflicts and a saved receipt. Restore focus after reordering. The coordinator
previews settings on trial lists, opens a round and sees eligible totals and
excluded counts. A closing preview is distinct from a frozen round.

### Data and contract

Store edition round and rule versions, attendee list versions, unique ranked
occurrences, freeze instant, eligibility facts and D2 inputs. Snapshot room pools,
intervals, prior awards and priority within retention. Use one immutable freeze
identity for retries.

Proposed API operations use [API conventions](../ARCHITECTURE.md#api-conventions).
Edition paths below are relative to `/editions/{editionId}` with `X-Tenant-Slug`
unless explicitly public. Validate the parent, authority and current state on the
server. A stale write returns a conflict with only the caller's permitted context.

| Operation                             | Authority                            | Result                                                                                        |
| ------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------- |
| POST `/allocation-rounds`             | Booking coordinator                  | Create a versioned trial or scheduled round with approved items.                              |
| POST `/allocation-rounds/{id}/open`   | Responsible coordinator              | Validate announced caps, method, pools and dates. Lock the active rules.                      |
| PUT `/allocation-rounds/{id}/my-list` | B2 controller                        | Save a reviewed ordered list or withdrawal before closing. Return the effective version.      |
| POST `/allocation-rounds/{id}/freeze` | Authorised coordinator or due worker | Freeze one eligible input at the deadline. Reject late changes even if the worker is delayed. |

### Migration and rollback

Start with no live rounds. Compare generated input to the
[43 synthetic lists](../briefs/0004-programme-across-convention-scales/allocation-example.json)
in isolation. On rollback close writes, retain freezes and preserve door capacity.
Never promote a trial to a live submission.

## Tenant isolation and permissions

Restrict each personal list to its verified attendee context. A coordinator
sees aggregates unless granted a specific dispute. Do not infer identity from
the purchase channel. Preserve the published deadline across offset changes.

Use [tenant isolation](../ARCHITECTURE.md#tenant-isolation) and
[permissions](../ARCHITECTURE.md#permissions). Force RLS on tenant relations,
use composite parent keys and tenant-first indexes, and verify column grants.
Use `TenantContextService.tx()` and the tenant write lock for changes. Check
membership expiry and suspension on staff actions. Scope counts before paging.
No new cross-tenant read.

## Tests

### Playwright acceptance

Use [allocation.ts](../../e2e/programme/allocation.ts), [admission.ts](../../e2e/programme/admission.ts) for
UC-11, UC-17. Follow the [Playwright handoff](../briefs/0004-programme-across-convention-scales/implementation-plan.md#playwright-handoff)
and [pilot gates](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates).
Write product tests first in `e2e/specs/ranked-preferences-and-closing.spec.ts`. Use separate sessions,
desktop and `@mobile`, English and Polish. Assert the visible outcome, the receiving
role's view and persistence after reload.

Run the related prototype examples separately from the product acceptance cases.

~~~sh
pnpm --filter @opos/e2e test:programme --grep 'UC-11 |UC-17 '
~~~

| Case  | Actors and source    | Observable result                                                                                               |
| ----- | -------------------- | --------------------------------------------------------------------------------------------------------------- |
| D1-01 | TP-09 · UC-11        | Set caps and deadline, open and try to change a locked rule. Compare a separate trial.                          |
| D1-02 | TP-11 · UC-11        | Create L01 from empty input. Reorder by keyboard, remove, resubmit and check the receipt. Refuse a duplicate.   |
| D1-03 | TP-05, TP-09 · UC-11 | Exclude a speaking interval and show the reason. Keep unrelated choices.                                        |
| D1-04 | TP-14 · UC-11        | Freeze L02 and reject reordering at the exact cutoff. Compare the earlier and later deadlines in separate runs. |
| D1-05 | TP-11 · UC-17        | Link a second ticket without increasing the award cap. Submit late and see the announced walk-in option.        |

### Unit and integration acceptance

Test reordered lists, invalid ranks and parallel saves at the cutoff. Compare
eligible inputs after retries and delayed processing. Verify independent
rounds, cancelled games and equivalence across desk, link and account.

Repeat with the same code in A/E2 and B/E3. Exercise copied IDs, denial after
revocation, [RLS](../../packages/db/test/rls.test.ts) and
[invariants](../../packages/db/test/invariants.test.ts). Rehearse migration and
rollback on empty and populated editions. Run the [seed](../../packages/db/src/seed.ts)
twice and verify stable counts. Keep API and full-stack E2E runs separate.

## Out of scope

D2 calculates results. D3 approves and publishes. Trial input does not reserve seats.
