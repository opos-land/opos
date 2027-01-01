# Programme use cases and test design

Read the [decision guide](../0004-programme-across-convention-scales.md#decision-guide)
and [pilot personas](personas.md#pilot-personas) together. The 29 agreed choices take
precedence. The other 54 decisions supply working defaults for these examples.
UC-18 also covers organisational reports and sender privacy outside the questionnaire. An
accepted spec and owner approval still precede implementation.

## Running a rehearsal

The [Playwright rehearsals](../../../e2e/programme/README.md) run UC-01 to UC-28
against the local prototype. Each case can run on its own by convention, mode and
device. The same guide explains how to turn an accepted outcome into an application test.

Use the [case ID index](acceptance-coverage.md) to select one of 262 targeted
rehearsals by its specification row. A fresh sample starts each case. Secondary
windows share that sample. Separate sessions and persistent state need application
fixtures.

The [specification checks](../../../e2e/programme/sync.spec.ts) extend the guided
cases with independent role changes. Run all 30 examples on each of the seven
conventions in both viewports. Start each example with a fresh sample. Use the
full platform unless an earlier stage is named.

On Pyrkon, confirm the linked room moves and check that publication remains blocked.
Open the release screen and authorise a local exception. Changing a destination still
requires a fresh confirmation. Check that publication clears the exception. Cancelling
one occurrence of a published series also needs its own exception.

| Related case | Rehearsal                                                                                                                                                                | Observe                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| UC-01, UC-04 | In MVP 1 import W-17 with its current title, empty source and time fields, and C in column five. Stage P-02's reciprocal move as TP-16.                                  | Confirm the pair. A changed destination invalidates confirmation. Only the full platform can release the pair separately.      |
| UC-04        | Select the one-remaining-place simulation. Preview two new items and an existing title edit.                                                                             | No new item is preselected. Download the deferred rows after choosing the second or applying only edits.                       |
| UC-03, UC-18 | Open the second public copy. Toggle the live edition and a failed connection. Reconnect after TP-09 moves W-17.                                                          | The stale copy retains its last known version. A successful check retrieves the new slot.                                      |
| UC-03, UC-18 | Subscribe via portal and email. Publish a move. Change to portal only before dispatch.                                                                                   | One personal notice, no email. A later upgrade cannot resend it.                                                               |
| UC-05, UC-24 | As TP-08 reveal a contact under a grant. Revoke that grant, then give TP-09 oversight and take it away.                                                                  | Own history remains. Oversight affects other viewers' records only.                                                            |
| UC-10, UC-27 | Save a private score. Link a guest as TP-06. Edit the score, explicitly share and then unlink and relink. Repeat with private text.                                      | Editing alone never widens the audience. The score and text grants are independent.                                            |
| UC-11        | Reverse L01 and add the presentation conflict. Publish. As TP-15 inspect the disputed list. Compare two separately scoped categories.                                    | RPG-202 remains the submitted first preference. An award for RPG-203 adds no first-choice credit. Priority stays in its scope. |
| UC-07        | Enable remote verification. As TP-03 add a second child and request both relationships. TP-14 requests the first. TP-17 approves. Book for T-B and revoke TP-03 for T-B. | TP-14 retains access to the booking for T-B only. TP-03 can still manage the sibling.                                          |

Open [Start](prototype/index.html#/pilot/home) for the role menu or
[Scenarios](prototype/index.html#/pilot/guide) for UC-01 to UC-28. Each
shortcut selects the starting role, screen and stage. Start opens as TP-01. A fresh
direct link to the release desk opens as TP-09. Both begin
on the full platform. Reset before choosing a case for a clean run. Change only the
persona to continue another person's task. A stage or convention switch opens a
separate sample and preserves the previous one until reload. Use the same language
or switch between English and Polish while testing.

The **Rehearsal** steps below operate on local examples. **Product checks** describe
future unit, integration and end-to-end assertions, including behaviours that require
real persistence, time, permissions, concurrent clients or delivery. Run a fresh example
for each alternative outcome. Next step and Previous step select a role and screen.
Perform the indicated action yourself. Changing steps does not save a form, approve
an application or assert an outcome. Use Return to task after following another link.
Repeat each case at its first stage and on the full
platform. A later feature should be unavailable at the earlier stage.

| Example         | Starting point                                                                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A/E1            | Positive scope. A/E2 and B/E3 reuse a public code and have no grant to A/E1.                                                                                                |
| W-17            | Published v3, Saturday at 14:00 in A. Capacities A 16, B 12, C 20. TP-02 likes it. Atlas has confirmed from MVP 2. From MVP 3 there are 16 guarantees and four waiting.     |
| P-02 and L-09   | P-02 is Lore with a private title edit. L-09 is Legends with external sign-up. The sheet omits L-09 and R-12. W-18 is another occurrence.                                   |
| R-12            | Five early places are occupied. Another five are taken when the second pool opens. Two places remain at the door. Handover precedes the 11:20 arrival deadline.             |
| A01 through A06 | A01 owns T-A and T-A2. A02 uses T-B, A03 uses T-C and A04 uses T-D. A05 uses a physical badge. T-F belongs to a test order.                                                 |
| LIT-114         | A token reservation has priority until 13:50 even if entry changes to free. Two other people are waiting in this example.                                                   |
| RPG             | [43 synthetic lists](allocation-example.json) for six sessions across three time slots. Separate the binding rehearsal from the historical comparison with extra interests. |

### Decision coverage

Each decision has a primary case. Related cases exercise the same rule from another role.
The stage column identifies when to start. An exercise can cover a later option separately.

| Case  | Start         | Decisions                                        | Main observation                                                                    |
| ----- | ------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| UC-01 | MVP 1         | A02, A04, B02                                    | Draft isolation, occurrence identity and atomic releases                            |
| UC-02 | MVP 3         | G04                                              | Confirmations, compensation, conditional places and physical capacity               |
| UC-03 | MVP 1         | C01, C02                                         | Public list, local time, filters, likes and bookings                                |
| UC-04 | MVP 1         | A05, B01, B03, B04, B09                          | Source authority, limits, re-import and partner corrections                         |
| UC-05 | MVP 2         | A06, E01, E02, E03                               | Manual entry, assigned contact access and optional linking                          |
| UC-06 | MVP 2         | D01, D02, D03, D04, D05, D08, D09, D12           | Call, invitation, acceptance, readiness and time confirmation                       |
| UC-07 | MVP 3         | A01, A09, F01, F02, F03, F04, F06                | Registration, order, badge, guardian and revocable authority                        |
| UC-08 | MVP 3         | G01, G02, G03                                    | Pools, waiting, revalidation and promotion                                          |
| UC-09 | MVP 3         | G06, G07, G08, G09, G10                          | Room operation, lost signal, physical queue and support person                      |
| UC-10 | MVP 2         | C07, C08, C09, C10, C11                          | Timing, eligibility, audience, anonymity, moderation and consent                    |
| UC-11 | MVP 4         | H01, H02, H03, H04, H05, H06, H07, H08, H09, H10 | Binding preferences, priorities, replay and minimum attendance                      |
| UC-12 | MVP 3         | A08, B11, G05                                    | Inheritance, explicit overrides and protected reservations                          |
| UC-13 | Full platform | A07, E04                                         | Block, edition, tenant, action and separate export scope                            |
| UC-14 | MVP 3         | F05, F07, F08, F09                               | Ticket state, eligible days and revocation                                          |
| UC-15 | MVP 2         | D06, D07, D10, D11                               | Corrections, recusal and independent discount decision                              |
| UC-16 | MVP 2         | B06, B07                                         | Stale writes, locks, overlap and warnings                                           |
| UC-17 | MVP 3         | F11, F12                                         | Rolling limit, credits, cutoff and limits per draw                                  |
| UC-18 | MVP 1         | B05, B08, B10, C03, C04, C05, C06                | Published change, accessible directions, external copies and organisational reports |
| UC-19 | Full platform | E05, E06, E07, F10                               | Cancellation, deletion, archive and data lifetime                                   |
| UC-20 | MVP 3         | A03, A10                                         | Race for the last place and readiness across all four conventions                   |

## Pilot cases

### UC-01 — Publish only the urgent move

[Release desk](prototype/index.html#/pilot/release) · TP-09, TP-01, TP-02, TP-05, TP-10

**Rehearsal.** Save W-17 for C at 14:30. Read v3 in My programme. Publish W-17 once.
The public item and plan now show v4 with the previous slot. P-02 stays Lore until full
publication. Add another occurrence, publish and check W-18 is independent. A room swap
blocks the single move. A full release moves both items. On the full platform try publishing
the pair alone and keep the pending title. Select block W and check that P-02 stays
private. Stage a title edit on W-17 itself and publish its move alone. From MVP 2 confirm again as TP-05 after a move.

In a fresh MVP 1 sample publish only the move at 12:04, then the pending P-02 title
at 12:05. Open both item links. W-17 still shows 12:04 in its details. P-02 shows
12:05. A later cancellation updates the affected item's own publication time.

**Product checks.** Unit-test the difference between draft, public and selected projections.
Integration must reject a stale release and validate both sides of a swap atomically. In E2E,
reload the original URL as a visitor, compare plan and room, then cancel one occurrence.
The other retains its own link, likes, cast, reviews, capacity and bookings.

### UC-02 — Smaller room

[Release desk](prototype/index.html#/pilot/release) · TP-09, TP-15, TP-02, TP-10

**Rehearsal.** Save B. The shortfall is four. Both publication actions stop. The waiting
list stays at four and no guarantee changes. Discard or move to C. In fresh full-platform
samples have TP-15 select each alternative policy in Edition rules before the first draft.
Try an unauthorised editor and an empty reason. Review the four affected example IDs, then
publish. Compare the editor totals, TP-02's status and the physical room limit.

| Policy                  | Guaranteed | Conditional | Waiting | Restored credits in this example |
| ----------------------- | ---------- | ----------- | ------- | -------------------------------- |
| Protection, still in A  | 16         | 0           | 4       | 0                                |
| Protected move to C     | 16         | 0           | 4       | 0                                |
| Compensated draw in B   | 12         | 0           | 4       | 4                                |
| Conditional excess in B | 12         | 4           | 4       | 0                                |

**Product checks.** Unit-test capacity after voluntary withdrawals and an agreed alternative
session. Integration must freeze policy before opening, prevent retroactive exceptions, log
permission, reason and affected people, settle once and queue notices. E2E must compare a
retained and a displaced holder. The pilot draws from synthetic IDs with a fixed seed.
Try two voluntary withdrawals, check that two more are needed and settle the remainder.
Compare the downloadable decision with the affected IDs shown before publication.

### UC-03 — A like is independent of a booking

[My programme](prototype/index.html#/pilot/programme) · TP-01, TP-02, TP-03

**Rehearsal.** Start in MVP 1 as TP-02. Filter by day, room, topic, language and entry,
clear the filters and like P-02. Both overlapping likes stay. Choose a reminder separately.
Remove the W-17 like and open My schedule. Only P-02 remains. Repeat in MVP 3, where
W-17 stays in the plan through its guarantee. Book R-12 via UC-08 and compare its
status with the plan. A visitor sees no personal actions.

**Product checks.** Unit-test overlapping intervals, Warsaw time including online items,
item language independent of UI language and a reminder opt-in. Integration must keep
account likes independent of edition registrations. E2E repeats the filters and like
toggle with the keyboard in both languages and verifies focus after the change.

### UC-04 — Import without guessing

[Import](prototype/index.html#/pilot/import) · TP-09, TP-12, TP-15, TP-19, TP-20

**Rehearsal.** Preview the tab-separated ID, title and optional source ID. Stage safe rows
twice. W-17 changes and W-18 is new. P-02 keeps the local conflict. Missing L-09 and R-12
survive. Revert W-17 to Cartography and retain W-18. Try conflicting IDs, a known source
ID without an OPOS ID and an unknown row. Confirm a match or create a separate item.
Save a 14:30 draft and import W-17 with its old 14:00 in the fourth column. MVP 1 skips
the entire conflicting row. On the full platform select the title for merging and leave
other conflicts unchanged. The newer time survives. Let TP-19 suggest L-09,
then stage and publish as TP-09. Change source in Edition rules and compare v3. TP-20
can demonstrate a larger limit in one convention.

**Product checks.** Unit-test invalid, duplicate, foreign and disagreeing IDs and ordered
matching by tenant, edition and source. Integration repeats an unchanged file, a concurrent
local correction and the first spreadsheet handover. Preserve identity, cast and rights.
E2E tests OPOS, spreadsheet until first release, continuing spreadsheet and external source.
Exercise 1,000 items and 10 speakers, then one beyond each limit. Higher limits need measured
capacity. A sample control does not measure throughput.

### UC-05 — Enter a speaker without an account

[Speakers](prototype/index.html#/pilot/people) · TP-09, TP-08, TP-06, TP-15, TP-01

**Rehearsal.** Add a second Atlas without a contact and one with a synthetic email. Edit
the second. Switch role while editing. Only the editor recovers the draft. Reveal contacts
and inspect access history. A reader initially sees names alone. Publish and inspect the
public list. On the full platform select the second entry, invite it and respond as TP-06. Repeat for the first entry.
Acceptance permits a separate time reply for that one appearance.

**Product checks.** Unit-test duplicate names and the Anon fallback for missing account
names. Integration must never merge by email or send a link on save. Record who viewed
each contact and when. E2E verifies an unlinked person cannot confirm or read private text
and a later link grants no access to earlier private comments.

### UC-06 — Apply and confirm independently

[Speakers](prototype/index.html#/pilot/people) · TP-07, TP-09, TP-05, TP-01

**Rehearsal.** Try an own talk before a team panel. Repeat with RPG and workshop fields.
Check the edition recipient and the known slot. Submit invalid minimum and maximum values,
then correct them. As coordinator offer the role. Decline, expire or accept in separate
runs. After acceptance confirm the time as TP-07. Record a phone reply and collective
readiness separately. Publish the cast with the full release or, later, independently.
Compare the visitor before and after publication. Move W-17 and check both individual
replies are required again. A display-name correction preserves them.

**Product checks.** Unit-test availability intersection, required fields and invitation
states. Integration must scope contact sharing to one submission, retain the versions of
platform and edition terms and prevent duplicate invitations from conferring rights.
E2E compares manual entry, external intake, self-submission and a role application.
Only a coordinator invites. No expert directory, mandatory ranking or automatic discount.

### UC-07 — Two orders, one buyer

[Attendees](prototype/index.html#/pilot/access) · TP-03, TP-04, TP-17, TP-18, TP-09

**Rehearsal.** Compare A01's two day tickets with A02's separate registration. Verify
T-B at the desk as TP-17 and verify the guardian. Release a seat as TP-09. As TP-03
select T-B, enter the read-only order preview, return to T-B and reserve. Hand access
to TP-04. The seat stays with A02 and TP-03 loses control of it. Repeat with online
guardian verification on the full platform. Grant TP-18 access to A01, book and revoke.
Verify a physical badge as TP-17 and link A05 without another registration.

**Product checks.** Unit-test identity, authority and eligibility independently. Integration
must keep one registration per attendee and edition across linked tickets and badge scans.
Test an external ticket, a free convention, guest accreditation and recovery without a
phone. E2E uses separate buyers, guardians and delegates. One order holds at most one
ticket. Shared email and an order link confer no booking rights. A handover preserves the
place, whereas a ticket transfer follows UC-14.

For [F6](../../specs/0066-delegation-and-online-guardians.md#guardian-verification)
use independent verified accounts for two guardians of A02. Give one guardian
authority for a second child as well. Compare one-use code redemption, remote
approval and a trusted source with revocation. Check code replay, refusal,
suspension, relinquishment, expiry and a second edition. Preserve the child's
place and every unaffected relationship. The prototype simulates successful
online verification with one action. Its result cannot verify the evidence.

### UC-08 — Promote in the right phase

[Sign-ups](prototype/index.html#/pilot/seats) · TP-09, TP-03, TP-14, TP-11, TP-13

**Rehearsal.** The early pool is full without a waiting action. Open the second pool.
Join as T-C then T-A. Release one occupied seat. T-C is confirmed and T-A is first
waiting. Withdraw T-C and check T-A. Repeat with T-A pending or in conflict before
promotion. A skipped ticket consumes neither a place nor an allowance.

**Product checks.** Unit-test whole-seat pools, receipt order, duplicates and the handover
boundary. Integration rechecks ticket, remaining allowance and schedule under contention.
E2E compares queue position, notification and plan. Send a disputed claim to the coordinator.

### UC-09 — Hand the list to the door

[Sign-ups](prototype/index.html#/pilot/seats) · TP-09, TP-10, TP-14, TP-11, TP-15

**Rehearsal.** Open pool two, queue three people, release one place and hand over.
Online changes close. As TP-10 lose signal before acknowledgement, then reconnect, accept
R-12 / 1 and lose signal again. Only the acknowledged copy supports manual entry. Check
the promoted ticket once. Skip the next absent person, admit the next and count one
companion. No place remains. At 11:20 release unused guarantees. Use the physical queue
only. Try marking the room full, reopening it and revoking the shift.

Move W-17 and check the desk as TP-10 with only R-12 assigned. The W-17 count,
attendance check and sign instructions are absent. Grant W-17 separately as TP-15.
Revoke the R-12 shift and confirm that W-17 remains available. Reverse the grants.

**Product checks.** Unit-test the capacity equation including occupied guarantees,
support persons and expired seats. Integration grants exactly one operator a numbered
copy in scope and reconciles paper changes before reopening. E2E compares the attendee's
status with the code-only room list. A lost code goes to the desk. A second game place or
kit needs its own entitlement. Ticket scanning stays separate.

### UC-10 — Review privacy matrix

[Reviews](prototype/index.html#/pilot/reviews) · TP-02, TP-05, TP-06, TP-09, TP-10, TP-11, TP-15, TP-01

**Rehearsal.** MVP 1 offers likes only. In MVP 2 save a private 1–5 rating as TP-02 and
compare the linked speaker with a visitor. On the full platform begin with comments and
public averages off. Enable each independently. Assign a moderator as TP-15 before enabling
public text. Change the audience without rewriting private text and attempt to publish it.
Verify the block. Submit new text and have the moderator approve it. Report it as a visitor, remove it
as moderator and check both the public and author views.

Publish TP-07's independent talk from UC-06. Advance the test clock past Sunday's
18:00 finish. Rate SUB-01 as TP-02 and check TP-07's access in MVP 2. On the full
platform enable speaker comments and inspect the recipient before saving. Repeat
with the Anon fallback. Neither the W-17 speaker nor a visitor sees the private text.
Removing TP-07's account ends that speaker's access.

**C08 in the prototype.** In MVP 3 select W-17 in Reviews. As TP-15 set the
edition default to verified participation. Compare TP-11 before and after the
verification exercise. Override W-17 to require admission. Record TP-11 as a walk-in
and compare TP-02, who holds W01. As TP-15 grant TP-10 access to W-17 in Edition rules.
Record W01 at Room desk. TP-02 can now rate too. Switch back to TP-11 and check that
the two authors retain separate values. Try another occurrence without admission.

Disable recording of all admissions. The stricter option becomes unavailable, including
for overrides. On the full platform compare the edition default, the format override
and the explicit item setting. Return the item to inheritance and repeat.

| Saved audience                    | Author     | Linked speaker        | Visitor or unlinked guest |
| --------------------------------- | ---------- | --------------------- | ------------------------- |
| Private rating                    | Own rating | Individual rating     | No individual rating      |
| Anonymous speaker comment         | Own text   | Text without identity | No text or identity       |
| Named speaker comment             | Own text   | Text and public name  | No text or identity       |
| Public comment awaiting approval  | Own text   | No public text        | No public text            |
| Approved anonymous public comment | Own text   | Text without identity | Text without identity     |
| Approved named public comment     | Own text   | Text and public name  | Text and public name      |

**Product checks.** Unit-test the audience, anonymity, edition settings and authorship
independently. Integration updates one review per author and item, excludes private text
from exports and restricts report identification to the authorised admin process. E2E
checks draft isolation, a newly linked speaker, disabled ratings and a revoked moderator.

**C08 product checks.** During an open rating window, exercise the
[three levels](../0004-programme-across-convention-scales.md#rating-eligibility) below.
Repeat each signed-in case with and without a like. Only the last two users attended.

| User                                                  | Open | Edition participant | Confirmed attendance |
| ----------------------------------------------------- | ---- | ------------------- | -------------------- |
| Visitor without an account                            | No   | No                  | No                   |
| Signed in, no verified participation in this edition  | Yes  | No                  | No                   |
| Verified participant who booked but missed the item   | Yes  | Yes                 | No                   |
| Verified participant admitted from the physical queue | Yes  | Yes                 | Yes                  |
| Verified participant admitted with a booking          | Yes  | Yes                 | Yes                  |

Start with open access in MVP 2. From MVP 3, check the edition default and item override.
Refuse an attendance requirement if staff admit walk-ins but cannot record them. On the full platform,
check format inheritance and item precedence. Repeat with anonymous feedback. Editing a
rating updates the same review. Admission to W-17 does not prove attendance at W-18.

**Private rating audience product checks.** Use separate sessions for the author,
a linked speaker, a replacement and a coordinator. Save with a manual-only cast.
Verify author-only access. Link a speaker and change the stars. The speaker sees
nothing until the author separately confirms sharing. Remove the speaker and
retry a copied link. Re-link the same account and verify access stays revoked.
Reject a stale recipient list and a confirmation after closing. A new review
uses the current cast. Repeat on a second occurrence and compare the two lists.
Check [S5](../../specs/0046-private-programme-ratings.md#changes-to-the-cast)
independently of the prototype's simulated speaker view.

**Rating window product checks.** Use a controlled clock for the
[rating window](../0004-programme-across-convention-scales.md#rating-window).
Use Set test time in Reviews for the local rehearsal. Times use Europe/Warsaw.
The sample ends at 18:00 on 21 June 2027. For the edition-end and 24-hour choices,
check 17:59 and 18:00 on 21 and 22 June respectively. For day 3, 7, 14 and 30, check
the last minute of 24 June, 28 June, 5 July and 21 July and the following midnight.
Set different inclusive dates for the edition and W-17, then remove the override.
Use a real server clock for the stale form check in the product.

1. In MVP 2, move the one-hour W-17 from 14:00 to 14:30. The draft leaves the opening
   at 15:00. Publish the move before 15:00. Refuse a rating at 15:00 and just before
   15:30. Accept it at 15:30 without staff action. W-18 keeps its own opening time.
2. End the sample edition on 21 June 2027 in Europe/Warsaw and close sign-ups. In
   separate runs, submit a first rating and edit an existing one just before midnight
   at the end of 28 June. Repeat from the same starting states at 00:00 on 29 June.
   Refuse both actions, including a save from a form opened earlier. Preserve the last
   accepted ratings and speaker access.
3. Repeat in MVP 3 with each eligibility level. On the full platform, test the scheduled
   start option, each closing rule and overrides by format and item. Check that a report
   can still be submitted and moderated after the rating deadline.

**Outcome rehearsal.** In Reviews as TP-09 select W-17, choose an outcome and
reason, and record the change. Compare the item link, author, linked speaker and guest
views. Check the actor, test time, previous and new state and reason as TP-15.
For cancellation use Release desk and the original item link. A pause followed by
completion keeps the same occurrence. Compare the treatment of an existing report
with [UC-19](#uc-19--separate-cancellation-deletion-and-retention).

**Product checks by [occurrence outcome](../0004-programme-across-convention-scales.md#reviews-after-cancellation-or-interruption).**
Use independent runs of the one-hour W-17. From MVP 2, test the following outcomes with
an eligible author during the rating window. From MVP 3, repeat with the C08 attendance
requirement, comparing an admitted walk-in with a booking holder who missed the workshop.

| Case                                                           | Expected result                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Deliver the full workshop in 45 minutes                        | The usual rating rules apply. Finishing early alone leaves the outcome unchanged.                       |
| Stop permanently after 5 minutes, then repeat after 50 minutes | Both runs allow private ratings only. The speaker sees the interruption label.                          |
| Cancel before the workshop starts                              | Refuse ratings, edits and comments. Keep the cancellation visible under the original link.              |
| Move W-17 to another day                                       | Follow the revised published slot. The same author retains one review for W-17. W-18 stays independent. |

Verify that an unauthorised org cannot mark the item interrupted. With the appropriate
grant, record the reason and verify the actor, time and change in the history.
On the full platform, pause and resume W-17. Block submissions during the pause and
apply the usual rules once completed. In a separate run, leave the item incomplete.
Enable all comment options and public averages. Allow speaker-only comments, keep the
feedback private and exclude it from completed-item statistics, rankings and public
averages. Check the effect on earlier submissions in [UC-19](#uc-19--separate-cancellation-deletion-and-retention).

The reviews domain owner confirms these rules in the spec before implementation.

### UC-11 — Compare allocation outcomes

[RPG allocation](prototype/index.html#/pilot/allocation) · TP-09, TP-11, TP-14

**Rehearsal.** Use the 43 individual lists with binding choices only. Compare the
untouched input with a changed order for L01. Set the choice and award limits.
Open the round and verify that the limits are locked. Freeze the lists. Verify that L02 cannot reorder. Approve once, replay and compare
personal reasons with the aggregate. Repeat a round with a prior loss and a win.
On the full platform compare policies on the same input before approval. For RPG-206
recruit walk-ins to four or cancel and restore the allowance.

| Comparison                             | Seats | Recipients | First choices | Use                          |
| -------------------------------------- | ----- | ---------- | ------------- | ---------------------------- |
| Historical rounds with extra interests | 23    | 22         | 16            | Research only                |
| Historical first round                 | 22    | 22         | 16            | Research only                |
| Historical rounds without extras       | 21    | 21         | 16            | Binding input for comparison |

These figures belong to the [research comparison](research.md#allocation-experiment).
The active exercise computes the assignment from the binding lists. Compare **distinct
recipients first, first choices second and occupied places third**. Only then break ties.
The three historical totals are not the optimisation order.

**Product checks.** Unit-test caps, one game per overlapping interval, exclusion of speaker
slots, no speaker privilege, no joint applications and no extra interests. A prior eligible
loss is binary within E1 and resets on winning. A different edition starts clean. Later,
compare reproducible random order, current round, edition and points with category and reset
rules. Integration freezes eligible input across purchase channels, deadline, limits,
priorities, random order, result and approver. Replaying or simulating writes nothing.
Use a simple draw for a single item. Late arrivals use the door allocation. Handle returns
via the queue and document corrections. E2E checks individual reasons, occupancy,
minimum decision time, alternatives after cancellation and restricted case review.

### UC-12 — Change entry rules with existing reservations

[Edition rules](prototype/index.html#/pilot/settings) · TP-09, TP-02, TP-01, TP-15

**Rehearsal.** Compare inherited P-02, overridden L-09 and already open R-12. Stage a
default change. Confirm the public version stays unchanged until release. Preview free
entry for LIT-114 and compare the guarantee, queue and credit impact. Publish. TP-01
sees free entry. TP-02 still sees priority until 13:50 in the programme and personal
schedule. The queue closes and the change issues no automatic token refund. Revoke
publication between preview and release and repeat.

**Product checks.** Unit-test the edition, format and item precedence with free entry as
the default. Integration preserves explicit overrides and open sign-ups. A change that
removes guarantees needs explicit settlement. Count each holder once, close and notify
the queue, and update the item and plan together. E2E compares a visitor, a holder and
a former waiting attendee before publication, after it and at the exact deadline.

### UC-13 — Limit access by action and scope

[Edition rules](prototype/index.html#/pilot/settings) · TP-08, TP-09, TP-10, TP-12, TP-13, TP-15, TP-16

**Rehearsal.** Add a manual contact as TP-09. TP-15 grants contact reading to TP-08,
then grants and revokes TP-09's export and publication rights separately. Compare the
contact log, roster file and the public file. Limit TP-09 to block W. The
editor can move W-17 but cannot publish a swap with block P or change edition settings.
Try both TP-12 contexts, the ticket operator, a room volunteer and the second editor.

**Product checks.** Unit-test independent action and scope grants. MVP 1 filters never
grant authority. Integration exercises direct reads, writes, messages and downloads for
both tenants, both editions and both sides of a swap. Log the object, actor, scope and
time. E2E tests a copied link and revocation during editing against an allowed control.
Check contact-free messaging separately from access to the recipient address.

### UC-14 — Recheck the entitlement

[Attendees](prototype/index.html#/pilot/access) · TP-03, TP-04, TP-13, TP-17, TP-09

**Rehearsal.** Change the ticket as TP-13. Compare the booking action, waiting list and
desk in a fresh run for each event. Use TP-17 to verify a manual sale or mandatory age
condition. Scan a test code, then a different badge. Repeat cancellation and transfer
with an existing booking or waiting position.

| Condition                                     | Expected product result                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Valid full-edition or free ticket             | Permit eligible days. Day tickets share the registration.                                                                |
| Pending payment, wrong day, merchandise alone | No eligible ticket for that item. Show the actual reason.                                                                |
| Manual sale or mandatory age condition        | Require verification. An age recommendation alone imposes no restriction.                                                |
| Test order                                    | Separate test pool only. Expire the allocation with test mode.                                                           |
| Name correction                               | Keep the holder, place, waiting position and credits.                                                                    |
| Cancellation                                  | Revoke dependent access, release places and waiting positions, close the balance.                                        |
| Ticket transfer                               | End previous access and future places. Pass remaining allowance under the policy without personal data or spent credits. |

**Product checks.** Unit-test eligibility at booking, day change and promotion. Integration
must handle repeated events exactly once and keep independent entitlements valid. E2E checks
both holders in separate sessions, including an old link, without disclosing the roster
to the shop. The local exercise covers the former holder and the desk.

### UC-15 — Correct an application and separate decisions

[Speakers](prototype/index.html#/pilot/people) · TP-07, TP-09, TP-05

**Rehearsal.** Submit a workshop, request a correction, return it for revision as TP-09
and resubmit as TP-07. Offer a role and expire the invitation. Try rejection in a new
sample. A candidate has no assessment controls. Compare the cast status, time replies
and the manual discount notice.

**Product checks.** Unit-test the transitions, withdrawal request and optional review
steps. Integration routes a reviewer who is also the applicant to another authorised
person. Their private assessment notes remain restricted. E2E verifies that duration,
setup, contribution credit, code issue and a paid-ticket adjustment are distinct.
Neither a booking nor a confirmation automatically awards a code or refund.

### UC-16 — Schedule with another editor

[Release desk](prototype/index.html#/pilot/release) · TP-16, TP-09, TP-05, TP-15

**Rehearsal.** Lock C as TP-16. As TP-09 try C and another room. Let TP-16 expire the lock,
simulate a parallel edit, inspect the newer draft and reconcile. On the full platform
test a time-specific lock and escalation. Save a draft for each test situation. Compare
an impossible interval, similar names, exclusive overlap, shared room, equipment and a
confirmed speaker. Try ignoring a warning, requiring a reason and blocking it. An
unrelated title can still be selected independently of a blocked move.

**Product checks.** Unit-test intervals ending at 15:00 against 14:59 and 15:00.
A mandatory ten-minute changeover moves the boundary to 15:10. Include overnight items
and intersect cast availability. MVP 1 warns on text-only matches. MVP 2 blocks confirmed
overlaps. Integration rejects stale edits after lock expiry and logs exceptions. E2E
uses two live editor contexts and verifies both ordinary and urgent publication.

### UC-17 — Compare rolling limits and spendable credits

[Attendees](prototype/index.html#/pilot/access) · TP-03, TP-11, TP-13

**Rehearsal.** As A01 spend one of two tokens. Withdraw before 13:00 to restore it.
Spend again and reach 13:00 before withdrawing. The seat releases and the balance stays
at one. At 15:00 one of the two active bookings ends. The rolling count falls to one.
The spent token stays spent. Verify guardianship and spend for A02. Compare both
balances before and after the handoff. These examples are separate from R-12 and LIT-114.

**Product checks.** Unit-test just before, at and after each cutoff, plus a single-use
entitlement, waiting status and a per-edition draw limit. Integration serialises concurrent
spends, retries and refunds. E2E compares another attendee, transfer and a method change.
A speaker discount does not increase a registration's balance.

### UC-18 — Reach people after a move

[Changes](prototype/index.html#/pilot/copies) and [Report a problem](prototype/index.html#/pilot/issues) · TP-01, TP-02, TP-03, TP-04, TP-09, TP-10, TP-11, TP-12, TP-13, TP-15, TP-17, TP-19, TP-20

**Rehearsal.** Save a visitor's offline copy of W-17 at v3. As TP-02 turn on a reminder
for W-17 before TP-09 publishes the move. Check the notice as TP-02 after sending.
Compare the old timestamp, reconnect and verify the current room, time, building,
accessibility and directions. Check the change log from the personal schedule. Record
sign replacement, the external copy and simulated notices independently. Download the
public file and inspect it for private fields. On the full platform filter since the
last visit and mark the changes read.

**Product checks.** Unit-test version comparisons, cancellation and removal of old access
directions. Integration queues notices for cast and guaranteed holders when those flows
exist. A like alone requires reminder opt-in. Sending completes the task. Missing receipts
never cancel a place. E2E checks app and print copies, old-door signage and keyboard
return to the filtered plan. A cached count cannot confirm a seat. Verify the map and
written alternative together when shared locations are available.

**Before each pilot.** Run the [C06 checks](../0004-programme-across-convention-scales.md#programme-accessibility)
with a regular screen reader user. Ask them to find the change, compare both times and
rooms, locate any available directions and return to the same place in the filtered plan.
From MVP 3, include checking that the booking still holds. Record what the user could
complete independently and what the screen reader announced.

**Organisational problems.** Rehearse [the reporting process](../0004-programme-across-convention-scales.md#413-organisational-problems)
independently of reviews. Open Report a problem as TP-15 to change the channel.
As TP-01 start on W-17, choose a category and inspect the attached public context.
Switch to TP-09 to take the case. Verify the effect as the sender and a third person.
Use a fresh sample for each alternative outcome.

| First stage   | Exercise                                                                                                                   | Expected result                                                                                                                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MVP 1         | Cancel W-17 and follow the original link without signing in.                                                               | The edition's configured contact is still available.                                                                                                    |
| MVP 2         | Disable reviews. Report an outdated sign for W-17 with a note, then a broken lift from the room page without a note.       | The designated team receives separate cases with the relevant context. Neither submission creates a review.                                             |
| MVP 2         | Take one case in progress and resolve it. Reject an unconfirmed report. Try both outcomes with and without a closing note. | Only the case status and any note change. No schedule correction is published and no room is marked full.                                               |
| MVP 3         | Request individual help with a missing booking or a room entry problem.                                                    | Verify access and preview the attached references. Handling a report grants no booking, admission or roster rights.                                     |
| Full platform | Send 30 reports of the same wrong room for W-17. Repeat in another edition.                                                | One case counts 30 reports in the first edition. The other edition has its own case. No report changes the room, cancels W-17 or affects a rating.      |
| Full platform | Test a block assignment, a map location and a booth. Remove the specific assignment and repeat.                            | The configured teams receive the cases. Unassigned cases reach the designated edition team. Check escalation and separate counts for reports and cases. |

Repeat with reviews closed and with W-17 interrupted. Check that the contact-only
choice remains available for an edition that does not use the built-in form. Verify
that a team from another tenant cannot read or close the case.

**Rehearse routing and privacy.** The two sample coordinators represent the
receiving teams. On the full platform try a different destination on the map, then the
exhibitors and a booth. Disable specific assignments and check the fallback team.
The sample groups repeat submissions with the same category, context and destination
in an open case when the description matches or the repeat adds no text. Verified
individual cases stay separate. Check the repeat prompt after 30 submissions.
Escalate to TP-15 and verify TP-09 loses the case. Grant contact access separately
in edition settings. Only a synthetic email is visible in the sample. Simulate a
failed delivery and retry once. Under Reports, advance the clock, inspect the due
scope, approve and apply expiry. Reopen a case and check that erased channels stay gone.
Product checks still need real team permissions, delivery and independent sessions.

| Start                             | Action                                                                             | Expected result                                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| TP-02, Attendees                  | Open the booking report. Send anonymously. Repeat as a verified individual case.   | Only the second preview and message include W01. Neither submission links account history automatically.           |
| TP-03 and TP-04, Attendees        | Verify the guardian and hand over A02. Use the booking link as TP-04.              | Preview T-B only. An order alone grants no authority.                                                              |
| TP-17, Attendees                  | Verify T-D, preview a report and change the scanned code to T-C.                   | A new individual case needs fresh verification. The general form stays available.                                  |
| TP-01, Report a problem           | Try an invalid address, then a sample email. Simulate a reply as TP-15.            | Only the valid address enables submission in email mode. The reply does not appear publicly or in account history. |
| TP-02 and TP-11, Report a problem | Explicitly link two matching reports to separate accounts. Reply to each as TP-09. | One case counts two reports. Each account sees only its own message and reply. TP-12 and TP-20 have no inbox.      |

**[Sender privacy](../0004-programme-across-convention-scales.md#reporting-with-or-without-contact-details).**
From MVP 2, submit a general report as a visitor and again while signed in. Check that
the default submission stores no account link, requires no contact details and warns
about identifying details in free text. Repeat with an optional email. A visitor can
request follow-up without an account. No public list exposes reports or contacts.

From MVP 3, compare an anonymous report about the door list with a request about
one booking from the same page. Only the verified case carries a booking reference.
Test a linked account, a booking link and desk verification. Reject a reference to
another attendee's booking without authority. Check the preview before submission.
Transfer T-A or cancel T-D in UC-14. The former holder can still send a general
report. The affected ticket must be absent from the preview and the team's message.
Repeat with a different attendee's valid ticket to check that access remains scoped.

On the full platform, send replies through OPOS without exposing the email address.
Only explicitly linked reports appear in the sender's history. Repeated anonymous
submissions count as reports, never as verified individuals. Test independent visitors
sharing Wi-Fi alongside repeated abuse from one source.

### UC-19 — Separate cancellation, deletion and retention

[Release desk](prototype/index.html#/pilot/release) · TP-02, TP-07, TP-09, TP-01, TP-20

**Rehearsal.** Save a review, then confirm cancellation of W-17. Check the reference,
plan, existing review and change list. In Attendees simulate account deletion. Account
likes, review actions and reminders disappear. Repeat on a valid ticket before cancellation
and inspect the recovery instruction. Separately accept a role as TP-07, simulate speaker
account deletion and inspect the cast as coordinator. The item remains for review.

**Product checks.** Unit-test cancellation versus deletion of the item, author or speaker.
On the full platform, enable ratings from the scheduled start. Save a review before
the team publishes a late cancellation of an item that never began. Verify that the
review leaves public views and statistics, further edits are refused and the stored
review and any open moderation case survive under their retention rules. Repeat with
an item that began but was interrupted permanently. Check the private feedback and
interruption label without revealing an anonymous author. Neither outcome changes
reviews of another occurrence.

Integration removes account-only data and reviews on the applicable deletion, preserves a
valid ticket's place until deadline and never rebuilds contacts from orders. E2E verifies
desk recovery, closed sign-ups, hidden expired codes and the permitted final programme.
Use a separate, completed occurrence for the [UC-10 deadline checks](#uc-10--review-privacy-matrix).
Verify that ending the edition leaves the rating window intact.
Test retention by category and convention with approved owners, periods and exceptions.
Earlier public releases are optional. For organisational reports use the
[S6 defaults](../../specs/0047-item-and-room-reports.md#report-retention).
Close a case and check the email at 30 days, links and correspondence at 90 days,
and notes, content and status history at 12 months. Compare a later contact
reveal against its own 12-month deadline. Check an unresolved case at 90 days
of inactivity, a scoped dispute hold and reopening after contact expiry.

Apply expiry to reviews alone. Check that the saved rating, text and unsent draft
are gone. Keep the interruption and its history, recorded admissions and item
overrides. Repeat after a custom deadline has passed. Expiry cannot reopen ratings.

### UC-20 — Compete for the last place

[Sign-ups](prototype/index.html#/pilot/seats) · TP-09, TP-11, TP-14, TP-10

**Rehearsal.** Open pool two and release one place. Book as T-C then T-D and repeat
in reverse order. Exactly ten places are confirmed and one request waits. Hand over.
The second person can no longer join or withdraw online. Follow the list as TP-10.

Repeat using the A04 and A03 windows in Sign-ups. Keep the main window open. Request the
last place in both windows and retry the winning request. Inspect the receipt sequence
and both statuses. Withdraw the winner before handover and check the promotion, then hand
over and check both windows again. A switch of stage or convention ends the window exercise.

**Product checks.** Unit-test retries and the exact close boundary. Integration must
launch two genuinely concurrent requests for the last place, retry the winner, then race
a withdrawal with handover. Assert one winner, one debit and one authoritative list from
persisted records. E2E uses two authenticated players and a room operator. Run all applicable
cases across the four conventions, record failures and deferred stages and rehearse with a
real organiser before opening a pilot. Sequential role switching cannot prove concurrency.

**A10 and C06 rehearsal.** In [Scenarios](prototype/index.html#/pilot/guide) as
TP-09 or TP-15, keep the same stage and record the four convention exercises.
Save observations separately per convention. Download the evidence before checking
any readiness conditions. Testing the controls with simulated data must never be
recorded as evidence of actual participation.

1. Compare the preferred organiser profiles and cumulative journeys with the
   [pilot criteria](../0004-programme-across-convention-scales.md#11-checks-with-real-people).
   Distinguish the prototype walkthrough from a rehearsal on the working product.
2. Keep automated results separate from observed tasks, announcements and difficulties.
   Check the refusal while the regular screen reader user or independent completion
   condition is missing.
3. Simulate a complete set of checks, then record a blocking barrier. Verify that the
   verdict disappears and the downloaded evidence records the barrier. Clearing it
   requires another check of independent completion before reassessment.
4. Publish a new version or reset one sample. The other convention records remain.
   The joint result stays invalid until the missing rehearsal and checks are repeated.

### Additional paths in the same rehearsal

Use these variations with the primary cases above. Start fresh for each row. Switch the
persona without changing the stage or sample when moving between people.

| Case         | Where to start        | Action and result to compare                                                                                                                                                                                                      |
| ------------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UC-01, UC-04 | Release desk, TP-09   | Stage another occurrence, choose its Sunday time and publish. Cancel just W-18. Compare the public list and earlier versions. Try loading a partner revision after changing the source.                                           |
| UC-02        | Release desk, TP-09   | Move to B and offer the alternative session. Three holders have already agreed in this example. Respond in My programme as TP-02. Stage both sessions as TP-09, then discard or publish together.                                 |
| UC-03, UC-18 | Edition rules, TP-09  | Change building C and written directions. Publish the directory draft, move W-17 and check the route on the map, in the public list and at the door. Compare ON-01 in the same time zone.                                         |
| UC-04, UC-16 | Import, TP-09         | For a conflicting original time in column four, choose the imported title alone or include its time. Compare the staged slot with the unchanged public item.                                                                      |
| UC-05, UC-13 | Edition rules, TP-15  | Give TP-08 contact access restricted to block P. W-17 stays hidden from contact reads. Relay a message to Comet. Download contacts and the roster as TP-09 only with their respective grants.                                     |
| UC-06, UC-15 | Speakers, TP-09       | Publish a question and edition terms version, then apply as TP-07. Try an independent talk and the Anon fallback. Repeat with a panel, private note, recusal and TP-15's decision. Compare withdrawal with a declined invitation. |
| UC-07, UC-14 | Attendees, TP-03      | Add a product-only order and two child orders. Verify each child separately at the desk. Try the external code EXT, T-F in test mode and T-NEW after transferring T-A.                                                            |
| UC-08, UC-09 | Sign-ups, TP-09       | Change the unopened pool and deadline. Preview a move to Monday, revalidate a day with TP-13, then publish. After handover record paper entries as TP-10 and reconcile after reconnecting.                                        |
| UC-10, UC-19 | Edition rules, TP-15  | Disable likes independently. Expire sample contact data, close the edition and compare archive settings. Before closure, delete the attendee account and verify W01 at the desk for recovery.                                     |
| UC-11        | RPG allocation, TP-11 | Add, remove and reorder preferences. Exclude the speaking interval for L01 as coordinator. Compare a single-item draw, release a place, record a correction and replay a prior round.                                             |
| UC-12        | Edition rules, TP-09  | Override the edition method for talks, then P-02. Disable the selected method and check refusal. After publishing free entry, advance to 13:50 and check the former holder.                                                       |
| UC-15, UC-17 | Speakers, TP-09       | Record contribution after acceptance. TP-13 can record manual code delivery or refer a paid ticket. Compare the independent rolling cap, single-use grant and token balance as TP-03.                                             |
| UC-20        | Scenarios, TP-09      | Record each convention separately at the same stage. The checklist also requires product checks and a real organiser rehearsal. Simulated evidence cannot authorise opening a pilot.                                              |

### Local files and additional windows

Use synthetic data throughout. Allow the prototype to open a second window for these
exercises. The open page orders requests in memory. All windows use that page's clock
and data. They cannot establish transaction isolation, identity or delivery across devices.
Reload clears the sample. Files saved to disk remain with the person who downloaded them.

| Case         | Start                 | What to verify                                                                                                                                                                                                                                                                                                                |
| ------------ | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UC-01, UC-16 | Release desk, TP-09   | Open the second editor. Save a draft in the main window first. The other editor must refresh before saving. Reverse the order with unsaved edits. Compare both times before accepting the new one. From MVP 2, test a room lock and five idle minutes. Check the warning after four, renew, then let the new deadline expire. |
| UC-03, UC-18 | My programme, TP-01   | Download HTML before and after a change. Check the version, directions and lack of private data. Compare a step-free route to C with the stairs in B. As TP-02, use the keyboard to change a like, check focus and download the calendar.                                                                                     |
| UC-04        | Import, TP-09         | Read a local tab-separated file. Use its version to detect stale edits. Import IDs and titles only. Check the preview and ensure that an omitted item survives. As TP-19, suggest a new L-09 title in Changes. Only an authorised editor can stage and publish it.                                                            |
| UC-06, UC-15 | Speakers, TP-09       | Publish terms with text. Submit as TP-07 before and after accepting. Inspect the receipt. Send a message as TP-08, reply as TP-07 and verify that TP-16 cannot read the reply. Try an expired invitation and a fresh offer.                                                                                                   |
| UC-07, UC-14 | Attendees, TP-03      | Pass A02 to another window, then revoke the link. Verify T-A2 at the desk after linking it. Try an unknown code, a transferred ticket and the new holder. Set ticket days as TP-13 and check both booking and a Monday move.                                                                                                  |
| UC-09        | Room desk, TP-10      | After handover and acknowledgement download the numbered TSV. Record an offline admission and reconcile it once. Compare the original list with the admission log.                                                                                                                                                            |
| UC-10, UC-19 | Reviews, TP-15        | Compare the example attendance condition before and after granting TP-10 a separate W-17 check. Refer a reported public comment to TP-20. Check the speaker and guest views for the absence of the account identifier.                                                                                                        |
| UC-11        | RPG allocation, TP-09 | Apply the deadline and approve. Check the totals. Switch to TP-15 for the full frozen round. Reload, replay the JSON and try a changed result or another convention. A replay writes no awards. Compare recruiting a walk-in with cancellation at the minimum check.                                                          |
| UC-13, UC-19 | Edition rules, TP-15  | Suspend TP-09 and check both editing and public access. For one data category save a role and date. Compare early, suspended and due deletion with separate owner approval. Dates here are examples.                                                                                                                          |
| UC-15, UC-17 | Attendees, TP-13      | Record a single redemption after a contribution decision. In a separate run close a paid-ticket review without issuing a code or adjusting the order.                                                                                                                                                                         |
| UC-16        | Release desk, TP-09   | Compare two speakers' availability windows. Set P-02 to exclusive occupancy and try an overlapping hour in C. Include the mandatory changeover and check that a later slot can be published.                                                                                                                                  |
| UC-18        | Changes, TP-10        | Grant W-17 as TP-15. Get its sign.   Compare it with the old copy, current room and release time. As a recipient save the change notice. Neither action confirms delivery to another device.                                                                                                                                  |
| UC-20        | Scenarios, TP-09      | Save observations for all four conventions. Inspect the evidence file before recording any human or product checks. TP-20 measures local parsing in Edition rules. Browser timings do not establish service capacity.                                                                                                         |

The map uses example distances. The calendar uses 19–21 June 2027 in Europe/Warsaw.
The retention exercise supplies no standard period. Identity, grants and handovers are
rehearsed locally. Saved round results exclude later returns and corrections. Comparing
the calculation cannot authenticate the file.

### Convention exercises

| Convention     | Start               | Action                                                                                                                                   | Check                                                                                            |
| -------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Nordcon        | MVP 2, Speakers     | As TP-09 stage a manual talk and label the two calls. As TP-07 open each link before submitting.                                         | One link selects a talk and the other RPG. Only a published talk reaches TP-01.                  |
| Fantasmagoria  | MVP 3, Attendees    | Verify T-D as TP-17 and reserve cosplay. Release one R-12 place as TP-09. Open the simulated QR form in My programme as TP-11.           | The accreditation receipt belongs to A04. The room form and Sign-ups show the same R-12 booking. |
| Dni Fantastyki | MVP 1, Import       | Import twice, edit the title locally and reopen the earlier TSV. Move W-17 and compare the copy as TP-19.                                | A stale title requires review. The portal and public file show the same version.                 |
| Pyrkon         | MVP 4, Release desk | Try publishing without clearing the external source. Authorise one exception. Check ticket eligibility, door pool and a late draw entry. | The exception expires with the release. A late arrival uses the remaining door places.           |

For a separate UC-06 exercise on the full platform, load an external proposal TSV in
Speakers. Use one row per proposal with an unused EXT code, a title and a language
separated by tabs. Leave out the header. Accept one row and decline another. Verify that
the accepted title is still a draft and only that row reaches the next release.

### Handover checks

Use a fresh sample for each alternative. For a cross-role check keep the stage, convention
and window fixed. Inspect both the visible action and the result for the next person. In
product tests assert the stored record as well. A disabled action alone cannot prove that
an independent request would be refused.

| Case  | Roles                 | Exercise                                                                                                                                          | Expected result                                                                                                                                                      |
| ----- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UC-01 | TP-09 → TP-01         | Send the W-17 link. Change the time, then cancel. Reopen the link in the same rehearsal after each action.                                        | The code stays stable, the version advances and the cancellation replaces the active state.                                                                          |
| UC-02 | TP-02 → TP-15 → TP-09 | Agree to W-18. Revoke booking control after staging. Restore the grant, publish both and cancel W-18.                                             | Refusal preserves the draft. The accepted occurrence ends without a second guarantee.                                                                                |
| UC-03 | TP-01 → TP-02         | Change A's directions without moving W-17. Compare cached and current routes. Like P-02 with W-17 at 15:00.                                       | Refresh replaces all route fields together. A 15-minute overlap is visible. Monday follows Sunday.                                                                   |
| UC-04 | TP-19 → TP-09 → TP-20 | Try ON-01, LIT-114 and a stale W-17 title. Compare the portal and TSV. Change the provider and opening time of L-09.                              | Codes remain unique. Inspect the conflict and explicitly clear source ownership before release. Local timing leaves the limit unchanged.                             |
| UC-05 | TP-06 → TP-08         | Link two identical display names separately. Reveal both contacts, then revoke access.                                                            | The two entries retain separate replies. History identifies each record. A name match grants nothing.                                                                |
| UC-06 | TP-07 → TP-09         | Change call text under v1. Compare a panel role, an external proposal and an own talk. Try fractional player counts and an empty language.        | A changed document gets a distinct receipt. Incomplete forms stay private. SUB-01 carries the submitted language and speaker or Anon to the TSV.                     |
| UC-07 | TP-03 → TP-04 → TP-18 | Verify T-A2. Cancel T-A. In a separate run revoke delegation while payment is pending and restore payment.                                        | The desk can still find T-A2. A01 has one allowance and cannot enter twice. A02 gets independent access. Delegation stays revoked.                                   |
| UC-08 | TP-11 → TP-14         | Check the proposed Monday move against a Sunday-only ticket. Release a seat with a pending first claimant.                                        | A ticket status update cannot extend its days. Advancement skips an ineligible entry. The eligible claimant sees the new state.                                      |
| UC-09 | TP-10 → TP-15         | Hand over a pending ticket and a queue. Miss a call, record an offline entry and attempt closure.                                                 | Neither list admits an ineligible holder. The missed person sees the outcome. Reconcile before closing. A W-17 check survives removal of R-12.                       |
| UC-10 | TP-02 → TP-06 → TP-20 | Link a speaker after a private comment. Add punctuation. Compare explicit sharing. Report a public comment and edit only its stars.               | The private audience stays fixed until the author expands it. A rating edit preserves moderation and escalation.                                                     |
| UC-11 | TP-11 → TP-09 → TP-15 | Cancel T-D between freeze and award. Repeat after approval. Compare random and current policies with the same lists. Try RPG-206 below four.      | The original result replays. The ineligible player retains no place. Check the decision time and alternatives. A totals file contains no lists or individual awards. |
| UC-12 | TP-09 → TP-11         | Stage ranked P-02 then disable the method. Restore, stage again, publish and apply from the item link. Preview free entry after 13:50.            | The incompatible draft is blocked. The published item uses the staged parameters. LIT-114 has zero remaining guarantees and the former queue sees closure.           |
| UC-13 | TP-15 → TP-09 → TP-12 | Revoke scheduling, cast and case review separately. Retry discard, reconciliation, cast publication and JSON download. Switch edition and tenant. | Each denied action preserves the earlier work. A copied public link gives no private data.                                                                           |
| UC-14 | TP-17 → TP-13         | Scan T-E, verify, then type another code. Recheck T-G for Monday. Compare an invited guest and a manual sale.                                     | Actions for the first person disappear. Rechecking the correct ticket unblocks the move without discarding the reservation.                                          |
| UC-15 | TP-07 → TP-09         | After accepting a role request a correction, return revised text and accept or close it. Repeat after withdrawal.                                 | The accepted role survives review. A withdrawn application has no pending correction action.                                                                         |
| UC-16 | TP-16 → TP-09         | Try a partially overlapping lock, an unsent duration and an accepted 18:00 availability. Add rooms with the same name in different buildings.     | Only the lock holder can simulate expiry. A private draft cannot change scheduling. Show the empty intersection and distinguish rooms by ID.                         |
| UC-17 | TP-03 → TP-04         | Spend a token for the child, exercise the single-use grant and hand off access. Repeat as the child.                                              | A02 keeps the balance through handoff. A01 keeps its own credits and rolling count.                                                                                  |
| UC-18 | TP-09 → TP-05 → TP-02 | Send a route-only change. Compare both inboxes, the sign and the cached version. Recheck the second occurrence after cancellation.                | Each affected role gets the relevant version. Old copies keep their original data until refreshed.                                                                   |
| UC-19 | TP-07 → TP-02 → TP-15 | Unlink the speaker, close W01 after its deadline and type a later retention date after approval.                                                  | Private activity and account actions end. The active guarantee count falls once. An unsaved rule blocks expiry, including at the final click.                        |
| UC-20 | TP-09 → TP-15         | Record the four convention exercises at one stage. Reset one sample or publish another version. Export the evidence.                              | The old joint verdict is invalid. Records for unaffected conventions survive. A local exercise cannot certify production readiness.                                  |

### Combined scenarios

Start each numbered example from a fresh full-platform sample unless it asks for
another stage. Keep the same edition across role switches. The times, ticket choices
and deadlines use the [rehearsal assumptions](../0004-programme-across-convention-scales.md#decision-guide).

1. **UC-01, UC-02, UC-16 · Validate the combined release.** TP-09 stages capacity
   12 for C before saving a move of W-17 to C. A full release must stop. Discard
   the location draft and check the published capacity of 20. Repeat with an urgent
   move first. Publishing the remaining reduction must still stop. TP-16 can select
   B without changing TP-09's selection or reading an unsaved room name.
2. **UC-01, UC-13 · Check the action at publication.** Prepare W-18 for 18:00.
   TP-15 removes scheduling. TP-09 cannot publish the time selectively or by block,
   or move R-12 to Monday through sign-ups. Restore the grant and repeat. Reuse
   the link as TP-12 in both other contexts and check that neither gains access.
3. **UC-03, UC-12 · Compare plan, method and calendar.** Set P-02 to first come
   with one place. TP-11 books without a like. Check the plan and ICS. Change the
   format to external sign-up. P-02 keeps its place and ON-01 inherits the new rule.
   Repeat with an override. Like W-19 and W-20 at the same time and check the
   overlap after a keyboard visit to details. Both likes remain.
4. **UC-04, UC-18 · Round-trip the public data.** Publish SUB-01 and load the
   downloaded TSV unchanged. Correct EXT-01 in a source without a version, resolve
   the conflict and publish. Verify a single updated row. Configure two different
   partners, publish and compare their instructions in details and downloads.
5. **UC-05, UC-06, UC-13 · Isolate contacts.** TP-07 submits an independent talk.
   TP-09 accepts it. Give TP-08 only block W contact access. Neither the name under
   W-17 nor the private address should appear there. An authorised export attributes
   the contact to SUB-01. In a separate attempt honour withdrawal and check again.
6. **UC-06, UC-15, UC-16 · Check a real invitation.** Choose the Q&A topic and
   host role. Check both on the invitation. Request a correction while it is open,
   request revision as TP-09 and resubmit. At the cast limit no offer is possible.
   For an accepted application available from 18:00, check the warning on a 15:00
   release and reply. TP-06 sees the new slot and cannot confirm after cancellation.
7. **UC-07, UC-14, UC-17 · Two tickets, one attendee.** TP-03 links T-A2 and
   books R-12 with Sunday T-A. Moving to Monday requires explicit confirmation
   of T-A2. Only A01 retains the place and can withdraw it. Separately spend one
   token and transfer T-A. TP-17 sees one remaining on T-NEW. The buyer has zero
   and no refund action. Check TP-04 and revoked TP-18 separately.
8. **UC-08, UC-09 · Resolve an admission dispute.** Put TP-11 first in the second
   pool's queue and set T-D to pending. After handover TP-10 cannot admit. Refer
   the dispute, verify payment as TP-13 and admit exactly once. Repeat with an
   online promotion and withdrawal. No active promotion remains. Verify paper
   reconciliation before closing the edition.
9. **UC-10, UC-19 · Follow the reported version.** TP-01 reports an approved
   comment by TP-02. TP-09 refers it. Replace the text and check that TP-20 can
   inspect the original until the moderator closes it. Test referral after closure.
   In a separate run disable speaker comments, change only stars, restore the
   audience and verify the private text. Repeat with the attendance condition.
10. **UC-11, UC-14 · Revalidate each game.** Freeze, award, then restrict T-D to
    Sunday or set payment pending. L01 loses the Saturday place and cannot return
    it twice. Compare the immutable replay. Cancel RPG-206 and repeat the draw.
    Expect zero new awards for that game. Check deadlines with both 18:00 and
    20:00 cutoffs. After a scheduled round explicitly reopen before editing.
    TP-15 can inspect L02 alone after closure until roster expiry.
11. **UC-03, UC-08, UC-18 · Compare channels.** Give T-D all days and move booked
    R-12 to Monday. TP-11 checks 11:30 in C in the portal, table, public change
    and saved notice. In a separate run edit only directions to C. Check the
    recipient and saved text. Check the MVP 1 name offline. TP-10 needs W-17
    authority for its sign even when holding the R-12 shift.
12. **UC-02, UC-19 · Restore only a surviving claim.** TP-02 accepts W-18 and
    deletes the account after publication. TP-17 verifies W01 and restores W-18.
    Repeat with W-18 cancelled before account deletion. Neither occurrence can
    be recovered. Closing the edition ends active confirmations and waiting.
13. **UC-05, UC-19, UC-20 · Test data boundaries.** Remove TP-07's account
    before and after publishing SUB-01. No new public file carries its account
    name. An empty retention rule, unsaved edits, a hold or a future date each
    prevent expiry. Check a second category separately. Publishing a draw or
    closing the edition invalidates the previous readiness assessment.

For unit tests compare the proposed release, recipient set, current allowance,
active awards and permitted rows. For E2E compare the same facts in each actor's
screen and the decoded downloads. A successful click alone cannot establish them.


## Additional guided tasks

Run each task on a fresh sample at each of the seven conventions. Keep the selected
convention through every handover and the return to Start. For UC-21 to UC-23, check the
rule selected by the guide. End the guide to change rules in [Booking examples](prototype/index.html#/pilot/practice).
Switch back and check the previous result. Each rule has its own state per convention
and stage. These trials leave R-12, tokens and readiness unchanged.
The names describe examples and do not imply participation by any organiser.

| Task  | Profile and start    | Exercise                                                                                                                  | Expected result                                                                          |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| UC-21 | TP-21, MVP 3         | Book once, open the later pool, book again and finish the first item. Try a third booking before and after the item ends. | The active limit goes from one to two. The third booking requires a free allowance.      |
| UC-22 | TP-22, MVP 3         | Try the full first pool, open the later pool and queue as TP-11 then TP-14. Release one place as TP-09.                   | Only the later pool has a queue. TP-11 gets the place and TP-14 is first in line.        |
| UC-23 | TP-23, MVP 3         | Apply, withdraw, repeat and decline as coordinator. Submit again and confirm as coordinator.                              | Only the applicant sees their pending result. Confirmation is separate from application. |
| UC-24 | TP-24, full platform | Limit TP-09 to block W. Check the edition editor by link. Restore access and remove scheduling rights separately.         | Both restrictions independently prevent a new edition-wide slot.                         |
| UC-25 | TP-25, full platform | Open the room from an item. Choose B from A, require a step-free route and report the barrier to TP-09.                   | Route constraints stay explicit. A report alone never edits a location.                  |
| UC-26 | TP-26, full platform | Suggest a partner title. As editor, accept it into the draft and compare the public link before and after publication.    | The partner has no release authority.                                                    |
| UC-27 | TP-27, full platform | Compare an unlinked entry, an invitation, acceptance and a later slot confirmation.                                       | An invitation alone cannot grant speaker access or confirm the slot.                     |
| UC-28 | TP-28, MVP 3         | Check R-12 alone. As head grant W-17 and revoke R-12. Return to the volunteer.                                            | Only the assigned desk, counts and sign actions are available.                           |

**UC-23 in the programme.** As TP-15 enable coordinator approval in MVP 3 or
later. Set criteria, choose it for talks or P-02 and publish via the release desk.
As TP-11 and TP-14 apply on P-02. As TP-09 open the same occurrence and approve
the second request for the last seat. Compare the two plans. Before handover,
withdraw to free capacity and check the other request stays pending. In another
run, assign TP-10 to P-02 and hand over the list. Check the confirmed place is
visible, the pending applicant is absent and withdrawal is frozen. The
practice exercise remains available separately.

**UC-23 product checks.** Exercise [B10](../../specs/0057-approval-based-sign-ups.md)
in each convention. Check edition enablement, format inheritance and an
occurrence override. Submit two applications in separate sessions. Check the
oldest appears first. Approve the later request under the published criteria.
Verify a single reservation, the decision actor and time, and no automatic
promotion of the earlier request after withdrawal. The prototype's suggested
response time is an example.

### Cross-screen regression

- Open a published time from the timetable or the speaker index, then open the room
  and return to the same occurrence. Check search, time range and a zero-result filter.
- Create a programme draft as an editor. Test an invalid duration, an overlapping slot,
  a corrected time, a private preview and a full release. Compare the public title,
  description and time before and after publication.
- Interrupt editing, change roles and return to the original form. A second editor
  saving the same title makes the first draft stale. Reload the newer value explicitly.
  Keep user-entered text unchanged when it matches an interface translation.
- Like P-02 from its detail and enable reminders. Publish the title and send notices.
  The calendar includes both P-02 and W-17. Removing and restoring the like does not
  silently restore the reminder. In MVP 1 an unliked W-17 disappears. A later guarantee
  keeps it in the plan even without a like.

## Regression and design cases

| Regression | Cases               | Check                                                                                                                     |
| ---------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| QA-01      | UC-07               | Exit order preview with the same authorised attendee selected.                                                            |
| QA-02      | UC-02, UC-12        | Count every guarantee once. Require explicit protection or settlement.                                                    |
| QA-03      | UC-03               | Keep focus after toggling a like. Escape preserves the sample. Confirmed reset clears it.                                 |
| QA-04      | UC-05, UC-13        | Navigation preserves the actor and rechecks every grant.                                                                  |
| QA-05      | UC-08, UC-09        | Finish online waiting at the room with a visible outcome.                                                                 |
| QA-06      | UC-12               | The holder sees 13:50 on the item and in the plan after free entry.                                                       |
| QA-07      | UC-06               | Show the contact recipient and confirm time separately for each speaker.                                                  |
| QA-08      | UC-04               | Recognise R-12 and clear only the reverted import change.                                                                 |
| QA-09      | UC-05, UC-10        | Preserve drafts across screens and languages. Never reveal one to another editor.                                         |
| QA-10      | UC-07–09            | Keep rapid operations usable and inline results clear of controls.                                                        |
| QA-11      | UC-11               | Read totals, minima, door places and individual reasons on a phone.                                                       |
| QA-12      | UC-01, UC-13        | A restricted editor can publish a permitted move alone. A two-block swap needs both grants.                               |
| QA-13      | UC-02, UC-16        | A remedy belongs to one draft. Editing the room or discarding the draft invalidates it.                                   |
| QA-14      | UC-07, UC-14        | A revoked delegate and a former holder lose authority for different reasons.                                              |
| QA-15      | UC-10, UC-19        | Revoking moderation or deleting an account cannot expose private text.                                                    |
| QA-16      | UC-10, UC-19        | Compare all three eligibility rules, two authors, a second occurrence and the exact local deadline after closure.         |
| QA-17      | UC-10, UC-19        | Keep moderation available after cancellation. Verify private feedback after interruption and the same slot after a pause. |
| QA-18      | UC-18               | Compare general and verified reports. Follow team routing, fallback, duplicate counts, replies and account history.       |
| QA-19      | UC-03, UC-18, UC-20 | Return focus to the filtered item. A blocking barrier invalidates the verdict and its download.                           |
| QA-20      | UC-01               | Move W-17 alone. ON-01 stays at 12:00 in the publication history and never appears in the change or notice.               |
| QA-21      | UC-06               | Reject empty or blank private notes. Save a real note once and keep it hidden from the candidate.                         |
| QA-22      | UC-07               | Verify T-B and the guardian. Book after preview. Only A02 controls the place after handover.                              |
| QA-23      | UC-09               | Queue T-A, T-C and T-D in pool two. Promote T-A. Only the acknowledged R-12 list supports offline admission.              |
| QA-24      | UC-12               | Check the deadline in the LIT-114 detail and its own plan row. Hide it from visitors and after expiry.                    |
| QA-25      | UC-13               | Add a contact, check it is hidden, then grant reading. TP-08 can reveal the address without export rights.                |
| QA-26      | UC-15               | Resubmit a correction and offer the role. Only acceptance unlocks contribution assessment.                                |
| QA-27      | UC-17               | Stay on A01 for both withdrawals. Only the one before 13:00 restores a token. Check the active count at 15:00.            |
| QA-28      | UC-18               | Compare a like alone with a reminder before publication. Verify the recipient and downloaded change after sending.        |
| QA-29      | UC-25               | From A select B. Check B on the route action, form and team copy. The separate room action still reports A.               |
| QA-30      | UC-01–28            | Check the selected convention at each step, in the recipient view and on return to Start.                                 |
| QA-31      | UC-21–23            | Select each rule manually from MVP 3. Check isolation across rules, stages, conventions and reset.                        |
| QA-32      | UC-04               | With six items and a limit of 1,000, import 994 then try one more. Compare unique IDs in the programme and TSV.           |
| QA-33      | UC-04–06            | At capacity edit a title. Refuse a new item, occurrence or accepted proposal. Reject a limit below current usage.         |
| QA-34      | UC-12, UC-26        | At Pyrkon require approval for this release. Check that the next release needs its own approval.                          |

Run each guided task from a fresh sample on desktop and mobile. Follow the prompts through
the role changes, perform each action, then check the result as its recipient. End the guide
and return to the scenario list. Advancing through instructions alone does not count as a pass.

## Translation into tests after spec acceptance

- **Unit.** Use table-driven Vitest tests next to the rule or component. Load English messages
  for component tests, render with the application's providers and assert by role and accessible
  name. Use injected time and deterministic input. Do not depend on prototype markup, actor labels
  or a random global clock.
- **Integration.** Create the API on the local stack with isolated tenant rows, exercise the
  actual authorisation and persistence paths, then clean up. Test both a different edition in the
  same tenant and a different tenant, and inspect persisted counts after concurrent actions.
- **E2E.** Start each case with fresh accounts and tenants from [the fixtures](../../../e2e/fixtures/index.ts).
  Use [UI helpers](../../../e2e/fixtures/ui.ts) for sign-in and notifications. Use separate browser
  contexts for independent people, web-first assertions for readiness and the mobile project
  for portal scenarios. Test Polish separately via the catalogue. Never write to the seed or a
  shared environment. The full-stack e2e suite and API tests run at separate times.
- Capture the agreed rule, spec section and case ID in each test name. Keep the table of examples
  as input. When the domain owner chooses another policy, replace the proposed expectation first.
