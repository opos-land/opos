# 0209. Reopen the programme through staged pilots

- Status: Proposed
- Date: 2026-12-31
- Supersedes on acceptance: [0133](0133-hide-the-programme-in-the-portal-and-the-panel-until-it-is-rebuilt.md)

## Context

ADR 0133 hides programme screens, navigation and grant controls until the rebuild. The API,
existing grants and programme data remain. Restoring those screens as each part is built
could expose an incomplete flow or a draft. Organisers need to try their own programme
before attendees rely on it. The [delivery plan](../briefs/0004-programme-across-convention-scales/implementation-plan.md#mvp-1)
separates preparation, publication, public reading, likes and change notices.

## Decision

OPOS makes a stage available to selected conventions. The organiser enables the applicable
features for an edition. An authorised editor separately confirms publication of the programme.
None of these actions performs either of the others. Existing grants remain subject to all
three boundaries where applicable. Enabling a convention confers no right to its data.

| Milestone                                                 | Newly available access                                                                                                 |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| P1 and P2                                                 | Team tests on isolated data only. Keep the programme out of the panel and portal for users.                            |
| P1–P3 complete                                            | Selected organisers can prepare a programme in the panel, manage edition grants and preview changes privately.         |
| P4 complete                                               | Selected organisers can preview the public presentation in a protected session.                                        |
| P5 complete                                               | Invited testers can rehearse likes and the personal schedule in isolation.                                             |
| P6 complete                                               | Rehearse the full process with an organiser and verify all MVP 1 acceptance criteria.                                  |
| P1–P6 accepted and pilot checks passed                    | Permit a public pilot for selected conventions. The organiser chooses the edition and the editor confirms its release. |
| Successful public pilot and general release checks passed | Other conventions can enable the stage for their editions.                                                             |

Use the [A10 and C06 checks](../briefs/0004-programme-across-convention-scales/implementation-plan.md#pilot-gates)
for each stage. Repeat the controlled rollout for MVP 2, MVP 3 and MVP 4. A pause of a
later stage preserves earlier working stages. Keep the existing read guarantees of
[0207](0207-preserve-programme-reads-and-retire-direct-writes.md) and the protection of
migrated content under [0208](0208-preserve-programme-visibility-without-inventing-release-history.md).

## Alternatives

- Opening each finished feature to everyone leaves attendees without the rest of the flow.
- Waiting for all six features before the first organiser trial delays feedback on real data.
- Opening the panel to every organiser after P3 exposes all conventions to an untested workflow.

## Consequences

The [P1 rollout contract](../specs/0036-programme-occurrences-and-draft-editing.md#controlled-rollout)
applies to the API, grants, direct links, previews, public metadata and delivery jobs.
Test a pilot edition alongside a second edition and another tenant. Use dedicated accounts
and data for team tests. No platform admin gains programme access. Rollback closes the affected
stage without deleting records, re-enabling direct writes or making a rehearsal public.
This decision awaits team acceptance and implementation. Until then ADR 0133 remains in force.
