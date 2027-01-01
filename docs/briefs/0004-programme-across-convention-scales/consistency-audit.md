# Programme consistency audit

2027-01-01. Working review of the [37 drafts](implementation-plan.md),
[brief 0004](../0004-programme-across-convention-scales.md), [personas](personas.md),
[use cases](use-cases.md) and [clickable pilot](prototype/index.html#/pilot/home).
This review covers the programme pilot. Earlier wireframes are historical examples.

## Results

The nine previously identified conflicts have regression checks and the ten missing
paths now have clickable examples. The matrix counts a draft once, including when
several drafts share one rule. The 14 other drafts retain their sample-based checks.
No new business decision is required for these cases. Product acceptance remains
with the domain owners and the team.

| Stage                           | Drafts | Product cases | Conflict corrected | Path added | Existing example |
| ------------------------------- | ------ | ------------- | ------------------ | ---------- | ---------------- |
| [MVP 1](#mvp-1)                 | 6      | 120           | 3                  | 3          | 0                |
| [MVP 2](#mvp-2)                 | 6      | 144           | 3                  | 2          | 1                |
| [MVP 3](#mvp-3)                 | 10     | 59            | 0                  | 2          | 8                |
| [MVP 4](#mvp-4)                 | 3      | 16            | 1                  | 0          | 2                |
| [Full platform](#full-platform) | 12     | 67            | 6                  | 3          | 3                |
| Total                           | 37     | 406           | 13                 | 10         | 14               |

P1, P2, P5, D2, F8 and F12 each account for one conflict group. S1/F1 share
disclosure history, S4/F2 share the lock lifetime and S5/F5/F9 share reader
identity. S6, B8, F10 and F11 exercise different parts of a report's lifetime.
Each has its own row alongside the six other added paths.

## Evidence and reproduction

The [Playwright suite](../../../e2e/programme/README.md) runs offline on local
Chromium in English. Desktop uses 1366 × 900. Touch emulation uses 360 × 820.
Run either the targeted examples or the full suite from the repository root.

~~~sh
pnpm --filter @opos/e2e test:programme --grep @sync
pnpm --filter @opos/e2e test:programme --grep @criteria
pnpm --filter @opos/e2e test:programme
~~~

| Suite                                                         | Desktop | Touch | Total | Scope                                                        |
| ------------------------------------------------------------- | ------- | ----- | ----- | ------------------------------------------------------------ |
| Journeys                                                      | 392     | 392   | 784   | 28 use cases × seven conventions × guided and full mode      |
| [Extended UX](../../../e2e/programme/extended-ux.spec.ts)     | 259     | 259   | 518   | 36 outcomes and one cross-role check per convention          |
| Outcomes                                                      | 49      | 49    | 98    | U-01 through U-07 across seven conventions                   |
| Roles                                                         | 28      | 28    | 56    | Four additional contexts across seven conventions            |
| Access                                                        | 14      | 14    | 28    | 21 contexts across 98 steps, seven conventions and two modes |
| [Specification examples](../../../e2e/programme/sync.spec.ts) | 210     | 210   | 420   | 30 examples across seven conventions                         |
| [Acceptance rows](acceptance-coverage.md)                     | 1,834   | 1,834 | 3,668 | 262 case IDs across seven conventions                        |
| Total                                                         | 2,786   | 2,786 | 5,572 | Prototype checks only                                        |

The [coverage report](acceptance-coverage.md) distinguishes full and partial UI
checks and lists the remaining work for each `@criteria` case. Counting repeated
runs does not increase the number of acceptance rows covered.

The 406 acceptance identifiers are planned product cases. The review compares
their sequence, source references, direct dependencies and delivery order with
the implementation plan. It also checks the draft rules against the brief,
relevant pilot functions and observable examples. Each row gives the original
source cases. For corrected and added paths the specification ID also appears
in the relevant `@sync` test titles. A single example may cover several rows.

## Boundaries

This local rehearsal changes roles in one sample. Loading a new page starts a new
sample. A second public copy, staff verification, delivery, clocks, approval
and capacity evidence run locally. No real contact address is retained for
a report. External delivery, durable transactions, independent sessions,
production authorisation, accessibility with assistive technology and load
remain product checks. Keep [A10 and C06](implementation-plan.md#pilot-gates)
as separate pilot gates.

## Specification matrix

The pilot column names the JavaScript entry point in the standalone file.
The last column records a representative product check still required.

## MVP 1

| Spec                                                               | Brief            | Cases | Outcome   | Pilot             | Source cases                      | Rehearsal evidence                                                                                                                                             | Product verification                                                                        |
| ------------------------------------------------------------------ | ---------------- | ----- | --------- | ----------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [P1](../../specs/0036-programme-occurrences-and-draft-editing.md)  | 4.4 B02, 4.3 B05 | 12    | Corrected | `editSlot`        | UC-01, UC-04, U-06, U-07          | Create in MVP 1, check 3–200 and 5,000 character limits, set a separate end day and retain an invalid draft with a blocking finding.                           | Exercise server validation, repeat identity and recovery from stale edits.                  |
| [P2](../../specs/0037-programme-import-and-reconciliation.md)      | 4.4 B01, B03–04  | 21    | Corrected | `sheet`           | UC-04                             | Exceed one remaining slot, begin with no additions, stage updates alone or select the second new row. Download the deferred rows.                              | Use real CSV and XLSX, mapped columns, concurrent limits and the three retention deadlines. |
| [P3](../../specs/0038-programme-releases.md)                       | 4.6 A04, B07     | 21    | Added     | `dependencyPanel` | UC-01, UC-04, U-06                | Link W-17 and P-02 across editors or after a TSV move. Changing a destination clears confirmation. Compare MVP 1 full release with F2 publication of the pair. | Verify arbitrary chains, concurrent revisions, direct requests and transaction rollback.    |
| [P4](../../specs/0039-public-programme-and-item-detail.md)         | 4.8 B08, C01–02  | 23    | Added     | `pollCopy`        | UC-01, UC-03, UC-18, U-03, TP-12b | Check the second public copy before and during the edition, a timed refresh, stale status on failure, reconnection and stop at closure.                        | Verify a real second client, visibility changes, cache validators and production clocks.    |
| [P5](../../specs/0040-likes-and-personal-schedule.md)              | 4.8 C01–03       | 20    | Corrected | `likeControl`     | UC-03, UC-01                      | After cancellation of W-17 or a repeat, or at edition end, allow confirmed removal and refuse re-adding. Cancelling the modal preserves the like.              | Check server cutoff, cross-device counts, hidden items and tenant suspension.               |
| [P6](../../specs/0041-published-programme-changes-and-handover.md) | 4.8 B08, C03–05  | 23    | Added     | `channels`        | UC-18, UC-01                      | Set preferences in detail and plan. Suppress pending email after opt-out. Exclude title-only edits and prevent late email opt-in from replaying a notice.      | Verify delivery, confirmed address changes and retries using isolated mailboxes.            |

## MVP 2

| Spec                                                          | Brief                | Cases | Outcome   | Pilot            | Source cases              | Rehearsal evidence                                                                                                                                         | Product verification                                                                                                                |
| ------------------------------------------------------------- | -------------------- | ----- | --------- | ---------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [S1](../../specs/0042-programme-people-and-cast.md)           | 4.5 A06, 4.10 E03–04 | 23    | Corrected | `disclosures`    | UC-05, UC-06              | Show own events after contact loss. Grant oversight separately, revoke it and keep contact export separate. The home view also carries history.            | Test termination of membership, durable logs and rollback on a logging failure.                                                     |
| [S2](../../specs/0043-programme-calls-and-applications.md)    | 4.5 D06–07, Q31      | 25    | Added     | `revisionWindow` | UC-06, UC-15              | Close intake, reach the correction deadline, block resubmission and set a new deadline on the request.                                                     | Test exact server cutoff, simultaneous decisions and new applications after closure.                                                |
| [S3](../../specs/0044-programme-decisions-and-invitations.md) | 4.5 D08–12           | 28    | Existing  | `scheduleExpiry` | UC-06, UC-15              | The invitation rehearsal explicitly uses 30, 120 or 600 seconds. R3a uses seven days initially. Acceptance, slot reply and credit are separate.            | Keep the short clock labelled. Verify absolute deadlines, recusal and the separate ticket decision with a controlled product clock. |
| [S4](../../specs/0045-programme-rooms-and-scheduling.md)      | 4.6 B07              | 27    | Corrected | `scheduleExpiry` | UC-16, UC-01, U-03        | The lock survives two idle minutes, warns after four and expires at five. Renewal restarts the lifetime.                                                   | Test ownership, failed renewals, forced expiry and stale writes in independent sessions.                                            |
| [S5](../../specs/0046-private-programme-ratings.md)           | 4.7 C07–11           | 28    | Corrected | `reviews`        | UC-10, U-05               | With comments off, editing stars preserves existing readers. A separate confirmation adds a current association. A replacement link sees no earlier score. | Check stale cast and rating revisions, concurrent closure and cancelled outcomes.                                                   |
| [S6](../../specs/0047-item-and-room-reports.md)               | 4.13 sender privacy  | 13    | Added     | `caseInbox`      | UC-18, U-01, U-04, TP-12a | Separate handling, synthetic contact reveal and audit. Exercise 30 days, 90 days, 12 months, inactivity review, a hold and reopening.                      | Prove per-access expiry, redaction of all copies and revocation during a request.                                                   |

## MVP 3

| Spec                                                              | Brief               | Cases | Outcome  | Pilot               | Source cases               | Rehearsal evidence                                                                                                                                                                                | Product verification                                                                                                                 |
| ----------------------------------------------------------------- | ------------------- | ----- | -------- | ------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| [B1](../../specs/0048-attendee-identity-and-entitlements.md)      | 4.9 F01–10          | 6     | Existing | `available`         | UC-07, UC-14, U-02         | A01 shares two day tickets. External, free and test cases use fixed identifiers. A matching buyer alone does not establish control of A02.                                                        | Test concurrent evidence linking, independent holders and out-of-order cancellation or transfer events against registration storage. |
| [B2](../../specs/0049-booking-authority-and-recovery.md)          | 4.9 F03–06          | 5     | Existing | `access`            | UC-07, U-02                | The desk checks the guardian and the handover changes control. The separate link is represented by a role and local state.                                                                        | Open a real booking link and a forwarded order in separate sessions. Retry an obsolete link after handover and verify desk recovery. |
| [B3](../../specs/0050-reservations-and-withdrawals.md)            | 4.2 A08, 4.9 A09    | 6     | Existing | `talkEntry`         | UC-20, UC-07, UC-03, UC-14 | A local receipt sequence demonstrates a last-seat race and a retry. The child windows share the parent event loop. The approval method is tracked under B10.                                      | Race two independent writes. Verify one claim, one applicable debit, withdrawal and denial after handover.                           |
| [B4](../../specs/0051-active-limits-and-token-balances.md)        | 4.9 F11–12          | 5     | Existing | `childAllowance`    | UC-17, UC-21, UC-07, UC-14 | The sample distinguishes a reusable active place from spent credit and exercises return cutoffs. The end and cutoff controls advance a sample state.                                              | Verify the actual published end after a move, exact refund boundary, ticket transfer and retries against the ledger.                 |
| [B5](../../specs/0052-pools-and-waiting-lists.md)                 | 4.2 G01–03          | 5     | Existing | `promote`           | UC-08, UC-22, UC-14        | The second pool promotes a waiting ticket after eligibility checks. Fixed ticket flags and counts stand in for live entitlement, schedule and ledger data.                                        | Race a release with a ticket event and handover. Preserve queue order and prevent a second promotion.                                |
| [B6](../../specs/0053-booking-protection-on-programme-changes.md) | 4.2 G04–05, 4.1 B11 | 6     | Existing | `stageRules`        | UC-02, UC-12, UC-18, UC-14 | Shortfall, voluntary release, split consent and day changes use a prepared group. Three consents are prefilled. The fourth can be exercised.                                                      | Verify independent consent and refusal, a changed capacity before confirmation and release of the original guarantee exactly once.   |
| [B7](../../specs/0054-room-handover-and-admission.md)             | 4.2 G06–10          | 6     | Existing | `door`              | UC-09, UC-28               | The numbered handover, admission dispute, paper reconciliation and physical queue are accessible. Network loss and scanning are simulated.                                                        | Use two operators, revoke one assignment and replay manual entries. Count companions and check capacity after the deadline.          |
| [B8](../../specs/0055-verified-individual-reports.md)             | 4.13 verified cases | 6     | Added    | `verifiedReference` | UC-14, UC-18, U-01         | Attach a verified reference, check independent source access and detach before the report expires. Keep the report body on its own schedule.                                                      | Reject a stale attachment when the source changes in a different session.                                                            |
| [B9](../../specs/0056-rating-eligibility.md)                      | 4.7 C08             | 5     | Existing | `ratingContext`     | UC-10, UC-09, U-05         | The three eligibility levels, outcome, local clock and admission checks are modelled. The save reads the same sample again.                                                                       | Use independent verified participation and walk-in evidence. Refuse an edit after the policy or admission record changes.            |
| [B10](../../specs/0057-approval-based-sign-ups.md)                | 4.2 A08, UC-23      | 9     | Added    | `approvalEntry`     | UC-23                      | Enable approval from MVP 3. Inherit or override it, publish criteria, withdraw and reapply. Decide a later request first. Check capacity, plan, frozen handover and the separate room assignment. | Race the last place with withdrawals and eligibility changes. Verify any applicable debit and notification once.                     |

## MVP 4

| Spec                                                       | Brief      | Cases | Outcome   | Pilot        | Source cases               | Rehearsal evidence                                                                                                                                                                    | Product verification                                                                                                             |
| ---------------------------------------------------------- | ---------- | ----- | --------- | ------------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [D1](../../specs/0058-ranked-preferences-and-closing.md)   | 4.2 H01–03 | 5     | Existing  | `prepare`    | UC-11, UC-17               | Prepared lists can be changed and reordered. The coordinator freezes the rehearsal manually. Server cutoff and cross-channel uniqueness cannot be demonstrated.                       | Submit from an empty list, replace it, withdraw and submit from two controllers at the deadline.                                 |
| [D2](../../specs/0059-allocation-and-tie-resolution.md)    | 4.2 H04–08 | 5     | Corrected | `allocate`   | UC-11                      | Exclude L01’s first preference after reversing the list. Retain the submitted order and zero first-choice credit. Inspect individual evidence only through authorised dispute review. | Compare the optimiser with independent small examples and arbitrary partially overlapping intervals.                             |
| [D3](../../specs/0060-approval-and-delivery-of-results.md) | 4.2 H09–10 | 6     | Existing  | `auditRound` | UC-11, UC-08, UC-20, UC-14 | Approval, priority update, return, replay and the minimum decision use a saved local round. A correction stores text locally.                                                         | Verify exactly one approval, debit, priority update and notice across retries. Replay after cancellation without a second award. |

## Full platform

| Spec                                                              | Brief                | Cases | Outcome   | Pilot              | Source cases             | Rehearsal evidence                                                                                                                                                                                | Product verification                                                                                                               |
| ----------------------------------------------------------------- | -------------------- | ----- | --------- | ------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [F1](../../specs/0061-scoped-programme-permissions.md)            | 4.11 A07, E03–04     | 5     | Corrected | `disclosures`      | UC-13, UC-24, U-07       | Verify independent contact, history and export controls together with block restriction and edition restoration.                                                                                  | Check every affected block on the API and revoke permission mid-export.                                                            |
| [F2](../../specs/0062-selective-publication-and-collaboration.md) | 4.6 B07, A04         | 5     | Corrected | `renewLock`        | UC-01, UC-16             | Use the shared five-minute lifetime for scoped editing. Publish the confirmed pair without publishing the other title.                                                                            | Verify concurrent range locks on both sides of midnight and across rooms.                                                          |
| [F3](../../specs/0063-partner-corrections-and-reconciliation.md)  | 4.4 A05, B03–04, B09 | 5     | Existing  | `sheet`            | UC-26, UC-04             | A partner correction can be staged before publication. Field selection exercises a title and a special W-17 time column. The local sheet cannot cover arbitrary mappings.                         | Reconcile three conflicting fields across multiple items. Recheck source handover and confirm a partner cannot publish.            |
| [F4](../../specs/0064-accessible-routes-and-shared-locations.md)  | 4.3 B05, C06         | 4     | Existing  | `locationMap`      | UC-25, TP-12b            | Step-free routing, an unavailable result and location reports use the sample directory. No live shared location system is involved.                                                               | Publish one location change across modules. Verify duplicate room labels, unknown accessibility and return to the original result. |
| [F5](../../specs/0065-linking-an-appearance.md)                   | 4.5 A06, 4.7 C07–11  | 5     | Corrected | `people`           | UC-27, UC-05             | Link the invited appearance, explicitly share an earlier rating, unlink and re-link. No prior association grant returns.                                                                          | Race withdrawal and acceptance on separate accounts.                                                                               |
| [F6](../../specs/0066-delegation-and-online-guardians.md)         | 4.9 F03–04           | 10    | Added     | `guardianPanel`    | UC-07, TP-18             | Reject a wrong account and code replay. Exercise refusal, approval, suspension, revocation, relinquishment and trusted evidence withdrawal. Keep another guardian’s booking and isolate siblings. | Rehearse E2, real verification procedures, issuer withdrawal and revocation during a booking.                                      |
| [F7](../../specs/0067-capacity-remedies.md)                       | 4.2 G04              | 5     | Existing  | `capacityConflict` | UC-02, UC-12             | A local seeded draw and conditional places demonstrate alternatives to the default protection policy. A fixed cohort supplies the affected holders.                                               | Repeat the same preview, withdraw consent or change capacity, reject stale compensation and verify physical admission limits.      |
| [F8](../../specs/0068-alternative-allocation-policies.md)         | 4.2 H08              | 4     | Corrected | `historyFor`       | UC-11                    | Compare default priority with separate categories. An award changes only the frozen scope. A different isolated category starts empty.                                                            | Test policy changes across real rounds, returns, competing awards and independent replay.                                          |
| [F9](../../specs/0069-review-configuration-and-moderation.md)     | 4.7 C07–11           | 6     | Corrected | `audience`         | UC-10, UC-19             | Share private text without sharing the score. Edit stars without granting score access. Preserve reported versions separately.                                                                    | Race moderation, referral, author edits and withdrawal.                                                                            |
| [F10](../../specs/0070-cross-module-report-handling.md)           | 4.13 routing         | 7     | Added     | `caseInbox`        | UC-25, UC-14, U-01, U-04 | Escalate out of the assigned inbox, retry failed delivery and keep separate conversations for two reports grouped into one case.                                                                  | Verify team membership and real delivery on independent channels.                                                                  |
| [F11](../../specs/0071-archive-and-retention-controls.md)         | 4.10 E05–07, 4.13    | 6     | Added     | `reportExpiry`     | UC-19                    | Move the report clock, approve due scope, hold one category and re-evaluate after release. Reopening preserves erasure.                                                                           | Verify scheduled execution, earlier source loss, policy versions and access to archived releases.                                  |
| [F12](../../specs/0072-measured-convention-limits.md)             | 9 B01                | 5     | Corrected | `settings`         | UC-04, TP-20             | Reject the move from 1,200 to 6,500 without new evidence. Require both the 5,000-item and 50-speaker attestations for the combined preset.                                                        | Measure representative import, publication and read workloads for the target tenant.                                               |
