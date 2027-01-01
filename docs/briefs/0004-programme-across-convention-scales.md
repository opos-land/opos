# Programme across convention scales

- Revised 2027-01-01. The 2026-12-29 comparison covers [develop at 9bbffec4](https://github.com/opos-land/opos/blob/9bbffec430f11541d9a08b5a1a9437f6438d7f40/docs/PRODUCT.md) and the [draft prototype](https://github.com/opos-land/opos/pull/76).
- Non-binding working proposal for the programme, bookings, tickets and attendee registration domain owners
  and the team. No interviewed organisers or pilot commitments. The [staged delivery plan](#5-the-feature-matrix)
  in this brief requires team approval before it changes the product baseline.
  [ADR 0133](../adr/0133-hide-the-programme-in-the-portal-and-the-panel-until-it-is-rebuilt.md)
  keeps programme screens and grants hidden pending an accepted spec.
- Start with the [clickable pilot](0004-programme-across-convention-scales/prototype/index.html#/pilot/home),
  [test personas](0004-programme-across-convention-scales/personas.md#pilot-personas) and [use cases](0004-programme-across-convention-scales/use-cases.md).
  The [evidence](0004-programme-across-convention-scales/research.md#december-evidence) separates observed practices from proposals.
  The [baseline](0004-programme-across-convention-scales/develop-status.md) compares the design with the product.
- [Decision guide](#decision-guide) and [questions Q1–Q36](#13-open-questions) separate
  agreed decisions, working defaults and details for the domain owners.
  Sections 6 and 10 keep the November wireframes and observations for comparison.
  Where they differ, use sections 1–5, 7–8 and 13
  for the December pilot. [Earlier brief and trade-offs](https://github.com/opos-land/opos/blob/bf339434ea30a3b5b8e9ce19453d862b2581e17f/docs/briefs/0004-programme-across-convention-scales.md)

### Decision guide

All 83 questionnaire items are covered. The 29 agreed choices (A01–A10, B01–B08,
[C06](#programme-accessibility), C07–C11, E03, [F01](#registration-and-booking-access), [F03](#booking-access-and-delegation),
[G04](#capacity-shortfalls) and [H08](#allocation-ties)) take precedence. For the other
54 items, use the team's questionnaire response as the working default and the
[research](0004-programme-across-convention-scales/research.md#december-evidence) to fill gaps.

The [shared process for organisational problems](#413-organisational-problems) and
[sender privacy](#reporting-with-or-without-contact-details) are agreed separately
from the 83 questionnaire items.

The four differences raised for a separate decision are resolved in this brief. Working
defaults guide rehearsals. The [implementation plan](0004-programme-across-convention-scales/implementation-plan.md)
maps the owners' rules to 37 draft specifications. Their acceptance remains a separate
step before implementation. The [feature matrix](#5-the-feature-matrix) distinguishes
the agreed rules from convention settings and the evidence required before release.

The [combined scenarios](0004-programme-across-convention-scales/use-cases.md#combined-scenarios)
exercise how the decisions interact. The following choices are rehearsal assumptions
for the domain owners to review. They leave the staged delivery plan intact.

- A day change can use another valid ticket of the same attendee after explicit
  confirmation. A transfer of T-A passes the remaining balance once. T-A2 keeps
  A01's identity and grants no copy of that balance.
- The sample releases an ineligible game place immediately. The games close for
  submissions on 18 June 2027, with the minimum decision on 19 June at 21:00 in
  Europe/Warsaw. An explicitly opened round requires another opening for new input.
  A separate practice run replaces the active allocation and retains frozen evidence.
- Availability is advisory in the sample. Confirmed scheduling collisions and capacity
  violations remain blocking. [Reviews](0004-programme-across-convention-scales/prototype/index.html#/pilot/reviews)
  exercises all three [C08 levels](#rating-eligibility). The sample uses one-hour slots
  and an edition ending on 21 June 2027 at 18:00 in Europe/Warsaw. Its review clock
  starts on 19 June at 16:00 and runs independently of the sign-up and draw exercises.
- [Report a problem](0004-programme-across-convention-scales/prototype/index.html#/pilot/issues)
  uses a sample contact in MVP 1 and starts with the form enabled from MVP 2.
  TP-09 handles assigned reports. TP-15 covers those destinations and the main team.
  Escalation to the main team ends TP-09 access. An independent grant enables TP-09
  to reveal a synthetic address. Submitted addresses are discarded. Replies and retries
  stay in the local sample. After 30 submissions in one role the next one requires
  confirmation. These examples set no production permissions, retention or rate limits.
  Delivery, cross-device consistency, abuse prevention, assistive technology and readiness
  for a live pilot require separate validation.
- [Acceptance coverage](0004-programme-across-convention-scales/acceptance-coverage.md)
  maps 262 prototype scenarios to specific rows of the 37 draft specifications and
  identifies the remaining checks for each row.
- [Additional checks](../../e2e/programme/sync.spec.ts) run 30 examples for each of the
  seven conventions in both
  viewports. The [audit](0004-programme-across-convention-scales/consistency-audit.md)
  distinguishes clickable paths from the product acceptance cases. The second public
  copy reads a local publication, and an accelerated invitation is separate from the
  seven-day product deadline. The report clock advances independently of bookings.
  The guardian exercise uses fictional relationships, desk checks and a simulated source.
  Limit evidence is an explicit rehearsal input. Browser timing cannot establish capacity.

## 1. A concrete example: Dni Fantastyki from proposal to a live move

Rehearse the [G04 default](#capacity-shortfalls) on a sample edition. Workshop W-17 has
16 confirmed seats, four attendees waiting, a signed-in speaker and a like. P-02 has an
unrelated unpublished title. Times are local to the convention.

| Person           | Action                                             | Observable outcome                                                                                                           |
| ---------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Programme editor | Save a move from A at 14:00 to B at 14:30          | B holds 12. Show a shortfall of four, pause new bookings and promotions, preserve the 16 reservations and block publication. |
| Attendee         | Open the plan while the editor works               | Version 3 still says A at 14:00. Neither B nor the unpublished title appears.                                                |
| Editor           | Save C at 14:30, then publish the move alone       | C holds 20. Version 4 replaces version 3 in one operation. P-02 and pending title edits stay private.                        |
| Speaker          | Review and confirm the revised slot                | The team sees confirmation for this version. A fresh move invalidates that confirmation.                                     |
| Attendee         | Check the old link and remove the like             | The same item shows the old and new slot, access information and an unchanged booking.                                       |
| Room desk        | Check the current version and replace the old sign | The public destination and the door copy agree. No contacts or list of likes appear.                                         |

## 2. Goal and the four conventions

**Business decision A03 · Option E · Four equally required reference cases (Q2).**
Validate each stage against all four models using the capabilities available at that stage.
Nordcon tests ease of setup, Fantasmagoria tests
different entry methods within one edition, Dni Fantastyki tests the full editorial workflow
and Pyrkon tests scale and admission rules. Use the Dni Fantastyki example in section 1 to
start the walkthrough. Record results for each model separately.

Ask where the programme comes from, who publishes changes and who allocates each item's seats.
Pick only the tools that answer these questions. A small event can run several calls. A large
event may already have its own booking system.

| Rehearsal           | First task to try                                                                            | What remains to verify                                            |
| ------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Nordcon             | Enter a talk manually and link separate calls for talks and RPGs                             | Which items need reservations and how late changes reach the room |
| Fantasmagoria       | Explain a room QR form and a cosplay reservation at accreditation                            | Who promotes the reserve and whether confirmation expires         |
| Dni Fantastyki      | Import the schedule twice, publish one move, check partner copies                            | Which channel is authoritative and who updates each copy          |
| Pyrkon              | Preserve a door pool, test ticket quotas, check a late arrival                               | Exact rounding, transfer, cut-off and token restoration by event  |
| Additional controls | Try the active limit at Bazyliszek, Copernicon's phased queue and 3k6's delayed confirmation | Whether the pilot needs any of these rules inside OPOS            |

## 3. Glossary of new terms

Use the [product glossary](https://github.com/opos-land/opos/blob/9bbffec430f11541d9a08b5a1a9437f6438d7f40/docs/PRODUCT.md#L66-L69). A proposal is an idea awaiting a decision. A candidate
offers to join a team-created item. Each occurrence of an activity is a separate
[programme item](#repeat-occurrences-and-moves), even when the title and description match.
A release is the public snapshot. A seat is held only by a confirmed booking or a timed offer
if an edition explicitly adopts that policy. A conditional booking carries no guaranteed
seat. A waiting list entry holds a position in the queue. An entry instruction describes
how to attend.

## 4. The model

### 4.1 Switches

Start with an imported schedule, corrections and publication. Enable intake, casting,
booking and room operations independently. Never infer them from attendance figures.

**B11 · Inherited entry rules.** Before sign-ups open, show which items inherit the
changed edition or format default. Apply it to those items on confirmation. Preserve
explicit overrides and items with open sign-ups. An active item needs its own
impact review before a change of method.

Evaluate inheritance for each occurrence separately. Keep its capacity, deadline and
method together once it has bookings or a published result. An open item does not
prevent another talk from inheriting new defaults. Store the provider, responsible
team and opening time against the item that uses external sign-up.

**G05 · Existing bookings.** Show the affected reservations, waiting list and token balances
before confirmation. When LIT-114 switches to free entry, stop accepting reservations,
close the waiting list and notify those waiting. Keep existing holders' priority until
their original 13:50 deadline. Show the same promise on the item and in the plan. New
visitors see free entry. Changing method alone never refunds a token. If a guarantee
would be lost, require an explicit settlement decision. Count each active reservation
once in both panel and portal. The pool must cover every guaranteed place at publication.
Apply [G04](#capacity-shortfalls) to a move that would leave a shortfall.

### 4.2 Seat ladder and allocation method

**Business decision A08 · Option D · Entry settings by edition, format and item (Q13).**
Each programme item has one active entry method. The default is **no sign-up**. Attendees
can queue at the room subject to capacity. The convention's admission rules still apply.

1. The edition enables a subset of the six methods below and sets its defaults.
2. A format inherits the edition defaults and can override the method and its parameters.
3. An item inherits the format settings. An authorised org can override them for that item.
   Both format and item overrides must use a method enabled for the edition.

Token cost, limits, seat pools and opening times are parameters of the chosen method.
Changing an edition or format default leaves explicit overrides and open sign-ups intact.
Changing an active method requires the [impact review](#41-switches), including a decision
on existing reservations and the waiting list.

| Choice               | What the attendee sees                                               | Seat authority                                    |
| -------------------- | -------------------------------------------------------------------- | ------------------------------------------------- |
| No sign-up           | Where to queue and whether the room is full                          | Room desk                                         |
| External             | Provider, opening time, link or on-site instruction                  | Partner. A click is no evidence of a place.       |
| First come           | Open, full, waiting, confirmed or closed                             | One ordered queue until handover                  |
| Coordinator approval | Published criteria, application window, pending request and decision | Assigned coordinator under the published criteria |
| Lottery              | Entry period, result time and consequences of declining              | Frozen eligible entries and a recorded draw       |
| Ranked list          | Ordered choices, conflicts, result and a reason if missed            | One recorded run on frozen input                  |

From MVP 3 [B10](../specs/0057-approval-based-sign-ups.md) adds coordinator approval
as a separate method under [0225](../adr/0225-treat-coordinator-approval-as-a-separate-entry-method.md).
Show pending requests oldest first. The assigned coordinator may decide them in
any order against the published criteria. An application gives no seat, queue
priority or debit. Only approval after rechecking eligibility and capacity creates
a reservation. Record the decision, coordinator and time. A withdrawal or refusal
allows a new request while applications remain open.

#### Capacity shortfalls

**Business decision G04 · Option D · Configurable policy, option A at launch (Q6, Q16).**
When a proposed move leaves too few places, show the shortfall, pause new bookings and
promotions, and preserve the waiting list separately. The [publication checks](#publication-checks)
apply to every release, including urgent corrections.

Check the destination against the capacity in the proposed release. An urgent move
can use the published capacity while an unrelated room edit remains private. Check
that edit again when publishing it. A room with 12 places cannot take 16 guarantees,
even when two different editors prepared the changes.

- **MVP 3 and the default thereafter (A).** Protect every confirmed place. Block the move
  until the organiser finds a suitable room, arranges another session with the affected
  attendees' agreement or obtains enough voluntary withdrawals. If the item cannot run,
  publish an explicit cancellation. A move alone never revokes a booking.
- **Full platform (D).** Before sign-ups open, the organiser publishes the permitted
  remedies for a shortfall. In addition to protection and voluntary withdrawals, the
  policy may allow a draw to reduce confirmations with compensation, or overbooking
  under stated conditions. No exception can be added retroactively. Keep guaranteed
  places, conditional bookings and waiting positions distinct. Identify the affected
  attendees and show their resulting status before applying a remedy.

Every exception requires explicit permission, a reason, a recorded decision and notice
to affected attendees. Anyone who loses a place in a draw receives the announced
compensation, such as restoration of the tokens spent. Overbooking allows only
conditional places beyond the guaranteed capacity. The [room operator](#room-handover-and-admission)
must always respect the room's physical capacity, including companions.

#### Seat pools and waiting lists

**G01, G02, G03 · First come, first served from MVP 3.** Publish opening times and
whole-seat counts for each pool, including places reserved for the door. Start with one
queue and a stated door allocation. R-12 tests a second configuration with five early
places, five later and two at the door. These are rehearsal numbers. Ranked choices use
a [separate allocation method](#ranked-choices-and-draws).

Order valid requests by receipt. Confirm only one seat per attendee and occurrence. A
retry returns the same result. Reject overlapping confirmed bookings. Waiting is a separate
status and uses no active allowance until promotion. R-12 has no early waiting list. In
the second phase automatically promote the first still eligible attendee until handover.
Recheck the entitlement, remaining allowance and schedule before promotion. Notify the
attendee of the result. A disputed claim goes to the coordinator.

#### Room handover and admission

**G06, G07, G08 · One list for the shift.** The head designates the person responsible
for room operations. Within that scope the programme coordinator assigns an operator to a
room, time and set of items. Only the assigned operator marks a room full or reopens it.
Verify reports from visitors. The attendee sees their own status, the speaker gets a
count by default and the operator sees only the code or number, status and queue position
for the assigned item. The help desk verifies a lost code.

At the announced handover time, freeze online changes. One assigned operator acknowledges
one numbered copy of the reservations and waiting list. During a network outage, use the
acknowledged copy manually. Without confirmed handover, hold disputed places and contact
the coordinator. Check a reservation in once against its existing seat. Convention ticket
scanning remains separate. Reconcile manual admissions before reopening online changes.

A handover freezes the order of the list. The ticket operator can still verify a
payment or correct an eligible day for a person awaiting admission. Hold the disputed
place and recheck the same person. Record absence only for someone actually absent.
The R-12 shift alone gives no authority to replace the W-17 sign.

**G09 · Arrival deadline.** The organiser sets the deadline per item and shows it on the
confirmation. Before it, the R-12 rehearsal calls waiting attendees in order after handover.
A waiting attendee who is absent consumes no seat. After the deadline, mark unused
guarantees as lapsed and admit only from the physical queue. Online waiting status gives
no priority after that point. Stop at capacity and show the outcome to the attendee.
For UC-09, rehearse the prototype's queue exercise before the deadline and check the
physical queue separately after it.

**G10 · Companions.** Count everyone present against room capacity. A permitted support
person accompanying an attendee without a separate booking still occupies room space.
A second player place, kit or autograph needs its own entitlement.

#### Ranked choices and draws

**F11, H01, H02, H03 · MVP 4.** For advance sign-ups to competing games, prefer an
ordered list submitted before a published cutoff. Use a simple draw for a single item.
An authorised coordinator sets the method, window, limit on distinct choices and maximum
awards per attendee for the edition before opening. Compare methods on trial lists first.
Freeze the rules and all valid, eligible submissions at closing regardless of purchase
channel. Later arrivals can use released seats or the announced on-site pool. Keep a
walk-in route within available capacity. Never rerun a draw to include a late arrival.

**H04, H05, H06, H07 · Allocation.** Start with individual lists and binding choices
only. Omit extra-interest choices. Joint applications are deferred. Give speakers the
same chances as everyone else and exclude times when they present. Respect capacities,
personal limits and time conflicts. In order, maximise distinct attendees with a game,
then originally submitted first choices, then occupied places. Removing an ineligible
choice never promotes a lower rank to first. Compare whole time intervals, including
partial overlaps. Only if all three totals are equal apply
[H08](#allocation-ties).

**H09, H10 · Results.** Each player sees their list, result and the reason for every
missed choice. The coordinator sees occupancy, distinct recipients, first choices, empty
places and shortfalls against minima. Inspect an individual list only when authorised
to handle a case. Agree the minimum and decision time with the speaker. If a game falls
short, mark it conditional and recruit more players, including walk-ins. By the deadline,
confirm it or cancel, restore the allowance and offer available alternatives.

Keep the frozen calculation reproducible. Recheck each active place on the day of
its game when a ticket changes. A return affects only that game and can promote only
an eligible replacement. Exclude a cancelled game from later rounds of the edition.
A dispute handler selects one list under the applicable grant during roster retention.
Closing the edition ends allocation and leaves the authorised replay read-only.

The [allocation experiment](0004-programme-across-convention-scales/research.md#allocation-experiment)
filled 23 places for 20 to 23 distinct players across the simulated runs. Compare matching
with rotating rounds on the same eligible choices. UC-11 runs with extras are comparison
data only. Use the run without extras as the baseline for H05.

#### Allocation ties

**Business decision H08 · Option E · Edition-wide priority at launch, option B (Q36).**
Apply the announced tie-breaker only after the [H04 objectives](#ranked-choices-and-draws).
Priority belongs to the [attendee in the edition](#registration-and-booking-access).
It never overrides eligibility, personal limits, time conflicts or capacity.

- **MVP 4 (B).** An eligible attendee who entered a draw and received no place has
  priority in later ties in the same edition. Further unsuccessful draws do not add
  extra weight. Winning a place resets priority. No priority carries across editions
  or conventions. Resolve any remaining tie with a reproducible random draw.
- **Full platform (D).** Keep B as the default. Before opening, let the organiser
  choose a random tie-breaker, priority within the current allocation, priority across
  draws in the edition or a points system. Support separate policies by activity category
  and configurable resets after a win. Let organisers simulate policies on the same
  inputs before choosing one. Simulations leave live results and priority history intact.
  For a separate category, read, accumulate and reset priority only in that category.
  Keep the original ranks, exclusions and priority scope with each frozen result.

Keep a history of each draw with the frozen inputs, applicable rules, prior priority,
random draw order, result and coordinator approval. Replaying a result must reproduce it
without awarding places or changing priority again. Handle returns through the waiting
list. Document corrections to errors and notify affected attendees.

### 4.3 Building spectrum

**D01, D02, D03 · Calls from MVP 2.** MVP 1 takes the programme from an import and
allows editorial corrections. Test self-submission first, then applications for a role
in a team item. Check external forms and manual entry alongside them. OPOS provides a
common form with title, description, duration, language, cast, availability and equipment.
The edition adds questions per format. Collect minimum and maximum player counts,
experience and content warnings for RPGs, materials and setup time for workshops.
OPOS supplies platform notices and the organiser supplies edition terms. Agree
responsibility, wording and versions with the legal reviewer before the call opens.

**D04, D05, D06, D07 · Applications.** A candidate selects a topic and role, explains
their interest and supplies availability. No ranking is required. Collect contacts
for the specific proposal only. Keep no private expert directory. After submission,
the applicant requests corrections or withdrawal through the team. An authorised
reviewer can accept, decline or request changes without a mandatory committee or scoring sequence.
Refer a decision on one's own application to another authorised person. Keep other
assessors' private notes hidden from the candidate. A coordinator issues invitations.

Use the intersection of cast availability. Separate stage time, room occupancy including
changeover, and discount credit. Apply the [publication checks](#publication-checks) as
scheduling data becomes available.

#### Shared locations

**Business decision B05 · Option D · From imported room names to shared locations (Q4, Q28).**

- **MVP 1.** Import or enter the building and room names as text for each on-site programme
  item. Show both together in the public programme and personal schedule. Floor, directions
  and accessibility information are optional. No room directory is required.
- **MVP 2.** The organiser maintains a directory of buildings and rooms for the edition.
  Link existing items to rooms without changing item IDs. Store capacity and equipment for
  scheduling. Show attendees the building, room, floor, directions and accessibility
  information. Indicate when accessibility information is missing.
- **Full platform.** The organiser defines each location once per edition. The programme,
  exhibitor booths, accreditation, food services, information desks, volunteer teams and
  the interactive convention map use the same locations. Offer directions on the map,
  including routes for attendees with limited mobility. Keep written directions available.

Publishing a room change updates the location and its directions together in the programme
and personal schedule. Remove outdated directions and accessibility details even if the new
room has no equivalent information.

### 4.4 Item identity and code

#### Programme source

**Business decision A05 · Option E · One source per edition, default A (Q7, Q23).**
Each edition has one authoritative source for programme content at a time. The organiser
chooses the model when setting up the edition.

- **A · OPOS (default).** Editors work in OPOS. Imports propose changes for review.
- **B · Spreadsheet until first publication.** The organiser confirms the handover to OPOS
  when publishing the first release. Later imports follow model A.
- **C · Spreadsheet throughout the edition.** Editors maintain the schedule in the spreadsheet
  and import revisions into OPOS.
- **D · External system.** The partner maintains the schedule. OPOS receives revisions through
  an agreed integration. Likes, reviews and bookings can still run in OPOS.

The organiser can change the source after reviewing the impact and confirming the handover.
An import never automatically deletes programme items, likes or bookings. Neither an import
nor a source change publishes a draft. The [release rules](#46-programme-release) apply
to every model. The source of programme content is independent of who allocates seats.

#### Partners and public copies

**B09, B10 · Partner items and distribution.** An edition editor enters the partner's
item, identifies the booking provider and records who is responsible for updates. The
partner submits corrections for confirmation. This gives no general panel access.
Respect the edition's source and publication rules. Supply apps and printers with a
numbered, timestamped public release, its differences and cancellations. Assign someone
to confirm each external copy was updated. The convention handles booklet layout.
The [Dni Fantastyki example](0004-programme-across-convention-scales/research.md#december-evidence)
is the rehearsal for keeping a spreadsheet and multiple public channels aligned.

#### Repeat occurrences and moves

**Business decision B02 · Option A · Independent programme items (Q4, Q7).**
An org can duplicate an item to schedule another run. Each copy has its own ID, public link,
title, description, time, room, speakers and capacity. It starts with no bookings, waiting
list entries, likes or reviews. Each run counts separately towards the edition's item limit.
There is no shared series. Editing or cancelling one run leaves the others unchanged.

From MVP 1 an editor can create a draft with a trimmed title of 3–200 characters
and a description of up to 5,000. Specify the end date for overnight runs. Preserve
a representable zero or reversed interval for correction and block its publication.
An increase above 1,000 items or ten speakers per item needs recorded evidence for
that convention, dimension and level. The 5,000 and 50 trials are separate experiments.

Moving an existing item to another time or room keeps its ID, link, likes and bookings.
The [capacity checks](#41-switches) and [speaker confirmations](#45-programme-person) still
apply. For example, adding a Sunday workshop creates a new item. Moving Saturday's workshop
to Sunday updates the existing item.

#### Item identity across imports

**Business decision B03 · Option D · Hybrid import matching from MVP 1 (Q7).**
Return stable OPOS item IDs with the first export. A human-facing code may be assigned later.
Apply the same matching rules to repeat imports and source handovers within a tenant and edition.

1. Match the row to its OPOS item ID in the current edition.
2. If the row has no OPOS ID, use a known external ID from the same tenant, edition and source.
3. If the IDs point to different items, leave both unchanged until an editor resolves the
   conflict. An external ID cannot override an invalid or out-of-scope OPOS ID.
4. Without a reliable match, suggest candidates using the title, time, description and speakers.
   The editor confirms a match or creates a new item. Similarity and row position never
   authorise an automatic match.

Matching identifies the [individual run](#repeat-occurrences-and-moves). Its public link,
likes, reviews and bookings stay with it. Replaying an unchanged file creates no extra items.
Never silently drop a cancellation or cast assignment.

The pilot takes tab-separated ID and title columns. An optional third column holds the
source ID. The fourth can carry W-17's original time to rehearse a stale import.
For the move comparison, leave the time empty and put the destination room code
in column five for W-17 or P-02. Applying the import proposes a room move.
Review its dependency on the other occurrence before releasing the pair.
Source 1 in A/E1 covers W-17, P-02, L-09 and R-12. Reverting an imported title to its published
value clears the title change alone. Keep unrelated pending work and manual conflicts intact.

#### Import conflicts and missing rows

**Business decision B04 · Option D · Skip conflicting rows first, then resolve by field (Q7).**
An item missing from a file may belong to a block outside the export. List it for review
and leave it unchanged. An omission never cancels or deletes an item. Imports and conflict
resolutions update the draft only. [Publication](#46-programme-release) is a separate action.

- **MVP 1.** Stage safe updates. If new rows exceed the remaining allowance, begin with
  none selected. Allow updates alone, explicit individual choices or a deliberate first
  batch in file order. Recheck capacity and offer a download of deferred rows. Skip a row when its
  identifiers conflict or it would overwrite a newer edit in OPOS. Preserve both versions
  for manual review. Report skipped rows and their conflicts separately from missing items.
- **Full platform.** Once the [item is identified](#item-identity-across-imports), let an
  editor compare the OPOS and imported values side by side, choose the value for each
  conflicting field and keep unrelated edits. Support resolving multiple conflicts in bulk.

Under [P2](../specs/0037-programme-import-and-reconciliation.md) a preview expires after
24 hours or earlier on replacement or successful application. After application keep
deferred rows available for 24 hours and the receipt and redacted report for 30 days.
Retrying never restarts either period.

### 4.5 Programme person

**Business decision A06 · Option E · Two paths in MVP 2, optional account linking later (Q5, Q29).**
The brief follows [issue 44](https://github.com/opos-land/opos/issues/44),
[issue 45](https://github.com/opos-land/opos/issues/45) and [issue 46](https://github.com/opos-land/opos/issues/46).

- **Self-submission.** A signed-in speaker explicitly shares a contact with the organisers
  of this edition. The submission belongs to that account. Once accepted, the speaker can
  access their own items and read the reviews of those items. Use the account's
  optional public name, falling back to Anon. Show the contact, recipient and any known
  time and room before applying. A linked co-speaker can confirm their own slot separately.
- **Manual entry.** An org enters a display name and optionally a contact for this edition.
  Saving the entry never looks up an account or sends an invitation. Duplicate names and
  matching emails never trigger a merge. An unlinked entry grants no access to My items,
  slot confirmation or speaker-only comments. A coordinator can record a conversation
  separately. In MVP 2 the two paths stay independent.
- **Optional linking on the full platform.** An authorised coordinator can invite a speaker
  to link one appearance in one edition. The entry can remain unlinked. Only acceptance
  from a verified account grants access to that appearance in My items. The speaker then
  confirms the slot separately. Linking leaves other appearances and duplicate entries
  untouched and grants no automatic access to earlier private comments or ratings.

**D08, D09, D12 · Participation and readiness.** Only a coordinator sends invitations.
A co-speaker gains rights by accepting the specific role with a verified account.
Invitations can be declined or expire. Refer unanswered invitations to the coordinator.
An invitation and a request for corrections each start a separate seven-day period by
default. Show the effective deadline and time zone. The coordinator can change the
individual deadline. Closing intake leaves an outstanding correction open strictly
until its own deadline. A new deadline can permit resubmission without reopening intake.
The coordinator records readiness for the cast as a whole for publication. Keep the
individual replies and any confirmations received by phone distinct. A collective
confirmation cannot accept a role or link an account for someone else. A slot change
invalidates previous slot confirmations and requires renewed coordination. Publishing
a name correction leaves them intact.

Show the speaker the topic, role and current slot before asking for a reply. Check
the cast limit on offer and acceptance. A pending correction pauses acceptance until
the coordinator keeps the invitation or asks for a revision. A cancelled occurrence
accepts no time confirmation. Surface availability conflicts at publication and reply.

**E01, E02 · Names and editing.** Start with the manual display name or the account's
public name alone. Omit profile links, photos and automatic biographies. Use the
platform fallback “Anon” when the public name is missing. An edition editor may add and
edit manual entries by default. With scoped grants require cast management for the
relevant block. [Contact access](#410-personal-data) remains separate.

**D10, D11 · Speaker discounts.** Keep contribution assessment, code distribution and
cases involving an already paid ticket manual at launch. A room booking or speaker
confirmation triggers no discount or order adjustment. For later automation the programme
owner defines contribution rules with the organiser and the tickets owner controls
issuing and redeeming codes.

### 4.6 Programme release

**Business decision A04 · Option E · Staged programme publication (Q6).**
Saving a draft or previewing the edition leaves the last published version visible to attendees.
Every publication creates a complete, numbered version. Show the differences and their impact,
check permissions and validate against the latest public version before publishing. Resolve
stale edits first. All public OPOS views switch together. Keep the release history, including
previous times and rooms, timestamps and cancellations.

**MVP 1.** The normal action publishes the entire draft. Once a public version exists, an
editor can use "Save and publish" for an urgent room or time change or cancellation of one
published item. Apply only that correction to the latest public version. Keep unrelated draft
edits private and pending, including edits to the same item's title or cast. The shortcut
uses the same preview and checks as a full release.

If the correction requires another item to move, block the shortcut and leave the public
version unchanged. For example, a room swap must wait until both moves can be published
together in a consistent full release. Compare saved manual and applied import moves
against the latest public locations and intervals across blocks. Show possible links,
allow manual linking or marking moves independent, and invalidate an affected review
when its slot changes. A suggestion alone is a warning. A confirmed set must stay together.

The editor's unsaved room fields and slot selection belong to that editor. Only
saved changes can enter the shared draft. Recheck scheduling authority for a day
change through bookings and for a staged repeat time, including selective releases.
An export retains each published identifier. A reserved ID may identify an existing
row without allowing the import to create an unrelated item under that ID.

**Full platform.** Editors can also select individual changes, groups of changes or a whole
programme block. OPOS detects dependencies across items and blocks and requires all related
changes to be published together. A room swap can then ship without the rest of the draft.

#### Concurrent editing

**Business decision B07 · Option E · Concurrent editing with optional locks in later stages (Q6).**

- **MVP 1.** Editors can work in parallel. A stale save cannot overwrite a newer edit.
  Show both versions and let the editor reconcile the conflict without losing unrelated
  changes. [Imports](#import-conflicts-and-missing-rows) skip and report conflicting rows.
  Recheck the affected changes before publication. Publish dependent moves together and
  issue any later correction as a new release, preserving unrelated changes.
- **MVP 2.** Show who is editing the schedule. An editor can temporarily lock a room in
  the [room directory](#shared-locations) while scheduling it. Other editors can view
  that room and work on other rooms. A lock expires after five idle minutes. Warn with
  one minute left. Editing the locked schedule or an explicit renewal restarts the
  period. Browsing and polling do not renew it. Retain unsaved input for comparison.
- **Full platform.** Support real-time collaboration and allow an editor to lock a time
  range within a room. Other editors can change the same room outside that interval.
  Editors can refer an unresolved conflict to a coordinator.

At every stage, apply the same [publication checks](#publication-checks) to urgent and
ordinary releases. A lock grants no additional [permissions](#411-roles). After a lock
expires, a returning editor still has to reconcile any intervening changes.

#### Publication checks

**Business decision B06 · Option E · Staged validation, default B (Q4).**
Editors can save a draft with unresolved scheduling conflicts. Before a full release,
an urgent correction or a selective release, check the resulting schedule against the
latest public version. A blocking error prevents publication. A warning lets the editor
proceed. Unrelated draft changes stay outside the checks for a partial release.

- **MVP 1.** Block impossible times, including an end before the start. Flag overlapping
  items with matching or similar speaker or room names for manual review. Text alone
  cannot establish that two names refer to the same person or exclusive room.
- **MVP 2.** Automatically block overlapping assignments for the same confirmed speaker
  or the same exclusive room. Include mandatory changeover time in exclusive occupancy.
  Parallel uses of a shared room are possible. Warn about uncertain identity, missing or
  unverified equipment, short transfers, three consecutive appearances and insufficient
  preparation time outside a mandatory occupancy window.
- **MVP 3.** Block a move that leaves confirmed bookings without places. Preserve the
  bookings while the editor [resolves the shortfall](#capacity-shortfalls).
- **Full platform.** Keep these defaults. For configurable rules, the organiser can ignore
  a finding, show a warning, require a reason before proceeding or block publication.
  Keep a history of accepted exceptions and their reasons. General warning settings
  cannot waive data integrity, physical capacity or the agreed G04 policy. Only a
  remedy announced before sign-ups can change a guarantee.

### 4.7 Field visibility

| Field                                 | Public                               | Speaker                        | Org in the same edition                          |
| ------------------------------------- | ------------------------------------ | ------------------------------ | ------------------------------------------------ |
| Published time, access, public name   | Yes                                  | Yes                            | Yes                                              |
| Contact                               | No                                   | Own submission                 | Assigned coordinator or explicit E03 grant       |
| Proposal assessment and private notes | No                                   | No                             | Assigned assessors and decision makers only      |
| Like                                  | Count only                           | Count only                     | Count only                                       |
| Review identity                       | Only with public content, if named   | Public name or anonymous       | Same, where authorised                           |
| Comment marked for speakers           | No                                   | Linked speaker, subject to A06 | No implicit access                               |
| Booking                               | Authorised attendee or delegate only | Count by default               | Assigned room operator or authorised coordinator |

#### Attendee reviews

**Business decision C07–C11 · Option D with option A at launch (Q12).**

- **MVP 1.** Liking an item adds it to the attendee's personal schedule. There are no
  ratings, averages or text comments. A like expresses interest and never counts as a rating.
- **MVP 2.** Introduce private ratings from 1 to 5. Keep individual ratings and averages out
  of public views and exports. Text comments remain unavailable at this stage.
- **MVP 3.** Keep ratings private. Organisers can require verified participation in the
  edition or confirmed attendance at the programme item under [C08](#rating-eligibility).
- **Full platform.** Organisers configure reviews per edition. Likes and ratings are enabled
  by default. Public averages, comments for speakers and public comments are three separate
  options, all off by default. Authors can remain anonymous independently of the audience
  they choose for a comment. A private comment never becomes public through an edition setting.

An edition can enable public comments only once moderation is available and the organiser
has assigned a team to handle reports. The [privacy rules](#410-personal-data) apply at every
stage. The prototype starts with comments off. Enable them in Reviews for the full-platform exercise.

At first save only the author and the occurrence's currently linked speakers
can read a private score. With no linked speaker the author alone can read it.
Removing a speaker or unlinking the account ends access immediately. A replacement,
new link or returning speaker gains no past scores automatically. Only the author
can explicitly extend access to current speakers while the rating window is open.
Editing stars leaves the audience unchanged. See [S5](../specs/0046-private-programme-ratings.md#changes-to-the-cast).

Private text has its own audience. Adding a reader to one audience never adds them
to the other. Relinking an appearance creates a new association for both grants.
A rating change preserves hidden text and its audience. Keep each reported version
available to its assigned moderator and, after referral, to the platform admin until
resolution under the applicable retention rules. A replacement comment starts its
own moderation cycle. Closing the edition leaves the reporting path available.

#### Rating eligibility

**Business decision C08 · Option 4 · Three eligibility levels (Q12).**
Where ratings are enabled, a signed-in user who meets the applicable requirement can
submit and edit one rating per [occurrence](#repeat-occurrences-and-moves) during its
[rating window](#rating-window). The same user can rate a second run of the workshop
independently. Choosing anonymity leaves both the eligibility requirement and the
limit unchanged.

| Level                | Requirement for the signed-in user                                    | First stage |
| -------------------- | --------------------------------------------------------------------- | ----------- |
| Open (default)       | The OPOS account is sufficient.                                       | MVP 2       |
| Edition participant  | The convention has verified the user's participation in this edition. | MVP 3       |
| Confirmed attendance | Staff have recorded the user's admission to this occurrence.          | MVP 3       |

From MVP 3, the organiser can set an edition default and override it for an individual
programme item. On the full platform, a format inherits the edition default and can
override it. An explicit item rule takes precedence over both.

Offer a stricter level only where the convention can verify it. Require confirmed
attendance only where staff can record every eligible attendee's admission, including
people admitted from the [physical queue](#room-handover-and-admission). A like, a
booking and verified participation in the edition are each insufficient to establish
attendance at a particular occurrence. A walk-in with recorded admission qualifies on
the same terms as an admitted booking holder.

#### Rating window

**Option 4 · Opening and closing ratings (Q12, Q35).**
In MVP 2 and MVP 3, ratings open automatically at the scheduled end of each occurrence
in the [latest published programme](#46-programme-release). Publishing a time change
moves that occurrence's opening time. A draft has no effect. No speaker or room operator
needs to confirm that the item has ended.

All occurrences share a deadline by default. Allow [eligible users](#rating-eligibility)
to submit or edit a rating through the seventh calendar day after the edition ends,
in the convention's time zone. The window closes at midnight at the start of the eighth
day. Closing the edition or ending sign-ups does not shorten the window.

On the full platform, the organiser sets the edition defaults. A format can override
them and a programme item can override its format.

| Setting | Default                                       | Other choices                                                                                                   |
| ------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Opening | Scheduled end of the occurrence               | Scheduled start of the occurrence                                                                               |
| Closing | End of the seventh day after the edition ends | At the end of the edition, 24 hours later, at the end of day 3, 14 or 30 after the edition, or on a custom date |

After the deadline, users can no longer submit or edit ratings. Existing reviews remain
available to their permitted readers, including speakers, under the
[visibility](#47-field-visibility) and [retention](#exports-and-retention) rules.
Reporting and moderation remain available. The [outcome of the occurrence](#reviews-after-cancellation-or-interruption)
can further restrict ratings and comments.

#### Reviews after cancellation or interruption

**Option 4 · Review each occurrence according to its outcome (Q12).**
Apply the following rules to the affected [occurrence](#repeat-occurrences-and-moves)
only. Keep the [rating window](#rating-window), [eligibility checks](#rating-eligibility)
and edition settings wherever the outcome permits a review.

| Outcome                                                                       | What the author can do                                               | What happens to the review                                                                                                                    |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Completed, including an early finish after delivering the full programme item | Rate and comment as usual                                            | Apply the usual audience and publication settings.                                                                                            |
| Cancelled before it began, even if announced late                             | No new ratings, comments or edits                                    | Remove earlier reviews from public view and exclude them from statistics. Cancellation alone never deletes them.                              |
| Interrupted and left incomplete                                               | Give a private 1–5 rating and, where enabled, a speaker-only comment | Tell speakers the item was interrupted. Exclude its reviews from public views, averages, rankings and quality statistics for completed items. |
| Temporarily paused                                                            | Wait until the item resumes and finishes                             | Use the final outcome for the same occurrence.                                                                                                |
| Rescheduled                                                                   | Rate after the item takes place                                      | Use the updated published schedule and keep one review per author for that occurrence.                                                        |

An [authorised org](#411-roles) records an interruption and its reason. Keep the change,
who made it, when and why in the history. Reasons include equipment failure, loss of a
room, health or safety concerns, a speaker's decision and other organisational problems.
The outcome depends on whether the programme item was completed, with no minimum
percentage of its scheduled duration.

Apply the outcome to existing reviews as well as new submissions. Preserve each author's
privacy choices, outstanding moderation reports and the applicable deletion and retention
rules. [Reporting an organisational problem](#413-organisational-problems) is independent
of reviewing the item, including when the item was cancelled.

- **MVP 1.** Publish cancellations and schedule changes. Ratings remain unavailable.
- **MVP 2.** Distinguish completed, cancelled and interrupted items for private ratings.
- **MVP 3.** Apply C08 using the relevant edition and admission records. A booking alone
  still cannot establish attendance.
- **Full platform.** Support temporary pauses, comments, separate statistics and
  the shared reporting process across modules.

The reviews domain owner must approve these review rules in the spec before implementation.
See [UC-10](0004-programme-across-convention-scales/use-cases.md#uc-10--review-privacy-matrix)
and [UC-19](0004-programme-across-convention-scales/use-cases.md#uc-19--separate-cancellation-deletion-and-retention).

### 4.8 Notifications

**Business decision B08 · Option D · Public changes and cancellations (Q6, Q17, Q35).**

- **MVP 1.** Through the end of the edition, mark changed items in the programme list
  and show the current slot there. Keep the original link. Item details show the previous
  and current times and rooms, changes to access and the time of the last published change.
  Show changes in the personal schedule and in an edition-wide list of changes.
  A cancelled item keeps its identity, history and link. Mark it as cancelled in the
  attendee's plan and change list. Its page offers no new booking. From MVP 2, apply the
  [review rules for cancellations](#reviews-after-cancellation-or-interruption).
- **Full platform.** Let attendees filter changes since their last visit and inspect each
  item's published history. The organiser can make an archive of public releases available
  after the edition. The [release history](#46-programme-release) kept for editors does
  not automatically become public.

Deletion is a separate administrative action. Apply existing deletion rules to reviews
and settle the effects on other linked data separately.

**C01, C02 · Finding an item.** Open a public list by day and time. Filter by location,
topic, language and entry method. Show the convention time and time zone for all items,
including online ones. The item language is independent of the convention's one content
language and the viewer's interface language. A signed-in attendee's likes form their
personal schedule. Flag overlaps without removing likes. Show confirmed places separately
when bookings are available.

Keep plan filters through item links. Check conflicts across all planned occurrences.
Allow withdrawal of existing likes after cancellation or edition end. Explain that
removal is final, ask for confirmation and refuse new likes on both list and detail.
While visible, check the release version every five minutes before the edition
and every 30 seconds during it. Stop polling at the end. Recheck on return or
reconnection and on request. Keep the last known version marked stale on failure.
Include confirmed places in the calendar independently of likes. Show the previous
and current day, time and room for the affected occurrence, including repeats.
Derive the public table, offline copy and downloaded changes from the same release.
A changed route affects all relevant items in that room, even without a time change.

**C03, C04 · Notification recipients.** Once the relevant workflows are live, send published
time, location, route and cancellation changes to the cast and confirmed attendees. A like
alone requires a separate reminder choice. On the item and plan offer off by default,
portal only or portal plus email. Send once per qualifying occurrence and release.
Recheck uninterrupted consent for each channel through dispatch. Turning off email
keeps the portal notice. Enabling it later never resends an older change.
Sending completes the notification task.
No read receipt is required and a missing acknowledgement never cancels a seat.
[External copies](#partners-and-public-copies) and the old door sign still need updating.
The current prototype sends nothing outside the browser.

**C05 · On-site access.** Post the release number, time and directions to the new room
at the old door. Show the last refresh time on any cached copy. A stale count cannot
confirm a place. The [room handover](#room-handover-and-admission) has its own outage procedure.

#### Programme accessibility

**Business decision C06 · Option 4 · Accessibility by stage (Q28).**
Design the programme in the portal to meet [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/)
from the start. Run automated accessibility checks in CI for every change to that interface.
The [shop and buyer pages](../adr/0084-meet-wcag-2-1-aa-on-the-shops-and-the-buyers-pages.md)
retain their separate WCAG 2.1 Level AA requirement.

Before each pilot, test the journeys for the current stage and every earlier stage on the
working product. Include at least one person who regularly uses a screen reader in each
pilot's tests. Check that users can complete each journey independently.

| First stage | Journeys to verify                                                                                                                     |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| MVP 1       | Browse and filter the programme, open item details, toggle a like, use the personal schedule and follow a room change or cancellation. |
| MVP 2       | Submit a programme item, accept an invitation, confirm a time and give a private rating.                                               |
| MVP 3       | Book a place, withdraw, join a waiting list, check a promotion and verify eligibility.                                                 |
| MVP 4       | Set and reorder preferences, read the draw result and check the assigned places.                                                       |

Test keyboard-only navigation, visible focus, zoom, contrast and accessible names.
Verify that changes appear in text and that screen readers announce them. Check focus
after a like or room change and whether the next action is reachable on a 360 px phone.
Test with NVDA on Windows, VoiceOver on iOS and TalkBack on Android. Record the observed
results separately from the automated checks.

If an interface barrier prevents independent completion of any required journey, pause
the [pilot](#11-checks-with-real-people) until the team fixes the barrier and verifies
the fix. Record lesser issues and resolve them before general availability.
Audit the full programme interface against WCAG 2.2 Level AA before the first production
release open to the general public. Repeat the audit after substantial interface changes.
Claim conformance publicly only after verification.

### 4.9 Entitlements and the module border

**Business decision A01 · Option D · Bookings as a separate domain (Q1, O2).**
Design the boundary from the start. Deliver bookings alongside the programme in MVP 3,
with reservations, waiting lists and seat pools for programme items. MVP 4 adds ranked preferences, draws and
advanced allocation rules. Other parts of the platform can use bookings later if their
domain owners confirm a need. This decision leaves deployment and application boundaries open.

| Area                   | Responsibility                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Programme              | Owns items, speakers, rooms and the schedule. Specifies the entry method and available capacity for each item.        |
| Tickets                | Owns sales, ticket validity and the entitlements granted by each ticket type.                                         |
| Attendee registrations | Identifies each attendee once per edition and links their account, tickets, badge and accreditation where applicable. |
| Bookings               | Owns reservations, withdrawals, queues, seat pools, limits, tokens, ranked preferences, draws and allocation results. |
| Room operations        | Checks reservations at the door, records admission and accounts for remaining places after handover.                  |

When an item moves, the programme supplies the new time and capacity. The bookings domain
checks the impact on reservations and waiting lists before publication. Room staff use the
resulting list for admission. A convention can run its programme without selling tickets
through OPOS.

#### Attendee identity and booking rights

**Business decision A09 · Option E · Bookings belong to the attendee in an edition (Q20).**
Each OPOS booking, waiting list position, limit, ranked choice and allocation result belongs
to the attendee in that edition. The organiser configures how to identify attendees and which
entitlements allow them to book. The [entry method](#42-seat-ladder-and-allocation-method)
still defaults to no sign-up.

Check three things separately for each booking. Identify the attendee, check their eligibility
for the item and verify who may manage the booking on their behalf. A ticket can identify
the attendee and establish eligibility. An identifier alone grants no permission to edit bookings.

| Case                            | How to identify the attendee or verify eligibility                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| OPOS ticket sale                | Use the attendee's OPOS ticket. Keep different attendees' bookings separate even if one buyer paid for all their tickets. |
| Free edition without tickets    | Use the attendee's edition identifier, with an optional linked account.                                                   |
| External ticket sale            | Verify the external ticket and associate it with the attendee in this edition.                                            |
| Child without an account        | Verify the guardian at accreditation in MVP 3. The full platform also supports verified online access for the guardian.   |
| Attendee without a phone        | Use the QR code on a physical badge.                                                                                      |
| Invited guest without a ticket  | Use an entitlement granted by the organiser to the guest.                                                                 |
| Booking at the information desk | Authorised staff can scan the badge and book for the attendee without requiring a sign-in or email address.               |

After verification, an attendee can link their edition identifier to an account. Linking
preserves existing reservations and queue positions without creating another allowance.
Other domains may reuse this edition identity if their owners confirm the need.

#### Registration and booking access

**Business decision F01 · Option C · One registration per attendee and edition (Q1, Q20).**
Each attendee has an independent identifier for that edition. A registration can exist
without a ticket or an account. It can link to an OPOS account, one or more OPOS or
external tickets, a physical badge with a QR code and accreditation issued by the
organiser, including guest, speaker or volunteer entitlements. A ticketless attendee
needs no virtual ticket or shop order.

- When a parent buys tickets for three children, each child has a separate registration
  and their own bookings.
- One attendee with two day tickets has one registration. Check the relevant ticket
  for each day. Linking a ticket keeps the same bookings and waiting positions.
- A guest can use accreditation alone. An attendee without a phone or account can use
  a physical badge. Linking an account later preserves the existing registration.

The [A09 checks](#attendee-identity-and-booking-rights) still apply. A shared buyer
or email does not merge attendees or grant control of their bookings. The personal
schedule and likes stay with the account. Reading the public programme requires no
registration. Other modules can reuse the edition identifier within their own scope.

**F02 · Orders.** Buy another ticket in a new order. An order holds at most one ticket.
Adding merchandise or add-ons grants no new ticket. Identify the selected attendee and
the applicable entitlement for each booking action, including withdrawal.

#### Booking access and delegation

**Business decision F03 · Option D · Staged booking access (Q15, Q20).**
Access applies to a particular [attendee in one edition](#registration-and-booking-access).
The order link stays read-only and exposes no personal details. Returning from the order
preview restores the same authorised attendee. A ticket purchase or a shared email
address alone never authorises management of another attendee's bookings.

- **MVP 3.** Attendees manage their bookings through a linked account or a separate
  booking link sent by email. A buyer can pass booking access to the intended attendee
  without retaining the right to manage their bookings. This handover changes neither
  the ticket holder nor the attendee's existing reservations. At the information desk,
  authorised staff can verify the attendee, restore access or book by scanning the
  ticket or badge QR code without requiring an account or email. Staff can also link
  the badge to a verified account (F06). For a child without an account, verify the
  guardian at on-site accreditation (F04).
- **Full platform.** A verified guardian can manage a child's bookings online. An attendee
  can also authorise another person to act for them, inspect the delegation history and
  revoke that access. Show the selected attendee before every action. Revocation removes
  the delegate's access and leaves the attendee's bookings intact.

**F04 · Guardian verification.** Keep accreditation available. On the full platform
the organiser can enable a one-use code issued after verification, remote staff
approval or an optional trusted source with revocation. A verified account is
required for online use. Verify each guardian and child separately for this
edition. A child can have several guardians and a guardian several children.
Record the method, source, actor, time and revocation history without routinely
collecting document scans. An organiser can suspend a disputed grant or revoke it.
A guardian can relinquish it. Expire access at the end of booking operations.
Preserve bookings and other independent grants. Never carry authority into
another edition. See [F6](../specs/0066-delegation-and-online-guardians.md#guardian-verification)
and [0226](../adr/0226-verify-guardians-for-one-attendee-and-edition.md).

Switching between one's own bookings and those of a child or another attendee keeps
each person's reservations, waiting positions, limits, tokens and ranked preferences
separate. Passing booking access and [transferring a ticket](#eligibility-and-changes)
have different effects.

#### Eligibility and changes

**F05, F07, F08 · Eligibility.** In an edition using tickets for access, accept any valid
full-edition ticket by default, including a valid free ticket. A pending payment grants
nothing. The tickets module determines the valid days. Recheck eligibility on promotion
and on a move to another day. Confirm manual sales separately on site. Test
orders use isolated booking pools and their allocations end with test mode. Distinguish
a content recommendation from a mandatory age condition. State the latter before booking
and flag it for staff to verify. Never infer age from an account.

**F09 · Ticket cancellation and transfer.** For bookings dependent on that ticket,
cancellation revokes access, releases places and waiting positions and closes the balance.
On transfer, revoke the former holder's rights and release future places under the
announced refund policy. The new holder receives the remaining allowance without the
former holder's data. Do not recreate spent credits. A name correction alone has no effect.

**F10 · Account deletion.** End the account's access and notifications. Preserve a place
backed by a still valid ticket until its normal deadline and allow the holder to verify
again. Warn before deletion about the loss of account-only entitlements. Treat likes,
reviews and [speaker links](#exports-and-retention) under their own deletion rules.

Recovery follows the attendee's current occurrence. Consent to a split moves the
claim to the accepted occurrence. Cancellation of that occurrence never restores
the original guarantee. After closure show historical outcomes without active
confirmation, waiting, admission or recovery actions.

**F11, F12 · Limits and tokens.** Keep a rolling limit that frees up at withdrawal or item
end separate from a single-use entitlement, a token balance and a speaker discount.
[Advance preferences](#ranked-choices-and-draws) use edition limits. For tokens, publish
a cutoff after which voluntary withdrawal releases the seat without refunding the token.
[Changes of entry method](#41-switches) require a separate settlement decision.
Rehearse rolling limits and spendable credits separately using the [convention examples](0004-programme-across-convention-scales/research.md#december-evidence).

### 4.10 Personal data

**Business decision E03 · Option E · Staged access to speaker contacts (Q8, Q25, Q32).**
Speakers explicitly share a contact with the organisers of one edition when submitting
a programme item. A contact is optional for a manual entry. Keep contacts in that edition.

- **MVP 2.** The assigned coordinator can see contacts for their assignments. Other orgs
  need a separate contact permission for the edition. Neither programme read nor write
  alone reveals contacts. Record who viewed which contact and when. Contact exports and
  messaging through OPOS are unavailable at this stage.
- **Full platform.** Keep assignment-based access and the access history. Allow the head
  to restrict a contact grant to selected blocks. Organisers can also send messages through
  OPOS without seeing the recipient's contact details. Exporting contacts requires a
  separate export permission even for someone who can view them.

Check each contact and export row against the specific submission and assignment.
Active orgs retain their own disclosure history after losing contact or programme
access. Only the head and orgs with a separate edition history grant can inspect
other viewers' records. Each record identifies the contact and basis without its value.
Check every affected block on cross-block actions. History, contact and export grants
are independent.
An independent talk is separate from the W-17 cast. Withdrawal removes an application
from active contact lists. A retention decision governs its archived records separately.
Require a saved owner, deadline and hold status for the category before expiry.

Public exports omit contacts, private fields, review authors who
chose anonymity, and ticket data. Anonymous review authors remain hidden from speakers and organisers.
Only a platform admin handling a reported review can identify its author under the [privacy policy](https://github.com/opos-land/opos/blob/9bbffec430f11541d9a08b5a1a9437f6438d7f40/apps/portal/src/features/landing/documents/privacy-policy.pl.md#L49-L56).
[Anonymous organisational reports](#reporting-with-or-without-contact-details) have no author account attached.

#### Exports and retention

**E04 · Private exports.** A designated coordinator needs an explicit export grant for
the relevant data and scope. Record who exported what and when. A room operator's limited
view grants no general download right. E03 keeps contact exports unavailable in MVP 2.

**E05, E06 · Retention.** Set approved retention periods by convention and category for
proposals, contacts, reviews, rosters, access records and [reports](#reporting-with-or-without-contact-details). Confirm owners, deadlines and
exceptions before collecting the data. Order retention does not determine programme
retention. While the edition remains public, keep its final schedule, cancellations and
permitted reviews visible. Close sign-ups and hide expired codes. Public access to earlier
releases remains [optional](#48-notifications).

**E07 · Speaker account deletion.** End account access and remove links and data supplied
only by that account. Keep the programme item for coordinator review. Do not reconstruct
a contact from orders. Review independently supplied entries under their own retention rules.

### 4.11 Roles

**Business decision A07 · Option E · Staged programme permissions, default A (Q10, Q11).**
The head manages access. An org without a programme grant has no access to the programme
in the panel. In MVP 1, grants cover the whole edition and blocks only filter the view.
This simple model remains the default as the platform grows. [E03](#410-personal-data)
governs speaker contacts independently of programme read and write.

Add independent permissions as each workflow becomes available. Editions can then opt
into narrower grants. Programme settings always apply to the whole edition.

| Action                                        | MVP 1                             | Scope of an independent grant on the full platform |
| --------------------------------------------- | --------------------------------- | -------------------------------------------------- |
| Read the programme                            | `program=read` or `program=write` | Edition or selected blocks                         |
| Edit programme items                          | `program=write`                   | Edition or selected blocks                         |
| Publish changes, including urgent corrections | `program=write`                   | Edition or selected blocks                         |
| Configure the programme                       | `program=write`                   | Edition only                                       |
| Assess proposals                              | Unavailable                       | Edition or selected blocks                         |
| Manage the cast                               | Unavailable                       | Edition or selected blocks                         |
| Schedule items in the grid                    | Unavailable                       | Edition or selected blocks                         |
| Manage bookings                               | Unavailable                       | Edition or selected blocks                         |
| Run room operations                           | Unavailable                       | Room, programme item or shift                      |

With a block grant, changing a filter cannot extend access. Check publication rights for
every affected item, including both sides of a room swap. The urgent publication shortcut
uses the same checks. Test an org with access to one block against another block in the same
edition, alongside the wrong-edition and second-tenant [test personas](0004-programme-across-convention-scales/personas.md#pilot-personas).
[Room assignments](#room-handover-and-admission) grant no ticket permissions.
[Private exports](#exports-and-retention) require a separate grant.

The pilot keeps one selected persona across routes. A fresh Start page opens as TP-01.
Opening the release desk directly starts as TP-09. Changing the selected
persona is an explicit simulation control. An unavailable screen explains who may use it and
does not render its data or actions. Public screens project personal data for the current
viewer only. TP-12 has two negative controls. TP-13 has no programme or room grant.

| Screen                   | Pilot perspective                                                                                                                                                                       |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release desk and Import  | TP-09 and TP-15 prepare changes. TP-16 shares publication in MVP 1 and edits the schedule without release authority in later stages. A restricted block grant excludes edition imports. |
| My programme and Changes | Public releases, own schedule and personal status where authorised. TP-19 suggests a correction and checks an external copy.                                                            |
| Edition rules            | TP-09 configures the edition. TP-15 manages grants. TP-20 demonstrates convention limits.                                                                                               |
| Speakers                 | TP-09 and TP-15 coordinate. TP-08 and TP-16 read the cast. TP-05, TP-06 and TP-07 see their own participation according to its state.                                                   |
| Attendees                | TP-03 and TP-14 can verify separate guardian relationships. TP-04 exercises handover. TP-17 checks badges, requests and codes. TP-18 needs a delegation. TP-13 supplies ticket state.   |
| Sign-ups                 | TP-09 and TP-15 control pools. TP-03, TP-04, TP-11 and TP-14 exercise individual rights. TP-17 and TP-18 act within verified authority.                                                 |
| Room desk                | TP-10 needs a specific assignment. Verify R-12, W-17 and a handed-over approved talk independently.                                                                                     |
| Reviews                  | TP-02 and TP-11 compare a booking with a walk-in. Linked speakers see permitted feedback. Check each published occurrence, its outcome, rating period and audience.                     |
| Report a problem         | Visitors and signed-in people can use the edition channel. TP-15 chooses the channel. TP-09 and TP-15 rehearse case handling separately from review moderation.                         |
| RPG allocation           | TP-09 and TP-15 simulate and approve. TP-11 sees L01 and TP-14 sees L02. The historical comparison is separate.                                                                         |
| Scenarios                | 20 primary tasks and 8 additional walkthroughs open at the relevant stage, role and screen. Each step can change perspective without submitting an action.                              |

The manual entry and review forms retain unfinished edits across language, role and screen
changes in the same rehearsal. Only the editing persona sees those edits. Keep keyboard focus
on the matching control and use a single inline status for the current action. Confirm a reset
of the rehearsal. On phones, keep labels beside table values so the minimum and door pool fit.

### 4.12 Settings coverage

Use local time and one content language per convention. An edition chooses the programme
source. A format suggests fields. Each item has its own time, place and capacity. Apply
[A08](#42-seat-ladder-and-allocation-method) to its entry method and booking parameters.

### 4.13 Organisational problems

**Option 3 · One reporting process across OPOS.** Reporting is optional for each
edition. The organiser can publish a contact or enable reports in OPOS. Keep the
chosen channel available on cancelled and interrupted items, when reviews are off
and outside the rating window. The [C08 rules](#rating-eligibility) govern ratings only.

| First stage   | What the edition can offer                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------- |
| MVP 1         | Show the organiser's contact without sign-in, including on a cancelled item's page.                                 |
| MVP 2         | Accept anonymous reports on items and rooms, with optional email for replies. Give the designated team a case list. |
| MVP 3         | Verify access for individual cases involving sign-ups, bookings, entitlements and room entry.                       |
| Full platform | Add replies through OPOS and personal report history. Route, group, count and escalate cases across modules.        |

The sender chooses a category and can add details. Categories cover schedule errors,
wrong locations, cancellations, accessibility, equipment, signs, capacity, bookings,
infrastructure and other organisational problems. OPOS adds the public context of the
page and confirms submission. [Individual cases](#reporting-with-or-without-contact-details)
require verification before attaching private references. An edition using the built-in form
designates one team to receive reports when no more specific assignment applies.

| Starting point  | Context                                                                        | Default destination on the full platform |
| --------------- | ------------------------------------------------------------------------------ | ---------------------------------------- |
| Programme item  | Occurrence, time, room and block                                               | Programme or block coordinator           |
| Room            | Building, floor and room                                                       | Team responsible for that location       |
| Booking         | Programme item, plus the booking reference only for a verified individual case | Bookings team                            |
| Map             | Selected location                                                              | Infrastructure team                      |
| Booth           | Booth reference                                                                | Exhibitor coordinator                    |
| Convention page | Edition                                                                        | Main organising team                     |

The receiving team checks the problem and acts within its existing permissions.
Keep each case within its tenant and edition. Receiving a report grants no additional
access to the underlying booking or programme item. On the full platform, group
reports of the same problem into one case and show the number of reports. For example,
30 reports of the same outdated door sign give the team one case with 30 reports.
That count cannot establish how many distinct people sent them.

| Case status | Meaning                                                                    |
| ----------- | -------------------------------------------------------------------------- |
| New         | The team has yet to check the report.                                      |
| In progress | The team is handling the problem.                                          |
| Resolved    | The team has fixed the problem.                                            |
| Rejected    | The team could not confirm the problem or found that no action was needed. |

The team can add a note when closing a case. A report or a change to its status never
publishes a correction, cancels an item, marks a room full or changes the ratings
of a programme item. An authorised person verifies the situation and uses the relevant
[publication](#46-programme-release) or [room controls](#room-handover-and-admission).

Keep reviews of programme content and reports of abusive content in their respective
workflows. For immediate danger, direct people to emergency services or the convention's
safety team. The reporting process does not provide an emergency response.

#### Reporting with or without contact details

**Option 4 · Anonymous by default.** Anyone can report a general problem through the
built-in form. An edition can disable the form but cannot require sign-in, a ticket,
verified attendance or contact details for a general report.

| Mode                  | What the sender chooses                                                                                                  | What the team receives                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Anonymous             | Send without a name, email or account link, even when signed in. Warn that details in free text may identify the sender. | Category, optional description, public context and time. No reply channel.                                           |
| With optional contact | Request follow-up by leaving an email without signing in or, on the full platform, by linking an account.                | The report and a way to reply. On the full platform OPOS relays messages without exposing the private email address. |
| Individual case       | Ask for help with a specific booking or entitlement. Verify access and show what will be attached before submission.     | Only the case details needed within the team's permissions. A personal reference can identify the attendee.          |

For an individual case, use a linked account, the [verified booking link](#booking-access-and-delegation)
or verification at the information desk. Offer a general anonymous report from the
same page without the booking reference. Never promise anonymity for a linked case.
Follow-up requires a reply channel. Only reports explicitly linked to an account
appear in that account's report history.

Keep the case list private. Limit submission frequency with shared convention Wi-Fi
in mind. Use additional checks for suspected abuse without requiring a CAPTCHA on
every report. Apply [S6](../specs/0047-item-and-room-reports.md#sender-contact-access).
The designated team handles cases. Revealing the supplied reply address also requires
separate permission in that edition. On the full platform OPOS relays replies without
disclosing the address.

Apply the [S6 retention schedule](../specs/0047-item-and-room-reports.md#report-retention)
under [0224](../adr/0224-retain-organisational-report-data-by-purpose.md). From case
closure retain the reply email for 30 days, links and correspondence for 90 days
and content, notes and status history for 12 months. Keep each contact access
record for 12 months from that access. Review unresolved cases after 90 days
of inactivity. Only irreversibly anonymised aggregates may remain indefinitely.
Use approved defaults through MVP 4 and F11 controls for later configuration.
See the [UC-18 product checks](0004-programme-across-convention-scales/use-cases.md#uc-18--reach-people-after-a-move).

## 5. The feature matrix

**Business decision A02 · Staged delivery, option C (Q4, Q13).**
The full programme remains the target for the platform. Each stage adds to the preceding
one. An edition can use the parts it needs. The matrix describes the complete target.

| Stage | Capabilities delivered                                                                                                                                            |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MVP 1 | Import and correct the programme, publish full versions and urgent single-item corrections, and offer a public programme, likes and a personal schedule.          |
| MVP 2 | Run calls for proposals, manage speakers, assess submissions, schedule items in rooms and collect private ratings from 1 to 5.                                    |
| MVP 3 | Offer first-come and coordinator-approved sign-ups, verify ticket entitlements, support bookings without an account at the information desk and check room entry. |
| MVP 4 | Apply limits, ranked preferences, draws and advanced allocation rules to each attendee in the edition.                                                            |

[Organisational problems](#413-organisational-problems) follow the same stages. Start
with a contact in MVP 1, add item and room reports in MVP 2 and booking and entry reports
in MVP 3. The full platform routes and groups reports across modules within each edition.

Design all four stages from the start. Preserve item identity, published links, likes and
personal schedules as the platform grows. An imported item must be able to acquire a cast,
room and booking rules later without being recreated. In MVP 1 and MVP 2, keep account-based
likes and plans separate from the [edition identity](#attendee-identity-and-booking-rights)
used for bookings from MVP 3.

For each business decision, distinguish what ships first from the intended behaviour of the
complete platform. Record temporary simplifications with the later capability they defer.
Removing a capability from the target requires an explicit scope decision.

| Area             | Full platform target                                                                                                                   | Configuration or verification                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Scale            | An OPOS admin can raise programme limits for an individual convention                                                                  | Measure each limit separately for this convention               |
| Programme        | Manual item creation and editing, speakers, public programme, spreadsheet import and export                                            | Partner interfaces                                              |
| Import conflicts | Skip and report conflicting rows in MVP 1, then support field comparisons, merging and bulk resolution                                 | Compare with current draft and source revisions                 |
| Import matching  | OPOS ID first, then a scoped external ID, with editor confirmation for uncertain matches from MVP 1                                    | Quality of match suggestions                                    |
| Publication      | Full releases, urgent corrections, selective and block publication, dependencies and version history                                   | Confirm dependencies from MVP 1. Release selected sets from F2. |
| Public changes   | Current slot in the list, previous slot in details, visible cancellations, visit filter and optional archive                           | Use F11 policies and verify live access after deletion          |
| Collaboration    | Concurrent editing from MVP 1, temporary room locks in MVP 2, then time ranges, real-time updates and escalation                       | Five idle minutes, warning after four, escalation in F2         |
| Permissions      | Edition-wide read and write in MVP 1, then optional grants by action, block and room assignment                                        | Check all affected scopes and separate export authority         |
| Portal           | Day and time list, filters, likes, personal schedule, change notices and versioned public copies                                       | Off, portal only or portal with email under P6                  |
| Locations        | Imported building and room names in MVP 1, a room directory in MVP 2, then a shared map with accessible routes                         | Who maintains routes and verifies accessibility information     |
| Reviews          | Private ratings, eligibility and timing rules, private feedback on interrupted items, optional public averages and moderated comments  | Retention and staffing for moderation                           |
| Problem reports  | Anonymous reports, optional contact, verified individual cases, team assignments, grouping, statistics and escalation                  | Convention-specific exceptions under F11                        |
| Speakers         | Independent paths in MVP 2, coordinator invitations and later optional linking of one appearance                                       | Separate explicit grants for earlier scores and private text    |
| Contacts         | Assigned coordinators, scoped grants, access history, messaging through OPOS and separate export rights                                | Own disclosures or separately authorised oversight under S1     |
| Recruitment      | Format-specific calls, role applications, authorised decisions and collective cast readiness                                           | Separate seven-day defaults for revisions and invitations       |
| Scheduling       | Room management, graphical schedule and staged publication checks with configurable rules and exception history                        | Configurable rules and thresholds for setup and transfers       |
| Registration     | One identifier per attendee and edition, with optional account, tickets, badge and accreditation                                       | Edition-specific verification procedures                        |
| Bookings         | Separate domain, verified access, entitlements, automatic promotion in eligible phases and token rules                                 | Pool sizes, deadlines and token terms per edition               |
| Booking access   | Account or separate email link, handover to the attendee and desk recovery in MVP 3. Later, online guardians and revocable delegation. | Procedures for enabled methods and optional providers           |
| Allocation       | Ranked choices, H04 objectives, reproducible H08 tie-breaks and edition-wide priority from MVP 4                                       | Isolate F8 category rules and reset only the applicable history |
| Room entry       | Scoped operator, handover, physical queue after the deadline and a manual fallback                                                     | Item deadlines                                                  |
| Capacity         | Protect confirmations in MVP 3 and by default. Later allow preannounced G04 remedies with an audit history.                            | Compensation terms and how conditional places are assigned      |

Speaker discounts start manually. Later automation, profile enrichment, push notifications
and offline reading remain separate from the first release. A paper handover does not
require offline ticket scanning.

## 6. Screens index

> The [November prototype](0004-programme-across-convention-scales/wireframes/prototype.html) and the entries and priorities below describe the historical sketches. In particular, claim links, automatic email and immediate publication are not pilot requirements.

87 screens: 71 in sections 1–15 and 16 in sections 16–17. Sixteen
[role journeys](#role-journeys) then draw them per role and convention: 275 screens on their own
pages, of which 49 are new and 226 are copies showing the role's own state, joined by 239 arrows.
Each screen's title names the
convention whose data it carries; the "Conventions" column says which conventions need that screen
(**N** Nordcon, **F** Fantasmagoria, **D** Dni Fantastyki, **P** Pyrkon). Priorities: **Must** is
needed before the first talk-centric convention runs its programme on OPOS; **Should** is needed by
the conventions that use that part; **Could** serves the largest conventions or waits for a
request. Worldcon screens have no priority. In "Answers", K-numbers and A-numbers are walkthrough
findings and assumptions ([personas](0004-programme-across-convention-scales/personas.md#cross-convention-findings),
[10](#10-persona-walkthrough-summary-and-link)); section numbers point to this brief.

```mermaid
xychart-beta
    title "Screens per section"
    x-axis ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17"]
    y-axis "Screens" 0 --> 10
    bar [4, 4, 4, 3, 4, 4, 4, 3, 4, 4, 8, 8, 8, 4, 5, 9, 7]
```

### Section 1. [Portal: programme (Nordcon · Fantasmagoria · Dni Fantastyki · Pyrkon)](0004-programme-across-convention-scales/wireframes/01-portal-programme-nordcon-fantasmagoria-dni-fantastyki-pyrkon.html)

| Screen                                                                                                                                                   | Title                     | Conventions | Priority | Answers                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----------- | -------- | ------------------------------------- |
| [ab-small-list](0004-programme-across-convention-scales/wireframes/01-portal-programme-nordcon-fantasmagoria-dni-fantastyki-pyrkon.html#ab-small-list)   | Nordcon: programme        | N           | Must     | K01, K06; [4.7](#47-field-visibility) |
| [ab-medium-list](0004-programme-across-convention-scales/wireframes/01-portal-programme-nordcon-fantasmagoria-dni-fantastyki-pyrkon.html#ab-medium-list) | Fantasmagoria: programme  | F           | Must     | K01, K07; filters at two values       |
| [ab-dni-list](0004-programme-across-convention-scales/wireframes/01-portal-programme-nordcon-fantasmagoria-dni-fantastyki-pyrkon.html#ab-dni-list)       | Dni Fantastyki: programme | D           | Must     | K01, K19; DF's age scale              |
| [ab-pyrkon-list](0004-programme-across-convention-scales/wireframes/01-portal-programme-nordcon-fantasmagoria-dni-fantastyki-pyrkon.html#ab-pyrkon-list) | Pyrkon: programme         | P           | Must     | K01, K06; paging past 1,000 items     |

### Section 2. [Portal: programme item and entry](0004-programme-across-convention-scales/wireframes/02-portal-programme-item-and-entry.html)

| Screen                                                                                                                      | Title                                 | Conventions | Priority | Answers                                                                        |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------- | -------- | ------------------------------------------------------------------------------ |
| [ab-small-item](0004-programme-across-convention-scales/wireframes/02-portal-programme-item-and-entry.html#ab-small-item)   | Nordcon: open item                    | N           | Must     | K03; rung 0                                                                    |
| [ab-medium-item](0004-programme-across-convention-scales/wireframes/02-portal-programme-item-and-entry.html#ab-medium-item) | Fantasmagoria: workshop with sign-ups | F           | Should   | K04, K10, K20; rung 2 for any account                                          |
| [ab-dni-item](0004-programme-across-convention-scales/wireframes/02-portal-programme-item-and-entry.html#ab-dni-item)       | Dni Fantastyki: panel upstairs        | D F         | Must     | K05, A05; room access                                                          |
| [ab-pyrkon-item](0004-programme-across-convention-scales/wireframes/02-portal-programme-item-and-entry.html#ab-pyrkon-item) | Pyrkon: panel with tokens             | P           | Could    | K07; rung 4; [Q23](#q23-does-opos-replace-pyrkons-app-and-ebilet-or-feed-them) |

### Section 3. [Portal: my schedule, proposing an item, speaker screen](0004-programme-across-convention-scales/wireframes/03-portal-my-schedule-proposing-an-item-speaker-screen.html)

| Screen                                                                                                                                            | Title                                    | Conventions | Priority | Answers                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------- | -------- | ------------------------------------------------------ |
| [ab-medium-plan](0004-programme-across-convention-scales/wireframes/03-portal-my-schedule-proposing-an-item-speaker-screen.html#ab-medium-plan)   | Fantasmagoria: my schedule with sign-ups | F           | Should   | K10, K22; sign-up states                               |
| [ab-dni-proposal](0004-programme-across-convention-scales/wireframes/03-portal-my-schedule-proposing-an-item-speaker-screen.html#ab-dni-proposal) | Dni Fantastyki: propose a programme item | F D P       | Should   | K13; co-host invitations ([4.5](#45-programme-person)) |
| [ab-dni-speaker](0004-programme-across-convention-scales/wireframes/03-portal-my-schedule-proposing-an-item-speaker-screen.html#ab-dni-speaker)   | Dni Fantastyki: my proposals and items   | F D P       | Must     | K24; links to the one confirmation screen              |
| [ab-pyrkon-plan](0004-programme-across-convention-scales/wireframes/03-portal-my-schedule-proposing-an-item-speaker-screen.html#ab-pyrkon-plan)   | Pyrkon: my schedule with tokens          | P           | Could    | K07; tokens with their context                         |

### Section 4. [At the room door: volunteer and scanner](0004-programme-across-convention-scales/wireframes/04-at-the-room-door-volunteer-and-scanner.html)

| Screen                                                                                                                                   | Title                                      | Conventions | Priority | Answers                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------- | -------- | ---------------------------------------------------------------------------- |
| [ab-small-desk](0004-programme-across-convention-scales/wireframes/04-at-the-room-door-volunteer-and-scanner.html#ab-small-desk)         | Nordcon: volunteer at the information desk | N F D       | Should   | A06, K15                                                                     |
| [ab-medium-door](0004-programme-across-convention-scales/wireframes/04-at-the-room-door-volunteer-and-scanner.html#ab-medium-door)       | Fantasmagoria: sign-ups at the room        | F           | Should   | K15, K22, K26; the phone instead of a name list ([4.10](#410-personal-data)) |
| [ab-pyrkon-scanner](0004-programme-across-convention-scales/wireframes/04-at-the-room-door-volunteer-and-scanner.html#ab-pyrkon-scanner) | Pyrkon: scanner at the room (gżdacz)       | P           | Could    | A06, K26; rung 4                                                             |

### Section 5. [Panel: programme settings of an edition](0004-programme-across-convention-scales/wireframes/05-panel-programme-settings-of-an-edition.html)

| Screen                                                                                                                                     | Title                                               | Conventions | Priority | Answers                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- | ----------- | -------- | -------------------------------------------------------------- |
| [ab-small-settings](0004-programme-across-convention-scales/wireframes/05-panel-programme-settings-of-an-edition.html#ab-small-settings)   | Nordcon: no switches, three tracks                  | N           | Must     | A01; "Not used (4)"; [4.7](#47-field-visibility)               |
| [ab-medium-settings](0004-programme-across-convention-scales/wireframes/05-panel-programme-settings-of-an-edition.html#ab-medium-settings) | Fantasmagoria: sign-ups and call for proposals      | F           | Must     | [4.1](#41-switches); one override level                        |
| [ab-dni-settings](0004-programme-across-convention-scales/wireframes/05-panel-programme-settings-of-an-edition.html#ab-dni-settings)       | Dni Fantastyki: call for proposals, no sign-ups     | D           | Must     | [4.1](#41-switches)                                            |
| [ab-pyrkon-settings](0004-programme-across-convention-scales/wireframes/05-panel-programme-settings-of-an-edition.html#ab-pyrkon-settings) | Pyrkon: sign-ups with tokens and call for proposals | P           | Must     | [4.1](#41-switches); [Q10](#q10-who-turns-switches-on-and-off) |

### Section 6. [Panel: programme dictionaries and the item form](0004-programme-across-convention-scales/wireframes/06-panel-programme-dictionaries-and-the-item-form.html)

| Screen                                                                                                                                     | Title                           | Conventions | Priority | Answers                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | ----------- | -------- | ---------------------------------------------------------- |
| [ab-small-form](0004-programme-across-convention-scales/wireframes/06-panel-programme-dictionaries-and-the-item-form.html#ab-small-form)   | Nordcon: item form              | N           | Must     | K21; a new item is a draft                                 |
| [ab-dni-rooms](0004-programme-across-convention-scales/wireframes/06-panel-programme-dictionaries-and-the-item-form.html#ab-dni-rooms)     | Dni Fantastyki: rooms           | F D P       | Must     | K03, A05                                                   |
| [ab-dni-form](0004-programme-across-convention-scales/wireframes/06-panel-programme-dictionaries-and-the-item-form.html#ab-dni-form)       | Dni Fantastyki: item form       | D           | Must     | K21; empty dictionaries hide fields                        |
| [ab-pyrkon-form](0004-programme-across-convention-scales/wireframes/06-panel-programme-dictionaries-and-the-item-form.html#ab-pyrkon-form) | Pyrkon: item form, all sections | P           | Should   | [Q8](#q8-what-scope-does-field-visibility-have); item code |

### Section 7. [Panel: building the programme](0004-programme-across-convention-scales/wireframes/07-panel-building-the-programme.html)

| Screen                                                                                                                             | Title                                         | Conventions | Priority | Answers                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------- | -------- | ---------------------------------------------------------------- |
| [ab-medium-import](0004-programme-across-convention-scales/wireframes/07-panel-building-the-programme.html#ab-medium-import)       | Fantasmagoria: import from a sheet and export | N F         | Must     | K18; title tags become fields; [4.4](#44-item-identity-and-code) |
| [ab-dni-proposals](0004-programme-across-convention-scales/wireframes/07-panel-building-the-programme.html#ab-dni-proposals)       | Dni Fantastyki: proposals by block            | D P         | Should   | K23; [Q11](#q11-is-a-block-a-filter-or-a-boundary)               |
| [ab-pyrkon-proposals](0004-programme-across-convention-scales/wireframes/07-panel-building-the-programme.html#ab-pyrkon-proposals) | Pyrkon: proposals in the zone                 | P           | Should   | K11; the reserve list                                            |
| [ab-dni-grid](0004-programme-across-convention-scales/wireframes/07-panel-building-the-programme.html#ab-dni-grid)                 | Dni Fantastyki: grid and conflicts            | F D P       | Must     | K25; two items in one room                                       |

### Section 8. [Panel: changes during the convention and entitlements](0004-programme-across-convention-scales/wireframes/08-panel-changes-during-the-convention-and-entitlements.html)

| Screen                                                                                                                                                           | Title                                    | Conventions | Priority | Answers                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------- | -------- | -------------------------------------------------- |
| [ab-pyrkon-cancel](0004-programme-across-convention-scales/wireframes/08-panel-changes-during-the-convention-and-entitlements.html#ab-pyrkon-cancel)             | Pyrkon: cancelling an item               | N F D P     | Must     | K02; the modal                                     |
| [ab-medium-entitlements](0004-programme-across-convention-scales/wireframes/08-panel-changes-during-the-convention-and-entitlements.html#ab-medium-entitlements) | Fantasmagoria: ticket types and sign-ups | F           | Could    | K20; [4.9](#49-entitlements-and-the-module-border) |
| [ab-pyrkon-entitlements](0004-programme-across-convention-scales/wireframes/08-panel-changes-during-the-convention-and-entitlements.html#ab-pyrkon-entitlements) | Pyrkon: sources of entitlements          | P           | Could    | [4.9](#49-entitlements-and-the-module-border)      |

### Section 9. [Worldcon: stress test of the model (not for delivery)](0004-programme-across-convention-scales/wireframes/09-worldcon-stress-test-of-the-model-not-for-delivery.html)

| Screen                                                                                                                                                       | Title                               | Conventions | Priority | Answers                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- | ----------- | -------- | ----------------------------------------------------- |
| [ab-worldcon-list](0004-programme-across-convention-scales/wireframes/09-worldcon-stress-test-of-the-model-not-for-delivery.html#ab-worldcon-list)           | Worldcon: hybrid programme          | —           | —        | [9](#9-worldcon-what-it-breaks)                       |
| [ab-worldcon-tabletalk](0004-programme-across-convention-scales/wireframes/09-worldcon-stress-test-of-the-model-not-for-delivery.html#ab-worldcon-tabletalk) | Worldcon: table talk with a lottery | —           | —        | [4.2](#42-seat-ladder-and-allocation-method)          |
| [ab-worldcon-hybrid](0004-programme-across-convention-scales/wireframes/09-worldcon-stress-test-of-the-model-not-for-delivery.html#ab-worldcon-hybrid)       | Worldcon: hybrid panel              | —           | —        | [Q19](#q19-does-an-online-item-show-the-viewers-time) |
| [ab-worldcon-casting](0004-programme-across-convention-scales/wireframes/09-worldcon-stress-test-of-the-model-not-for-delivery.html#ab-worldcon-casting)     | Worldcon: cast and recruitment      | —           | —        | [4.3](#43-building-spectrum)                          |

### Section 10. [Portal: programme people and guests](0004-programme-across-convention-scales/wireframes/10-portal-programme-people-and-guests.html)

| Screen                                                                                                                             | Title                                       | Conventions | Priority | Answers                                   |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------- | -------- | ----------------------------------------- |
| [ab-dni-people](0004-programme-across-convention-scales/wireframes/10-portal-programme-people-and-guests.html#ab-dni-people)       | Dni Fantastyki: guests and programme people | N F D P     | Must     | K06; people as the axis                   |
| [ab-dni-guest](0004-programme-across-convention-scales/wireframes/10-portal-programme-people-and-guests.html#ab-dni-guest)         | Dni Fantastyki: guest of honour profile     | N D P       | Must     | the bio rule                              |
| [ab-medium-person](0004-programme-across-convention-scales/wireframes/10-portal-programme-people-and-guests.html#ab-medium-person) | Fantasmagoria: speaker profile              | F D P       | Must     | [4.5](#45-programme-person); display name |
| [ab-small-person](0004-programme-across-convention-scales/wireframes/10-portal-programme-people-and-guests.html#ab-small-person)   | Nordcon: person without a profile           | N F D P     | Must     | an entry without an account               |

### Section 11. [Portal: changes, now and next, rooms, reminders](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html)

| Screen                                                                                                                                                  | Title                                        | Conventions | Priority | Answers                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------- | -------- | ----------------------------------------------------------------------- |
| [ab-medium-changes](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-medium-changes)           | Fantasmagoria: programme changes             | N F D P     | Must     | K02; changes since release N                                            |
| [ab-pyrkon-moved](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-pyrkon-moved)               | Pyrkon: moved item                           | N F D P     | Must     | K02; the change mark                                                    |
| [ab-dni-now](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-dni-now)                         | Dni Fantastyki: now and next                 | N F D P     | Must     | K01; continuous items                                                   |
| [ab-small-announcements](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-small-announcements) | Nordcon: announcements                       | N F D P     | Should   | [4.8](#48-notifications)                                                |
| [ab-dni-room](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-dni-room)                       | Dni Fantastyki: room page                    | F D P       | Should   | K03, A05                                                                |
| [ab-pyrkon-reminders](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-pyrkon-reminders)       | Pyrkon: reminders and notifications          | F D P       | Should   | [4.8](#48-notifications): one switch for change emails                  |
| [ab-dni-plan](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-dni-plan)                       | Dni Fantastyki: my schedule without sign-ups | N F D P     | Must     | overlap warning; a link with a secret                                   |
| [ab-medium-review](0004-programme-across-convention-scales/wireframes/11-portal-changes-now-and-next-rooms-reminders.html#ab-medium-review)             | Fantasmagoria: review of an item             | F           | Should   | [Q12](#q12-can-reviews-be-turned-off-per-edition); the speaker reads it |

### Section 12. [Portal: the speaker from acceptance to the day of the item](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html)

| Screen                                                                                                                                                                        | Title                                    | Conventions | Priority | Answers                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------- | -------- | ------------------------------------------------------------------ |
| [ab-dni-speaker-profile](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-dni-speaker-profile)         | Dni Fantastyki: my speaker profile       | F D P       | Must     | the bio rule; for N only once a person claims an entry             |
| [ab-dni-confirm](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-dni-confirm)                         | Dni Fantastyki: confirm your items       | F D P       | Must     | the one confirmation screen; overlap warning                       |
| [ab-pyrkon-speaker-schedule](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-pyrkon-speaker-schedule) | Pyrkon: my speaker schedule              | F D P       | Must     | no co-panelists' addresses, no phones ([4.10](#410-personal-data)) |
| [ab-pyrkon-invite](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-pyrkon-invite)                     | Pyrkon: invitation to an item            | F D P       | Should   | an invitation with a role                                          |
| [ab-dni-availability](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-dni-availability)               | Dni Fantastyki: my availability          | F D P       | Should   | team-only data                                                     |
| [ab-pyrkon-perks](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-pyrkon-perks)                       | Pyrkon: my speaker discount and badge    | P           | Could    | hours and cast only; "set in Tickets"                              |
| [ab-dni-claim](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-dni-claim)                             | Dni Fantastyki: claim your guest profile | N F D P     | Should   | [4.5](#45-programme-person)                                        |
| [ab-pyrkon-dayof](0004-programme-across-convention-scales/wireframes/12-portal-the-speaker-from-acceptance-to-the-day-of-the-item.html#ab-pyrkon-dayof)                       | Pyrkon: the day of the item              | P           | Could    | readiness; "I can't make it" on the day                            |

### Section 13. [Panel: programme team, people, panels and the programme release](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html)

| Screen                                                                                                                                                                 | Title                                | Conventions | Priority | Answers                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------- | -------- | ------------------------------------------------------------ |
| [ab-dni-people-admin](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-dni-people-admin)     | Dni Fantastyki: programme people     | N F D P     | Must     | merge in a modal; the declined state                         |
| [ab-medium-release](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-medium-release)         | Fantasmagoria: programme release     | N F D P     | Must     | [4.6](#46-programme-release), variant B; A in its annotation |
| [ab-pyrkon-conflicts](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-pyrkon-conflicts)     | Pyrkon: conflicts across the edition | F D P       | Must     | K25; room conflicts named                                    |
| [ab-small-completeness](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-small-completeness) | Nordcon: completeness check          | N F D P     | Must     | "the same person" asks in a modal                            |
| [ab-dni-panel-casting](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-dni-panel-casting)   | Dni Fantastyki: panel composition    | F D P       | Should   | open candidacy; no free text about others                    |
| [ab-pyrkon-decisions](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-pyrkon-decisions)     | Pyrkon: decision messages            | F D P       | Should   | K23; the one outbox, with a preview and a modal              |
| [ab-pyrkon-reserve](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-pyrkon-reserve)         | Pyrkon: reserve list and replacement | D P         | Should   | K11; a replacement is a new item                             |
| [ab-medium-message](0004-programme-across-convention-scales/wireframes/13-panel-programme-team-people-panels-and-the-programme-release.html#ab-medium-message)         | Fantasmagoria: message to speakers   | F D P       | Should   | a bulk send asks in a modal                                  |

### Section 14. [Panel: the programme during the convention](0004-programme-across-convention-scales/wireframes/14-panel-the-programme-during-the-convention.html)

| Screen                                                                                                                                    | Title                                                | Conventions | Priority | Answers                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------- | -------- | ---------------------------------------------------- |
| [ab-dni-move-live](0004-programme-across-convention-scales/wireframes/14-panel-the-programme-during-the-convention.html#ab-dni-move-live) | Dni Fantastyki: moving an item during the convention | N F D P     | Must     | K02; recipients, room conflict, accessibility change |
| [ab-pyrkon-today](0004-programme-across-convention-scales/wireframes/14-panel-the-programme-during-the-convention.html#ab-pyrkon-today)   | Pyrkon: today's programme dashboard                  | D P         | Should   | no phone numbers                                     |
| [ab-pyrkon-badge](0004-programme-across-convention-scales/wireframes/14-panel-the-programme-during-the-convention.html#ab-pyrkon-badge)   | Pyrkon: speaker badge collection                     | P           | Could    | belongs to tickets                                   |
| [ab-small-prints](0004-programme-across-convention-scales/wireframes/14-panel-the-programme-during-the-convention.html#ab-small-prints)   | Nordcon: programme printouts                         | N F D       | Should   | [Q26](#q26-what-is-the-printed-programme)            |

### Section 15. [Panel: head, dictionaries, team and programme status](0004-programme-across-convention-scales/wireframes/15-panel-head-dictionaries-team-and-programme-status.html)

| Screen                                                                                                                                                        | Title                                                | Conventions | Priority | Answers                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------- | -------- | ------------------------------------------------------------------------------------ |
| [ab-dni-dictionaries](0004-programme-across-convention-scales/wireframes/15-panel-head-dictionaries-team-and-programme-status.html#ab-dni-dictionaries)       | Dni Fantastyki: the edition's programme dictionaries | N F D P     | Must     | DF's age scale; an empty dictionary hides its field                                  |
| [ab-pyrkon-team](0004-programme-across-convention-scales/wireframes/15-panel-head-dictionaries-team-and-programme-status.html#ab-pyrkon-team)                 | Pyrkon: team and zones                               | D P         | Should   | [Q11](#q11-is-a-block-a-filter-or-a-boundary): the boundary drawn for Pyrkon         |
| [ab-dni-status](0004-programme-across-convention-scales/wireframes/15-panel-head-dictionaries-team-and-programme-status.html#ab-dni-status)                   | Dni Fantastyki: programme status                     | D P         | Should   | items outside blocks and outside the call                                            |
| [ab-pyrkon-speaker-rule](0004-programme-across-convention-scales/wireframes/15-panel-head-dictionaries-team-and-programme-status.html#ab-pyrkon-speaker-rule) | Pyrkon: speaker rule                                 | P           | Could    | [Q22](#q22-where-does-the-speaker-discount-rule-live)                                |
| [ab-small-copy](0004-programme-across-convention-scales/wireframes/15-panel-head-dictionaries-team-and-programme-status.html#ab-small-copy)                   | Nordcon: new edition from the previous one           | N F D P     | Should   | copies dictionaries and settings; people stay at convention level, no cast is copied |

### Section 16. [Portal: sign-ups, lottery, declines and empty states](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html)

| Screen                                                                                                                                                          | Title                                            | Conventions   | Priority | Answers                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------- | -------- | ------------------------------------------------------------- |
| [ab-medium-signups](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-medium-signups)             | Fantasmagoria: my sign-ups                       | F P           | Should   | K10; cancel, promotion with a deadline, any signed-in account |
| [ab-pyrkon-lottery](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-pyrkon-lottery)             | Pyrkon: lottery for a guest meeting              | P *(assumed)* | Could    | a lottery pattern from Copernicon, assumed for Pyrkon         |
| [ab-dni-candidacy](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-dni-candidacy)               | Dni Fantastyki: volunteer for a guest panel      | D             | Should   | [4.1](#41-switches): open candidacy                           |
| [ab-dni-decline](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-dni-decline)                   | Dni Fantastyki: after "I can't"                  | F D P         | Must     | K12; reason, another time, change of answer                   |
| [ab-dni-proposal-mine](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-dni-proposal-mine)       | Dni Fantastyki: my proposal, edit or withdraw    | F D P         | Should   | K24; withdrawal asks in a modal                               |
| [ab-dni-full-room](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-dni-full-room)               | Dni Fantastyki: likely full, then room full      | N F D P       | Should   | K05; [4.2](#42-seat-ladder-and-allocation-method)             |
| [ab-dni-allday](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-dni-allday)                     | Dni Fantastyki: all-day and after-midnight items | N F D P       | Should   | K01; the start-day rule                                       |
| [ab-small-before-release](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-small-before-release) | Nordcon: portal before the programme is out      | N F D P       | Must     | [4.6](#46-programme-release)                                  |
| [ab-dni-desktop](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-dni-desktop)                   | Dni Fantastyki: programme on a desktop           | N F D P       | Should   | a day grid by room                                            |

### Section 17. [Panel: item list, proposals, announcements and re-import](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html)

| Screen                                                                                                                                                              | Title                                    | Conventions | Priority | Answers                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------- | -------- | --------------------------------------------------------------------------------------------------- |
| [ab-dni-items](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html#ab-dni-items)                       | Dni Fantastyki: programme items          | N F D P     | Must     | K18, K21; states and bulk actions                                                                   |
| [ab-dni-proposal-detail](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html#ab-dni-proposal-detail)   | Dni Fantastyki: one proposal             | F D P       | Should   | K14; team-only assessments                                                                          |
| [ab-medium-announce](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html#ab-medium-announce)           | Fantasmagoria: write an announcement     | N F D P     | Should   | [4.8](#48-notifications): audience                                                                  |
| [ab-medium-reimport](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html#ab-medium-reimport)           | Fantasmagoria: import again              | N F         | Should   | [4.4](#44-item-identity-and-code)                                                                   |
| [ab-medium-import-errors](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html#ab-medium-import-errors) | Fantasmagoria: import errors             | N F         | Must     | K18                                                                                                 |
| [ab-medium-reviews](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html#ab-medium-reviews)             | Fantasmagoria: reviews of an item        | F           | Could    | [Q12](#q12-can-reviews-be-turned-off-per-edition), [S5](../specs/0046-private-programme-ratings.md) |
| [ab-dni-first-run](0004-programme-across-convention-scales/wireframes/17-panel-item-list-proposals-announcements-and-re-import.html#ab-dni-first-run)               | Dni Fantastyki: new edition, nothing yet | N F D P     | Must     | a first edition has nothing to copy                                                                 |

### Role journeys

What each role of [4.11](#411-roles) can do, how, and what it cannot, one page per journey. **How
to read a journey page:** each row is one person on one convention, left to right in time; an
arrow is an action the screen offers or an event that reaches the person; a refusal or a dead end
sits under the step where the role tries, with its way on. The same step on another convention
stands in the same column of its own row, without an arrow between rows. A copy shows the role's
own state (menu, footer, signed-in or not, what the person holds); a convention without a row has
no such role, or its path would repeat another row unchanged. All people are invented.

| Journey                                                                                                                                                                                   | Lanes (convention: person)                                                                                                                                                               | Screens | Arrows |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------ |
| [J01. Anonymous visitor: finding the programme](0004-programme-across-convention-scales/wireframes/j01-anonymous-visitor-finding-the-programme.html)                                      | Nordcon: Bogna Sarna; Fantasmagoria: Filip Żbik; Dni Fantastyki: Lidia Bratek; Pyrkon: Remek Dzik                                                                                        | 21      | 21     |
| [J02. Signed-in user without a ticket: schedule and sign-ups](0004-programme-across-convention-scales/wireframes/j02-signed-in-user-without-a-ticket-schedule-and-sign-ups.html)          | Nordcon: Igor Sitko; Fantasmagoria: Nela Kruszyna, and Ida Zięba for a child without an account; Dni Fantastyki: Wanda Cyran; Pyrkon: Tymek Sowiński                                     | 23      | 19     |
| [J03. Attendee with a ticket: tokens, lottery, the door](0004-programme-across-convention-scales/wireframes/j03-attendee-with-a-ticket-tokens-lottery-the-door.html)                      | Fantasmagoria: Tymek Szyszka; Dni Fantastyki: Hela Dudek; Pyrkon: Weronika Ryś, and Kuba Jaskier linking an eBilet ticket. No Nordcon row: a ticket changes no Nordcon screen            | 25      | 25     |
| [J04. Proposer and candidate: from proposal to decision](0004-programme-across-convention-scales/wireframes/j04-proposer-and-candidate-from-proposal-to-decision.html)                    | Nordcon: Dawid Roszak; Fantasmagoria: Ada Jarząb; Dni Fantastyki: Magda Sowa (proposer), Agata Rój (candidate); Pyrkon: Leszek Grot                                                      | 26      | 23     |
| [J05. Speaker: invitation, confirmation, the day](0004-programme-across-convention-scales/wireframes/j05-speaker-invitation-confirmation-the-day.html)                                    | Fantasmagoria: Iga Wrzos; Dni Fantastyki: Michał Rydz; Pyrkon: Lena Cis. No Nordcon row: its speakers confirm by email outside OPOS                                                      | 16      | 17     |
| [J06. Programme person without an account: claim or stay a name](0004-programme-across-convention-scales/wireframes/j06-programme-person-without-an-account-claim-or-stay-a-name.html)    | Nordcon: Tadeusz Lipa; Fantasmagoria: Klara Jesion; Dni Fantastyki: Elena Varga, and the owner of a mistyped address. No Pyrkon row: everyone in its programme has an account            | 13      | 10     |
| [J07. Door volunteer (gżdacz): what the door can check](0004-programme-across-convention-scales/wireframes/j07-door-volunteer-gzdacz-what-the-door-can-check.html)                        | Nordcon: Zosia Kmin; Fantasmagoria: Antek Leszczyk; Dni Fantastyki: Weronika Gaj; Pyrkon: Bruno Sad                                                                                      | 16      | 14     |
| [J08. Info-desk volunteer: answering from the portal](0004-programme-across-convention-scales/wireframes/j08-info-desk-volunteer-answering-from-the-portal.html)                          | Nordcon: Zosia Brzeg; Fantasmagoria: Tymek Grusza; Dni Fantastyki: Lila Kmieć; Pyrkon: Bruno Jawor                                                                                       | 14      | 10     |
| [J09. Org with programme read: seeing without acting](0004-programme-across-convention-scales/wireframes/j09-org-with-programme-read-seeing-without-acting.html)                          | Fantasmagoria: Weronika Lipka; Pyrkon: Hanna Pióro. No Nordcon or Dni Fantastyki row: nobody holds programme read there                                                                  | 10      | 8      |
| [J10. Programme lead: setting up the edition](0004-programme-across-convention-scales/wireframes/j10-programme-lead-setting-up-the-edition.html)                                          | Nordcon: Kamila Bryza; Fantasmagoria: Weronika Sosna; Dni Fantastyki: Ola Szpak; Pyrkon: Agata Rdest                                                                                     | 15      | 12     |
| [J11. Programme lead: building and publishing](0004-programme-across-convention-scales/wireframes/j11-programme-lead-building-and-publishing.html)                                        | Nordcon: Kamila Bryza; Fantasmagoria: Weronika Sosna; Dni Fantastyki: Ola Szpak; Pyrkon: Agata Rdest                                                                                     | 26      | 22     |
| [J12. Programme lead: during the convention](0004-programme-across-convention-scales/wireframes/j12-programme-lead-during-the-convention.html)                                            | Nordcon: Kamila Bryza; Fantasmagoria: Weronika Sosna; Dni Fantastyki: Ola Szpak; Pyrkon: Agata Rdest                                                                                     | 17      | 12     |
| [J13. Block, zone and track coordinator: my part of the programme](0004-programme-across-convention-scales/wireframes/j13-block-zone-and-track-coordinator-my-part-of-the-programme.html) | Nordcon: Kasia Rybka (Talks track); Dni Fantastyki: Igor Kos (Pop culture block); Pyrkon: Marta Wilk (two zones), and Ewa Kruk (Literature Zone). No Fantasmagoria row: it has no blocks | 16      | 17     |
| [J14. Head: the convention's owner](0004-programme-across-convention-scales/wireframes/j14-head-the-convention-s-owner.html)                                                              | Nordcon: Henryk Dorsz; Fantasmagoria: Łucja Kmiecik; Dni Fantastyki: Bogna Rzepka; Pyrkon: Kinga Orlik, and Renata Bluszcz, an org with settings write                                   | 21      | 17     |
| [J15. Tickets org: where tickets touch the programme](0004-programme-across-convention-scales/wireframes/j15-tickets-org-where-tickets-touch-the-programme.html)                          | Fantasmagoria: Nadia Rokita; Pyrkon: Kornel Wapień. No Nordcon or Dni Fantastyki row: no tickets org and no ticket rule there                                                            | 6       | 5      |
| [J16. Platform admin: suspend, restore, delete](0004-programme-across-convention-scales/wireframes/j16-platform-admin-suspend-restore-delete.html)                                        | Pyrkon: the platform admin, with what its attendees and team then see                                                                                                                    | 10      | 7      |

Two screens of sections 1–17 appear in no journey: `ab-dni-form` (the item form is walked at
Nordcon and Pyrkon) and `ab-dni-allday` (a display rule, not a step of any role); nor do the four
Worldcon screens, which no role meets.

### Clickable prototype

Open the [single HTML file](0004-programme-across-convention-scales/prototype/index.html) locally.
Choose a convention, stage and role on Start. The menu exposes the tasks for that role.
Use Find an item, Timetable, Rooms and directions or the Speaker index to reach a published
occurrence. My schedule brings together likes and confirmed places. Programme drafts opens
the item list and an editor. The release desk handles dependencies and urgent moves.
The [UI coverage index](0004-programme-across-convention-scales/ui-coverage.md) maps
the November screens and journeys to their current scope.

Start a guided task using [Scenarios](0004-programme-across-convention-scales/prototype/index.html#/pilot/guide)
and the [use-case index](0004-programme-across-convention-scales/use-cases.md). The simulator
switches viewpoints without authentication. Start on the full platform or choose MVP 1 to
MVP 4. Each convention and stage has its own sample. A task sets the stage and keeps
the selected convention. From MVP 3, [Booking examples](0004-programme-across-convention-scales/prototype/index.html#/pilot/practice)
lets TP-11, TP-14 and authorised coordinators compare all three booking rules at any
of the seven conventions. UC-21 to UC-23 select the rule for the duration of the guide.
The three additional examples keep separate results outside the four A03 readiness checks.
Use Test persona to continue as another person. Navigation never grants rights. Confirm
Reset pilot before a fresh run in the current sample. Changes stay in memory.
A reload or a fresh November journey resets the fixture. The bar switches language and viewport. The detailed rehearsal at the
[release desk](0004-programme-across-convention-scales/prototype/index.html#/pilot/release)
also links to the earlier walkthroughs for comparison. Their screen tags and clocks describe a November
comparison. Each manual appearance can receive a separate linking invitation on the
full platform. Historical flows for bulk editing, invitations and scanners explore alternatives.

#### What to verify between roles

The [handover checks](0004-programme-across-convention-scales/use-cases.md#handover-checks)
exercise the working proposals alongside the agreed decisions. The following fixture choices
make the boundaries observable. They leave the production rules with their domain owners.

- **Publication.** MVP 1 edits a place label. From MVP 2, distinguish rooms by ID and
  building even when names match. Check the destination, capacity and access instructions
  together. A local exception to an ongoing spreadsheet or partner source applies to one
  release. Check the current editor's grants at publication, including every booking effect.
  A saved entry rule carries its method, limit and deadline. Disabled methods require review.
- **Public copies.** Open [W-17](0004-programme-across-convention-scales/prototype/index.html#/pilot/item/W-17)
  in the same rehearsal after a move and after cancellation. A new browser starts with the
  original sample. A cached visit retains its route until refresh. Use the edition version
  on the public TSV to spot edits made since export. Import only the ID and title as content.
  Preserve the submitted language and the public speaker credit on an independent talk.
- **Participation.** Every invitation refers to one cast entry. A correction can be
  accepted or closed while the accepted role stays in place. Changing the edition text
  under an existing version generates a distinct revision. In the review exercise the
  author explicitly widens the audience for earlier private text. Rating changes preserve
  outstanding reports. Move the test clock across the [rating deadline](#rating-window)
  after closing the edition. Compare a cancellation with a pause, a completed workshop
  and an [interruption](#reviews-after-cancellation-or-interruption) on the same slot.
- **Reports.** Follow the original item link, choose a room or start from a booking.
  Compare the public context with the verified reference preview. Check the recipient,
  reply channel and personal history independently. A change to a case leaves the
  published programme, room counts and reviews untouched.
- **Admission.** A01 shares an allowance across tickets. Each ticket keeps its own days
  and status. A02 keeps a separate balance through handoff. Recheck the relevant day at
  booking, a proposed move, promotion and entry. Releasing a guarantee changes the count.
  A queue outcome remains visible after a missed call. Clear outstanding manual entries
  before closing. W-17 attendance and the R-12 shift are separate grants. An approved
  talk needs its own TP-10 assignment and handover. Pending requests stay off the list.
- **Draws.** P-02 exercises an individual application. Use the 43 lists in UC-11 for the
  complete ranked allocation. The sample lets the coordinator close prepared lists directly
  or open a round with locked rules first. For H08, a random tie uses a separate shuffle
  per session. Current-round priority favours a first seat in the common shuffled order.
  Both apply after the three objectives. Edition priority stays the launch default.
  The original result is reproducible even when a ticket later loses eligibility. A return
  affects current places only. TP-09 sees totals by default. Reviewing and downloading
  individual lists for a dispute requires the additional grant or TP-15.
- **Evidence.** A rehearsal record carries the stage, convention and release version.
  Publishing a change or resetting the sample invalidates its result and the joint verdict.
  The download separates automated checks, observed accessibility results, blocking
  barriers and the organiser rehearsal. Browser timings measure local matching only.
  A simulated result cannot authorise opening a pilot.

## 7. What changes against docs/PRODUCT.md

Use the [dated comparison](0004-programme-across-convention-scales/develop-status.md)
to distinguish the existing product from the proposed changes.

| Boundary     | Product baseline on develop                                                                                                                                                                                       | Decision required                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Programme    | Hidden. Existing contracts and programme level retained. Likes and reviews remain in MVP.                                                                                                                         | Replace or retain each piece through accepted specs.                                                                        |
| Speaker      | The glossary refers to an account and the old API expects verified account emails.                                                                                                                                | Align A06, E01 and E02 with the contract. Keep the public name fallback.                                                    |
| Ticket       | One ticket at most per order. A forwarded order link is read-only.                                                                                                                                                | Keep the F03 booking link separate from the order link.                                                                     |
| Registration | [Checkout A3](https://github.com/opos-land/opos/blob/9bbffec430f11541d9a08b5a1a9437f6438d7f40/docs/specs/0004-checkout-and-orders.md#L400-L404) proposes one registration per account and edition. It is unbuilt. | Use F01 per attendee and edition under [0222](../adr/0222-register-the-attendee-per-edition-independently-of-the-buyer.md). |
| Access       | Edition scope. The ticket scanner is online and has its own authorisation.                                                                                                                                        | Specify A07, E03, E04 and G07 together. Room operations need separate authority.                                            |
| Scale        | At most 1,000 items per edition and 10 speakers per item in the present contract.                                                                                                                                 | Keep these defaults. Specify per-convention increases under B01 using measured capacity.                                    |
| MVP          | Rooms, block schedule, custom roles, push and offline scanning are outside it.                                                                                                                                    | Reconcile A02 stages, B05 room management from MVP 2 and review timing before accepting specs.                              |

## 8. Work order

The [implementation plan](0004-programme-across-convention-scales/implementation-plan.md)
maps each stage to proposed specs, dependencies, Playwright cases and pilot checks.

1. Confirm domain owners and rehearse the [four reference cases](#2-goal-and-the-four-conventions).
   Before implementing each stage, walk through the prototype with organisers who match
   [that stage's profiles](#11-checks-with-real-people). Separately, find a willing pilot
   organiser and agree which source holds the current programme.
2. Agree on identity, fields, visibility, item lifecycle, version boundaries and cross-tenant
   invariants. Test entry instructions and partner links alongside OPOS booking flows.
3. Use the [delivery stages](#5-the-feature-matrix) to plan releases. Carry forward tests for
   earlier stages. Apply the [review defaults](#attendee-reviews) and verify author-only
   access to ratings when no speaker has a linked account.
4. Complete the [organiser rehearsal](#11-checks-with-real-people) and the
   [accessibility checks](#programme-accessibility) before opening each stage to attendees.

## 9. Worldcon: what it breaks

**Business decision B01 · Option C · Configurable limits per convention (Q3, Q4).**
The default limits are 1,000 programme items per edition and 10 speakers per item.
An OPOS admin can raise either limit for an individual convention within the maximum
supported by performance tests. Other conventions keep their own limits.

Count each programme item ID once across published items and drafts. The rehearsal
includes ON-01 at every stage and LIT-114 from MVP 3. At capacity, allow changes to
existing items and refuse additional IDs. Check the public list and the exported
table against the same limit after publication.

Use 5,000 items in one edition and up to 50 speakers on an item as load-test targets.
Measure a representative import, publication and public programme reads before setting
the supported maxima. The test targets carry no capacity guarantee.

[LAcon V](https://www.lacon.org/programming/) reports more than 1,000 items and published a
[participant timeline](https://www.lacon.org/programming/programparticipant/) with draft review before public release. Use this to test scale,
unconfirmed cast, parallel edits and publication. Keep online attendance, membership voting
and year-specific governance outside the first attempt. The [older research](0004-programme-across-convention-scales/research.md#5-what-worldcon-stresses)
keeps the wider comparison.

## 10. Persona walkthrough: summary and link

The notes below record two synthetic November walkthroughs of the static wireframes. They are
hypotheses. The [current test personas](0004-programme-across-convention-scales/personas.md#pilot-personas) are the actors for test design.

### Walkthrough 1: sections 1–9

- **What was walked.** 23 personas, two runs each (46 transcripts), read 29 of the 34 screens of
  an earlier version of sections 1–9 as HTML, without clicking. It had fictional stand-ins for the
  small and the medium convention, with sample data leaning on sign-ups and RPG. Sections 10–17
  and the role journeys were walked in
  [walkthrough 2](#walkthrough-2-role-journeys-and-sections-1017).
- **The two runs are not independent.** Both runs of a segment got the same prompt and differed
  in one line of the persona card, so a finding from both runs is two readings of one stimulus. The
  script asked for a problem at every step, and several findings are *seeded*: they repeat a line
  of a card, the pressure situation or a step description.
- **A weight follows exposure**: it counts the personas shown a screen and does not rank the
  findings. 22 personas saw a programme list, 4 a door screen.
- **Personas** are roles without names or biographies: heads, block coordinators, zone coordinators,
  grid builders, speakers, attendees (a parent, a wheelchair user, a PJM user, indifferent
  visitors) and volunteers, spread over the four conventions. No persona held programme read only,
  led a programme above its blocks or zones, or headed a large convention; walkthrough 2 added
  those roles.

| Finding                       | Weight                 | The persona would                                                                                                                                |
| ----------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| K01 Now or the whole day      | 20, sketch defect      | see "Now" and the day lit alike, a defect of the sketch; underneath, not know whether "Now" means on now or about to start                       |
| K02 A changed item            | 14, seeded in part     | not learn of a change it needs; screens do not say who is told; at Pyrkon a swap of title or cast must notify, and a note on the door goes first |
| K03 Where                     | 15                     | not find where: no room at the small convention, no floor or direction at the medium one and DF                                                  |
| K04 Account needed            | 12, seeded in part     | see "account and ticket" in small print under the button; no sign-in screen was walked; not know whether a door ticket counts                    |
| K05 Will I get in             | 13                     | not know whether a room is full; on the list card read "free entry" as free of charge                                                            |
| K06 Finding fast              | 12                     | not find an item by its host's name or a fragment of the title                                                                                   |
| K07 Counters                  | 11, partly sketch data | misread "3 of 12" and "You have 3 tokens": no unit, no context, and the sketch's counts disagreed                                                |
| K08 Like count                | 10                     | read the like count as players, a crowd to avoid or nothing; small heads object to it being public                                               |
| K20 The child                 | 6, seeded in part      | find no way to sign up a child without an account or a phone, or to know whether a child under seven gets in                                     |
| K21 Draft, hidden, published  | 5                      | not know what goes public; "hide" as a preview or a cancellation, each one persona in one run                                                    |
| K22 Sign-up state at the door | 5, walkthrough defect  | find no state on the item page or the list card and no code for the door; the walked plan did show the state                                     |
| K26 No signal                 | 4, seeded              | need the door list and the scanner to say whether they work offline and when they were current                                                   |

The other findings (K09–K19, K23–K25) are in the personas document, together with findings from
both runs that the weights left out, what worked, and signals seen once.

| Assumption | Meaning                                                                                                                     | Votes as coded: confirms / undermines / no basis | Recounted           | The panel would say                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------- | ------------------------------------------------------------- |
| A01        | a small convention sets nothing up, and features switch on by themselves                                                    | 2 / 3 / 3                                        | 1 / 1 / 6           | setting nothing at the start, yes; switching on by itself, no |
| A02        | first come with a waiting list is enough for small and medium conventions, and large ones without sign-ups do not need them | 4 / 5 / 7                                        | not summed          | only conditionally; no basis for the large half               |
| A03        | proposals in OPOS replace forms and email                                                                                   | 2 / 10 / 0                                       | direction unchanged | the form, yes; email and phone, no                            |
| A04        | a counter is enough, and where an entitlement comes from does not matter                                                    | 2 / 3 / 5                                        | medium 2 / 0 / 2    | the counter needs context; heads need a reason for a refusal  |
| A05        | a room's accessibility as an attribute and a filter is enough                                                               | 0 / 5 / 3                                        | 0 / 4 / 4           | accessibility is also an item's, a route's and a move's       |
| A06        | a volunteer needs a list or the scanner, and no role                                                                        | 1 / 8 / 1                                        | 1 / 6 / 3           | "no role" is the cards' line; "a list is enough" fails        |

Votes are soft and not to be summed; the recount reads the stories behind them.

**Left out of the weights, in both runs.** A change on the day travels by a note on the door and a
volunteer before anyone trusts a notification ([Q17](#q17-which-channel-carries-notifications));
coordinators park doubtful proposals on the reserve list, which speakers read as a no; no trace of
who accepted, changed or turned away; the host decides at the door
([Q15](#q15-who-sees-who-signed-up)); no rule for people who did not sign up
([Q13](#q13-does-a-small-convention-need-sign-ups-in-the-first-version),
[Q14](#q14-how-does-the-waiting-list-move-up)); a ticket the system does not know
([Q20](#q20-where-do-entitlements-live)); a move that changes accessibility.

**Story against pressure.** Everywhere, a rule a persona stated would give way under pressure to a
local habit: publishing with open warnings, settling exceptions by phone, treating the reserve list
as a no. Where a screen does not say what happens next (K02, K05, K10, K15), the convention day
weighs more than planning.

### Walkthrough 2: role journeys and sections 10–17

- **What was walked.** 31 segments, two runs each (62 transcripts), walked the role journeys
  J01–J15 in their convention lanes and the screens of sections 10–17, each persona its own role
  at its own convention, at most 14 steps; J16 only through the suspended panel on the Pyrkon
  head's lane. Eight roles are new: programme read only, the leads above DF's blocks and Pyrkon's
  zones, Pyrkon's head, a tickets org, an info-desk volunteer, a proposer ending on the reserve
  list, a ground-floor door volunteer.
- **Independent runs.** The run 2 card of each segment was written apart from run 1, a persona saw
  only its card, the script and its screens, and "none" was an allowed answer (friction was "none"
  on 64% of the steps). A finding passed both runs of its convention; its weight is hits over the
  personas shown the screen, printed with the counts. 124 screens were seen by one segment, so most
  findings rest on one persona per run (*thin*). 19 seeded findings and 16 artefacts sit apart.
- **35 findings passed both runs**: 4 across conventions (X01–X04), 2 barriers, each at one
  convention, and no barrier at Nordcon or DF. Saturation was not reached; 56 of 62 personas rest on
  assumptions.

| Finding                                                                                                                                                                     | Weight (run 1, run 2)                           | The persona would                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [X02](0004-programme-across-convention-scales/personas.md#x02-acting-on-another-blocks-or-zones-item-with-nothing-showing-that-its-coordinator-knows) Another block or zone | 1.00 (3/3, 3/3), DF and Pyrkon                  | stop before editing another block's item or pressing a zone's "Send all", and phone its coordinator first; at DF every answer on A08 treats the block as a boundary |
| [X03](0004-programme-across-convention-scales/personas.md#x03-a-conflict-or-warning-count-does-not-say-what-it-counts) The conflict count                                   | 0.75 (6/6, 3/6), three conventions              | not learn from a conflict or warning count which items it means, or whether a clash was solved or only kept                                                         |
| [X01](0004-programme-across-convention-scales/personas.md#x01-a-sent-invitation-is-not-on-the-team-list-until-it-is-accepted) A pending invitation                          | 1.00 (2/2, 2/2), thin, Fantasmagoria and Pyrkon | as head, look for an invited person in the members list and not find them until they accept                                                                         |
| [X04](0004-programme-across-convention-scales/personas.md#x04-an-items-access-marks-shown-on-one-view-are-missing-on-another) Access between views                          | 0.33 (2/6, 2/6), DF and Pyrkon                  | lose the stairs, step-free, PJM or low-stimulation mark between the item, the list, the schedule and a moved item                                                   |
| F-B1 Sign-ups and the ticket, Fantasmagoria                                                                                                                                 | 1.00 (1/1, 1/1), thin                           | as head selling day tickets, find no way to tie a workshop sign-up to a ticket, and move the rule to shop text and the door (barrier)                               |
| Y-B1 The suspended panel, Pyrkon                                                                                                                                            | 1.00 (1/1, 1/1), thin                           | as head, find no reason, date or contact on a suspended panel (barrier)                                                                                             |
| Y-F1 A link into a refusal, Pyrkon                                                                                                                                          | 1.00 (3/3, 3/3)                                 | follow "Open in Tickets" or "Access" from its own settings into a refusal                                                                                           |
| F-M1 No names at the door, Fantasmagoria                                                                                                                                    | 1.00 (1/1, 1/1), thin                           | at a workshop door, see counts but no names, and find nothing in the panel                                                                                          |
| Y-M1 Who to call about a clash, Pyrkon                                                                                                                                      | 1.00 (2/2, 2/2)                                 | find neither the name nor a way to the zone organizer from a clash                                                                                                  |
| Y-C1 The token after a forfeit, Pyrkon                                                                                                                                      | 0.75 (1/2, 2/2)                                 | take "the token stays spent" after a forfeit as a second loss                                                                                                       |
| N-M1 Where a room is, Nordcon                                                                                                                                               | 0.43 (2/4, 1/3)                                 | not tell from a room's name which building it is in                                                                                                                 |
| D-M1 The reserve list's end, DF                                                                                                                                             | 0.50 (1/2, 1/2)                                 | read a reserve-list answer with no date as a no                                                                                                                     |

The other per-convention findings are in
[personas](0004-programme-across-convention-scales/personas.md#walkthrough-2-findings-per-convention).

**Against walkthrough 1.** Gone on the current screens: K04 (reading needs no account), K06, K18,
K21, K22, K23 and K24. Recurring: K03 (Nordcon's rooms without a building, DF's grid without the
floor), K11 and K19–K20 at DF, K16 as X02, K25 as X03. Half: K02 (how a change shows works, who
hears does not), K05, K10, K12, K15 and K26. The comparison row by row is in
[personas](0004-programme-across-convention-scales/personas.md#walkthrough-2-against-walkthrough-1).

**What worked across conventions**: reading without an account and a sign-in gate with "Not now";
a changed item showing old and new; a release that lists what changed and sends nothing; a bulk
send showing what goes to whom; a refusal naming whom to ask; the door state on the phone holding
without signal; a full room or closed sign-up saying why and what is left.

| Assumption | The panel would say (walkthrough 2)                                                               |
| ---------- | ------------------------------------------------------------------------------------------------- |
| A01        | askable of Nordcon only: mixed, then supported; setup is copying last year's and clearing it      |
| A02        | mixed; undermined in both runs by the head whose day tickets decide the workshops (F-B1)          |
| A03        | supported at DF in run 1, mixed elsewhere; the decision date matters more than the channel        |
| A04        | mixed; the source does not matter, the token rules do (Y-M4, Y-C1)                                |
| A05        | undermined at Pyrkon in both runs, mixed at DF (X04)                                              |
| A06        | mostly supported in the stories; the screens left the workshop door with no names (F-M1)          |
| A07        | supported in both runs; the tickets org was refused programme read (Y-M3)                         |
| A08        | supported for Pyrkon's zones; undermined for DF's filter in all four answers (X02)                |
| A09        | mixed to undermined; changes reached the personas by chat, visitors or chance                     |
| A10        | mixed; the home in Tickets, yes, but sign-ups need the ticket rule before Tickets gives it (F-B1) |

**Before a real-user test**, three screens need the canvas first (a fourth, the contradiction on
[ab-dni-full-room](0004-programme-across-convention-scales/wireframes/16-portal-sign-ups-lottery-declines-and-empty-states.html#ab-dni-full-room)
between "Likely full · Come early" and "Room full since 15:48", is fixed since the walk): the
Fantasmagoria settings tabs have no Import (F-F8); the Pyrkon no-tokens view drops the item's
low-stimulation tag and interpreter (X04); DF's status dashboard counts one warning where the grid
counts two (X03).

## 11. Checks with real people

**Business decision A10 · Option C · Pilot readiness (Q2, Q4).**

**Option 4 · Organiser involvement by stage.** Aim for two organisers per
[delivery stage](#5-the-feature-matrix), one from each profile below. The convention
names illustrate the work involved. Other conventions with similar needs qualify.

| Stage | Preferred profiles                                      | What to check with organisers                                   |
| ----- | ------------------------------------------------------- | --------------------------------------------------------------- |
| MVP 1 | Nordcon and Dni Fantastyki                              | Ease of setup, import, publication and urgent programme changes |
| MVP 2 | Dni Fantastyki and Pyrkon                               | Recruitment, speakers, scheduling and delegated permissions     |
| MVP 3 | Fantasmagoria and Pyrkon                                | Bookings, waiting lists, ticket eligibility and room entry      |
| MVP 4 | Pyrkon and a convention with an extensive RPG programme | Draws, conflicting preferences and fairness of seat allocation  |

Before implementing each stage, ask organisers to walk through the prototype using
examples from their own conventions. Identify where the proposed rules differ from
their practice and review those differences with the domain owners.

Before opening each stage to attendees, the team must meet all three conditions for
that stage and everything delivered earlier. A single organiser can complete the
dress rehearsal. All four reference cases remain mandatory regardless of who takes part.

1. Implement the agreed scope. Unit, integration and end-to-end tests pass and no known
   critical defects remain.
2. Verify [all four reference cases](#2-goal-and-the-four-conventions). Run each applicable
   scenario, including access denials and failures. Mark checks for later capabilities as
   deferred. The full platform must cover all 20 [personas](0004-programme-across-convention-scales/personas.md#pilot-personas),
   [UC-01 through UC-20](0004-programme-across-convention-scales/use-cases.md) and cases added
   by subsequent business decisions. Include the [C06 accessibility checks](#programme-accessibility)
   with a regular screen reader user at every stage.
3. Run a dress rehearsal on the working product with at least one convention organiser
   using an actual or anonymised programme. Record the observed result against each
   applicable criterion. A prototype walkthrough cannot satisfy this condition.

For MVP 1, check repeat import, manual correction, full publication and the urgent move
through to the personal schedule and staff at the old room. Check that liking an item creates
no rating. In MVP 2, verify speaker access and confirm that private ratings and averages stay
out of public views and exports. Check that an eligible attendee can still rate after
the edition ends and that the [deadline](#rating-window) stops both submissions and edits.
In MVP 3, add capacity, last-seat and door checks. Verify all three
[rating rules](#rating-eligibility) with a walk-in and a booking holder who
missed the item. In MVP 4, test conflicting preferences and draws with UC-11. Compare
allocations on anonymised demand against the agreed fairness criteria. On the full
platform, run UC-10 with the relevant options enabled and verify that public comments
remain unavailable without moderation.

| Scenario                                                                | Required outcome                                                                                                                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Import the same programme twice                                         | Zero duplicate items caused by the second import                                                                                                       |
| Reorder and retitle two runs of the same workshop                       | Each OPOS ID keeps its own link, likes and bookings even when both times change.                                                                       |
| Import a row with only an external ID                                   | Only a mapping from the same tenant, edition and source can match automatically.                                                                       |
| Import a row whose OPOS and external IDs identify different runs        | Neither run changes before the editor resolves the conflict.                                                                                           |
| Import an unidentified workshop with two similar runs                   | The editor can confirm a suggested run or create a new one. Neither run changes automatically.                                                         |
| Import one block from a larger programme                                | Missing items are reported for review. No item is cancelled or deleted and the public programme stays unchanged.                                       |
| Import a new title with a stale time in MVP 1                           | Skip the whole row and report the conflict. Keep the newer time and existing title in OPOS. Other valid rows enter the draft.                          |
| Resolve the same conflict on the full platform                          | The editor keeps the OPOS time and accepts the imported title. Other draft changes survive. Publication remains separate.                              |
| Resolve several time conflicts in bulk on the full platform             | Only the selected conflicts are resolved. Other conflicts remain available for review.                                                                 |
| Urgent room change                                                      | Within five minutes the change is public, visible in the personal schedule and handed over to staff at the old room                                    |
| Open the original link after a move in MVP 1                            | The list marks the current slot as changed. Details show both slots and the publication time. The plan and change list reflect the move.               |
| Cancel an item already in a personal schedule                           | Through the end of the edition, the link, plan and change list show the cancellation. No new booking is offered.                                       |
| Report an outdated sign on a cancelled item with reviews disabled       | The edition's chosen contact or reporting channel remains available. The cancellation and reviews stay unchanged.                                      |
| Report the same wrong room 30 times on the full platform                | One case shows 30 reports. The published room stays unchanged until an authorised correction.                                                          |
| Cancel an item after a rating was saved                                 | Further submissions and edits stop. The review leaves public views and statistics. Its moderation history survives.                                    |
| Compare an interrupted workshop with one completed early                | Only the incomplete workshop restricts feedback to private use and marks it as interrupted, regardless of elapsed time.                                |
| Return after two releases on the full platform                          | The last-visit filter shows intervening changes. The item history shows both published changes and no draft.                                           |
| Close an edition with the public archive disabled                       | Keeping the editorial release history does not expose a public archive.                                                                                |
| Import two rooms with the same name in different buildings in MVP 1     | The public programme and personal schedule distinguish both rooms by building, even without optional directions.                                       |
| Move an item to another floor in MVP 2                                  | After publication both views show the new room and directions. Missing accessibility information is explicit. No old directions remain.                |
| Find a shared location on the full platform                             | The programme and convention map identify the same destination. An attendee can use an accessible route and written directions.                        |
| Urgent correction in MVP 1                                              | The public version includes only the correction. Unrelated draft edits on the same and other items remain private and available for later work.        |
| Room swap in MVP 1                                                      | Publishing one move alone is blocked. Both moves appear together after a valid full release.                                                           |
| Two editors change the same slot in MVP 1                               | The second save shows both versions and preserves the newer edit. An urgent release cannot bypass an unresolved conflict on that slot.                 |
| Leave a room lock idle in MVP 2                                         | Another editor can view the room, work elsewhere and edit the room after expiry. A stale save cannot overwrite the intervening edit.                   |
| Lock Saturday morning on the full platform                              | A second editor can schedule Sunday in the same room. The overlapping interval stays locked. Editors can escalate an unresolved conflict.              |
| Selective publication on the full platform                              | A selected block or group includes all required changes and exposes no unrelated draft.                                                                |
| Save a draft with an impossible time in MVP 1                           | The draft is saved. Neither a full release nor an urgent correction can publish that time. The public version stays unchanged.                         |
| Schedule overlapping items with identical speaker names                 | Names alone trigger a warning. From MVP 2, a confirmed match to the same speaker blocks publication.                                                   |
| Schedule two sessions in the same room in MVP 2                         | Overlap blocks publication for an exclusive room, including required turnover. Shared use alone does not block publication.                            |
| Move W-17 to a room with 12 places under the MVP 3 default              | All 16 confirmations and four waiting positions survive. New bookings and promotions pause. Even an urgent move is blocked.                            |
| Enable a draw after sign-ups open                                       | The change is refused for existing sign-ups. A warning override cannot remove a guarantee.                                                             |
| Apply a preannounced draw for a four-place shortfall                    | Four of the 16 confirmed holders lose their places and receive notice and compensation. The four waiting positions stay separate.                      |
| Apply a permitted overbooking policy to W-17                            | At most 12 places are guaranteed. Four are conditional. The four waiting attendees stay in the queue. The room never admits more than 12 people.       |
| Attempt a capacity exception without permission or a reason             | The move remains blocked. An authorised exception with a reason leaves a record and notifies affected attendees.                                       |
| Require a reason for a short transfer on the full platform              | Publication waits for a reason. The accepted exception is recorded and cannot bypass G04.                                                              |
| Two simultaneous requests for the last seat                             | Exactly one confirmation                                                                                                                               |
| Book at the information desk, then link the badge to a verified account | The attendee books without an email address or login and keeps the same reservation and allowance after linking.                                       |
| Pass booking access to the intended attendee in MVP 3                   | The attendee can use the separate booking link without an account. The buyer's order preview cannot change bookings. Ticket ownership stays unchanged. |
| Recover access at the information desk in MVP 3                         | After verification the attendee keeps their reservations, queue positions and allowance.                                                               |
| Switch between attendees on the full platform                           | A verified guardian or delegate acts only for the selected attendee. Other attendees' reservations, limits, tokens and preferences stay unchanged.     |
| Revoke a delegation on the full platform                                | The delegate loses access. The history records the revocation and the attendee retains all bookings.                                                   |
| One parent buys tickets for three children                              | Each child has a separate edition identifier and booking history. A shared buyer does not merge registrations.                                         |
| Link two day tickets to the same attendee                               | One registration remains. Each ticket supplies its own valid days. No existing booking or waiting position is duplicated.                              |
| Accredit a guest without a ticket or account                            | The guest has an edition identifier and can use a physical badge. No virtual ticket or shop order is created.                                          |
| View a speaker contact in MVP 2                                         | The assigned coordinator and an org with a contact grant leave a history entry. Programme read or write alone reveals nothing.                         |
| Try the same contact in another edition or tenant                       | Access is denied in both cases. No contact appears in an MVP 2 export.                                                                                 |
| Use a block contact grant on the full platform                          | Contacts outside the grant stay hidden. Viewing does not grant export rights. OPOS can relay a message without revealing the address.                  |
| Enter a speaker with an existing account email in MVP 2                 | The entry stays separate. No invitation is sent and the account gains no speaker rights.                                                               |
| Accept a linking invitation on the full platform                        | Only the invited appearance becomes accessible. The slot stays unconfirmed. Earlier private comments remain hidden by default.                         |
| Replace a speaker                                                       | Speaker permissions match the revised cast and the agreed visibility rules for private comments                                                        |
| Lose connectivity at the door                                           | Staff can continue under the agreed fallback procedure                                                                                                 |
| Change a format default before opening                                  | The preview includes inheriting items only. Overrides and open sign-ups survive the change.                                                            |
| Switch LIT-114 to free entry                                            | Holders retain priority to 13:50. Close and notify the waiting list. No automatic token refund occurs.                                                 |
| Distribute a corrected partner item                                     | Each public copy carries the release number and cancellation status. The person responsible confirms its update separately from participant notices.   |
| Confirm the cast on a team item                                         | A coordinator's readiness check cannot grant an unaccepted role. A move resets slot confirmations and a name correction does not.                      |
| Transfer a ticket, then delete the old account                          | The former holder loses control. The new holder has no prior private data. A valid booking on another attendee's ticket survives.                      |
| Attempt a roster export with room access only                           | The export is refused. A designated coordinator's authorised export leaves a record.                                                                   |
| Lose the network before handover is acknowledged                        | Staff hold disputed places and refer the handover to the coordinator.                                                                                  |
| Reach the arrival deadline with an online queue                         | Only the physical queue now fills released seats. A checked-in holder consumes no additional door seat.                                                |
| Close a ranked window with late arrivals and a game below minimum       | Only eligible lists at closing enter the draw. Recruit walk-ins without rerunning it. A cancellation restores the allowance.                           |
| Compare two otherwise valid allocations                                 | Prefer more distinct players, then first choices, then occupied places. A speaker cannot win a game while presenting.                                  |
| Break a tie in MVP 4 after a previous draw                              | With all three H04 totals equal, the attendee who missed out has priority over one without priority. A win resets that priority.                       |
| Compare allocations with different first-choice totals                  | With equal coverage, the higher first-choice total wins even if a previously unsuccessful attendee would benefit from the other result.                |
| Start another edition or switch conventions                             | Neither the attendee's priority nor their draw history influences the new allocation.                                                                  |
| Replay an unresolved tie after coordinator approval                     | The recorded draw order reproduces the same result. No duplicate booking or second priority update occurs.                                             |
| Simulate category policies on the full platform                         | Organisers can compare results without changing live awards or priority history.                                                                       |
| Delete one speaker account on a panel                                   | Access and account-only details disappear. The item and remaining cast survive. Orders supply no replacement contact.                                  |
| Withdraw voluntarily after the token cutoff                             | The seat becomes available without crediting a token. A retry cannot release it twice.                                                                 |

Ask the editor to replay the last actual room change with anonymised before and after copies.
Identify the editing authority, the people who needed to know, the lag to each external channel
and what happened to reservations. Repeat with a speaker, an attendee using a screen reader,
a door volunteer with a printed list and the guardian of a child without an account.

For [UC-18](0004-programme-across-convention-scales/use-cases.md#uc-18--reach-people-after-a-move),
ask the attendee using a screen reader to find the change in their personal schedule,
identify the previous and current times and rooms, find directions when available and
return to the same place in the filtered schedule. From MVP 3, have them verify that
their confirmed booking survived the move.

A suggested rehearsal sample has 30 rows, two identical titles, one repeated workshop, one late
addition, one concurrent edit and a cancellation. Record partner delays separately. The criteria
above are acceptance targets. Prototype walkthroughs alone cannot establish pilot readiness.

## 12. Risks

A cached plan can outlive a room change. A duplicate display name can cause false collision
warnings. An unexpected transfer can leave a stale booking. Two operators can fill the same
place. A well-filled room can hide an unfair result for players. Use UC-12–20 to turn each
into an explicit owner decision and a negative test before implementation.

## 13. Open questions

The [decision guide](#decision-guide) distinguishes agreed choices from working defaults.
The following answers connect the operational questions to the relevant rules and test cases.
Business decision IDs are separate from the historical assumption IDs in sections 6 and 10.
Product constraints are identified in section 7.
References to UC numbers lead to the [test catalogue](0004-programme-across-convention-scales/use-cases.md).

### Ownership and scope

#### Q1. Who owns the programme and attendee registrations?

**Decision A01, option D.** The [bookings domain](#49-entitlements-and-the-module-border)
ships alongside the programme in MVP 3. [Decision F01, option C](#registration-and-booking-access)
gives each attendee one registration per edition. The tickets module determines eligibility.
Use [F01 for B1](../specs/0048-attendee-identity-and-entitlements.md) in place of the
unimplemented [checkout proposal](#7-what-changes-against-docsproductmd).

#### Q2. Which convention is the pilot?

**Decision A03, option E.** [All four reference cases](#2-goal-and-the-four-conventions)
are required for MVP validation. The choice of a live pilot partner remains open.
None of the four organisers has committed to a pilot. [A10](#11-checks-with-real-people)
targets two organisers per stage and requires a dress rehearsal on the working product
with at least one before opening that stage to attendees.

#### Q3. Is Worldcon ever a customer, or only a stress test?

**Decision B01, option C.** Worldcon serves as a [scale test](#9-worldcon-what-it-breaks)
only. The four reference cases under A03 remain unchanged. UC-04.

#### Q4. What enters the MVP?

**Decision A02, staged delivery option C.** [MVP 1](#5-the-feature-matrix) covers import,
manual corrections, publication, the public programme, likes and a personal schedule. The full
target includes recruitment, scheduling, bookings, room entry and advanced allocation in MVP 2–4.
[Decision B05, option D](#shared-locations) starts with building and room names in MVP 1.
MVP 2 adds a room directory. The full platform shares locations across modules.
[Decision B06, option E](#publication-checks) separates saving a draft from publishing it.
Time checks and text warnings start in MVP 1, verified conflicts in MVP 2 and booking
protection in MVP 3. Configurable rules retain these defaults. UC-02, UC-05, UC-16.
Section 7 identifies differences from the current product baseline.

### The model

#### Q5. Where does a programme person live?

**Decision A06, option E.** [Self-submission and manual entry](#45-programme-person) are
independent in MVP 2. Later, a verified account can accept a coordinator's invitation for
one appearance. E01 starts with the display name alone. E07 preserves the item for review
after a speaker deletes their account. UC-05–06, UC-10, UC-19.

#### Q6. Which release model?

**Decision A04, option E.** [MVP 1](#46-programme-release) publishes full versions and allows
urgent corrections to one published item. The full platform adds selective publication by
change, group or block with automatic dependency checks. [A07](#411-roles) governs publication
rights. UC-01–03, UC-06.

[Decision B07, option E](#concurrent-editing) protects newer edits from MVP 1. MVP 2 adds
editor presence and temporary room locks. The full platform supports real-time collaboration,
time-range locks and escalation to a coordinator. UC-01, UC-04, UC-16.

[Decision B08, option D](#48-notifications) defines what attendees see after a release,
including corrections and cancellations. UC-01, UC-18, UC-19.

[Decision G04, option D](#capacity-shortfalls) protects confirmed bookings from MVP 3
and governs any later exceptions to the capacity check. UC-02.

#### Q7. How does an item keep its identity across imports?

[Decision A05](#programme-source) sets the authoritative source per edition.
[B02](#repeat-occurrences-and-moves) gives each run its own identity and preserves it when
the run moves. [Decision B03, option D](#item-identity-across-imports) applies from MVP 1.
Use the OPOS ID first, then a known external ID scoped to the tenant, edition and source.
An editor resolves conflicting IDs and confirms any match based on similarity.
[Decision B04, option D](#import-conflicts-and-missing-rows) keeps missing items unchanged.
MVP 1 skips and reports conflicting rows. The full platform adds field-by-field and bulk
resolution in the draft. UC-04.

#### Q8. What scope does field visibility have?

**Decision E03, option E.** Separate public information, [speaker contacts](#410-personal-data),
technical notes and assessment. Check assignment or a separate grant on every contact read
and record access from MVP 2. Block restrictions follow on the full platform. UC-05, UC-13, UC-15.

#### Q9. What does the speaker recruitment switch cover?

[D01–D07](#43-building-spectrum) start with self-submissions and role applications in
MVP 2. External forms and manual entry remain possible. Keep contacts with the specific
proposal. Applicants contact the team to change or withdraw a submitted proposal. UC-15.

#### Q10. Who turns switches on and off?

**Decision A07, option E with A by default.** Programme write allows configuration and
publication in MVP 1 and by default thereafter. [Independent grants](#411-roles) separate
the two. Only an edition-wide configuration grant permits changing settings in that model.
[B11 and G05](#41-switches) distinguish inherited settings from active reservations.
UC-01, UC-12, UC-13.

#### Q11. Is a block a filter or a boundary?

**Decision A07.** A block is a filter in MVP 1 and by default thereafter. Once available,
an explicit [block grant](#411-roles)
limits the corresponding action to the selected blocks. UC-13.

#### Q12. Can reviews be turned off per edition?

**Decision C07–C11, option D with A at launch.** [Attendee reviews](#attendee-reviews) start
with likes and the personal schedule in MVP 1. Private ratings follow in MVP 2. The full
platform lets each edition configure reviews. [C08, option 4](#rating-eligibility) allows
any signed-in user to rate by default. From MVP 3, organisers can require verified
participation in the edition or confirmed attendance at the item. The default
[rating window](#rating-window) runs from the scheduled end of each occurrence through
the seventh day after the edition ends. [Cancelled items](#reviews-after-cancellation-or-interruption)
accept no reviews. Interrupted items that remain incomplete accept private feedback only.
[Organisational problems](#413-organisational-problems) can be reported independently.
Apply [S5](../specs/0046-private-programme-ratings.md#changes-to-the-cast) for changes to score access
and [F9](../specs/0069-review-configuration-and-moderation.md) for comment moderation. UC-10, UC-19.

### Seats

#### Q13. Does a small convention need sign-ups in the first version?

**Decisions A02 and A08.** [MVP 3](#5-the-feature-matrix) introduces OPOS bookings and
MVP 4 adds ranked preferences and draws. The default for every edition is entry without a
sign-up for the item, regardless of convention size. Organisers can
[configure entry by edition, format and item](#42-seat-ladder-and-allocation-method).
UC-08–09, UC-12, UC-23.

#### Q14. How does the waiting list move up?

[G01–G03](#seat-pools-and-waiting-lists) promote the first eligible person automatically
in the second R-12 pool until handover. [G08 and G09](#room-handover-and-admission) move
control to one operator. Only the physical queue applies after the published arrival
deadline. UC-08, UC-09, UC-20.

#### Q15. Who sees who signed up?

[F03](#booking-access-and-delegation) limits each view to the selected attendee and
the authority to act for them. [G06 and G10](#room-handover-and-admission) give the
speaker a count by default and the operator evidence for the assigned item.
[E04](#exports-and-retention) governs private exports. UC-07, UC-09, UC-13.

#### Q16. What happens to sign-ups when an item moves to a smaller room?

**Decision G04, option D with A at launch.** [Protect confirmed places](#capacity-shortfalls)
in MVP 3 and by default thereafter. In the [W-17 rehearsal](#1-a-concrete-example-dni-fantastyki-from-proposal-to-a-live-move),
preserve 16 confirmations and four waiting positions while the move is blocked.
On the full platform only a policy announced before sign-ups can allow a compensated
draw or conditional overbooking. Physical capacity always applies. UC-02, UC-09.

### Changes

#### Q17. Which channel carries notifications?

[B08 and C03–C05](#48-notifications) cover the item, plan, change list, cast and
confirmed attendees. For reminders choose off, portal only or portal plus email.
Sending completes the individual notice. Check the old door sign
and [partner copies](#partners-and-public-copies) separately. UC-01, UC-18.

#### Q18. Does a like subscribe to changes?

[C01 and C03](#48-notifications) keep overlapping likes in the plan. A like alone
neither guarantees a seat nor subscribes the attendee to reminders. UC-03.

#### Q19. Does an online item show the viewer's time?

[C01 and C02](#48-notifications) use the convention's time and time zone. Show the
item language independently of the interface language. A second time zone can wait.

### Entitlements and tickets

#### Q20. Where do entitlements live?

**Decision A09, option E.** Each booking belongs to the [attendee in the edition](#attendee-identity-and-booking-rights).
[Decision F01, option C](#registration-and-booking-access) keeps one registration for
that attendee across tickets and badges. [Decision F03, option D](#booking-access-and-delegation)
starts with account and email access, handover and on-site help. The full platform adds
online guardians and revocable delegation. [F05 and F07–F10](#eligibility-and-changes)
cover validity, age conditions, manual sales, test mode, transfers, cancellations and
account deletion. UC-07, UC-13, UC-14, UC-17.

#### Q21. Which entitlement types exist?

[F11 and F12](#eligibility-and-changes) distinguish active caps, single uses and tokens.
Voluntary withdrawal after the cutoff returns no token. G05 requires an explicit settlement
decision on a change of method. H03 sets choice and award limits per edition. UC-12, UC-17.

#### Q22. Where does the speaker discount rule live?

[D10 and D11](#45-programme-person) keep contribution checks, codes and prior purchases
manual. Separate contribution from stage time and setup. The tickets owner controls discounts.

#### Q23. Does OPOS replace Pyrkon's app and eBilet, or feed them?

[A05](#programme-source) allows a partner to supply the programme or receive a published
release. [B09 and B10](#partners-and-public-copies) identify the responsible editor and
the copy to distribute. Agree each integration separately. UC-04, UC-18.

### People

#### Q24. An invited co-host who has not accepted

[D08, D09 and D12](#45-programme-person) separate an invitation, acceptance of a role,
an individual slot reply and the coordinator's cast confirmation. An unanswered invitation
gives no rights. UC-06.

#### Q25. Which personal data of programme people is collected and shown?

**Decision E03, option E.** A self-submission requires explicit sharing for the edition.
A manual entry requires only a display name. [Contact access](#410-personal-data) is
independent of programme read. E01 starts without profile links, photos or automatic
biographies. [E05 and E07](#exports-and-retention) cover retention and account deletion.

### On site

#### Q26. What is the printed programme?

[B10](#partners-and-public-copies) provides a numbered public export. The organiser
typesets the booklet. [C05](#48-notifications) covers the dated notice at the old door
and directions to the new room. UC-18.

#### Q27. Does the portal work without signal?

[C05](#48-notifications) shows the age of a cached copy. [G08](#room-handover-and-admission)
allows a manual fallback only after acknowledged handover. Never promise places from
a stale counter. UC-09, UC-18.

#### Q28. What accessibility does the portal itself meet?

[Decision C06, option 4](#programme-accessibility) sets WCAG 2.2 Level AA as the target
for the programme from MVP 1. Each pilot requires independent completion of the applicable
journeys. The full audit precedes the first general release and follows substantial
interface changes.

[Decision B05, option D](#shared-locations) covers physical access. Check directions and
accessibility information after a published room change, including the route to the new
room once the shared map is available. UC-03, UC-16, UC-18.

### Roles and the team

#### Q29. Which permission creates, edits and merges a programme person?

[E02 and A06](#45-programme-person) allow the edition editor or scoped cast manager to
maintain separate manual entries. Only an authorised coordinator can invite a speaker to
link an appearance. Linking never merges duplicates. UC-05, UC-06, UC-13.

#### Q30. Who presses "Room full" at the door, when volunteers hold no role?

[G07](#room-handover-and-admission) reserves this action for the assigned room operator.
Verify [visitor reports](#413-organisational-problems) before acting. Their number
cannot change a room's status. Ticket permissions alone confer no room rights.
UC-09, UC-13, UC-18.

#### Q31. Who assesses and who decides on a proposal, and what does a team member in its cast see?

[D04 and D07](#43-building-spectrum) allow one authorised decision maker. A candidate
cannot read private assessments by participating in the cast. Use another authorised
decision maker for the candidate's own application. UC-15.

#### Q32. What does an export hold, and may programme read take it?

[B10](#partners-and-public-copies) exports only public versions. [E03 and E04](#410-personal-data)
require a designated coordinator, explicit permission and a usage record for private
exports. Programme read alone is insufficient. No contact export in MVP 2. UC-13.

#### Q33. Who sets up a room scanner: Tickets alone, or the programme too?

[G07 and G08](#room-handover-and-admission) put room assignments and handover under
the head and programme coordinator. A convention ticket scan cannot check someone into
a room. UC-09.

#### Q34. Who enters the items of partners?

[B09](#partners-and-public-copies) gives the edition editor responsibility for the item,
booking provider and update contact. The partner submits corrections for confirmation.
UC-04, UC-13.

#### Q35. What does an edition look like after it ends?

[B08](#48-notifications) and [E05–E07](#exports-and-retention) preserve the final
schedule, cancellations and permitted reviews while the edition is public. Close new
bookings and hide expired codes. Eligible users can still submit and edit ratings until
the [rating window](#rating-window) closes. An archive of earlier releases is optional.
Apply the approved retention periods and account deletion rules. UC-10, UC-19.

#### Q36. A lottery: who sets it on an item, when is it drawn, what does the team see?

[H01–H07](#ranked-choices-and-draws) assign the window and method to an authorised
coordinator. Freeze eligible lists and maximise distinct recipients, first choices and
then seat use. [Decision H08, option E with B at launch](#allocation-ties) gives priority
to previously unsuccessful attendees in the same edition only on a tie. A win resets
priority in MVP 4. Record the draw and coordinator approval. Under H09 and H10, show
players their own results and coordinators aggregate outcomes. Test a below-minimum
game with walk-ins and a decision deadline. UC-11, UC-13.
