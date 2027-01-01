# Programme UI coverage

This index compares the [historical screen inventory](../0004-programme-across-convention-scales.md#6-screens-index)
with the [current brief](../0004-programme-across-convention-scales.md#decision-guide).
A row identifies the current task or the boundary that replaced a historical concept.
An entry is not a claim that two screens are identical. The older data and November links
remain a separate comparison. No current task needs that comparison.

## Starting points

Open [Start](prototype/index.html#/pilot/home) in a single tab. Select the convention,
stage and test role. Use [Scenarios](prototype/index.html#/pilot/guide) to practise
a handover. A direct link uses the current permissions. Opening the file in another
tab starts a fresh sample. Use the role menu to return to the same task as another
person. An unavailable action should remain unavailable through a direct link.

The 20 primary cases cover the questionnaire. [Eight additional tasks](use-cases.md#additional-guided-tasks)
explore booking variations and role changes. The extra profiles use existing grants.
Check the published timetable and the list with the same item, verify the draft as a
different editor and follow its public link after publication. The release desk carries
the live correction exercise. All 28 tasks keep the selected convention.
From MVP 3, use [Booking examples](prototype/index.html#/pilot/practice) as TP-11 or TP-14
to compare the active limit, later queue and confirmation on the same convention. Use
TP-09 for the coordinator steps. End the guide before changing rules manually.

## Screen index

| Historical key             | Current entry                                        | Case          | Current behaviour or scope                                            |
| -------------------------- | ---------------------------------------------------- | ------------- | --------------------------------------------------------------------- |
| ab-small-list              | [explore](prototype/index.html#/pilot/explore)       | UC-03         | Programme list, filters and item links                                |
| ab-medium-list             | [explore](prototype/index.html#/pilot/explore)       | UC-03         | Programme list, filters and item links                                |
| ab-dni-list                | [explore](prototype/index.html#/pilot/explore)       | UC-03         | Programme list, filters and item links                                |
| ab-pyrkon-list             | [explore](prototype/index.html#/pilot/explore)       | UC-03         | Programme list, filters and item links                                |
| ab-small-item              | [programme](prototype/index.html#/pilot/programme)   | UC-03         | Item, plan and available entry method                                 |
| ab-medium-item             | [programme](prototype/index.html#/pilot/programme)   | UC-03         | Item, plan and available entry method                                 |
| ab-dni-item                | [programme](prototype/index.html#/pilot/programme)   | UC-03         | Item, plan and available entry method                                 |
| ab-pyrkon-item             | [programme](prototype/index.html#/pilot/programme)   | UC-03         | Item, plan and available entry method                                 |
| ab-medium-plan             | [agenda](prototype/index.html#/pilot/agenda)         | UC-03         | Bookings and likes                                                    |
| ab-dni-proposal            | [people](prototype/index.html#/pilot/people)         | UC-06         | Submission and speaker participation                                  |
| ab-dni-speaker             | [people](prototype/index.html#/pilot/people)         | UC-06         | Submission and speaker participation                                  |
| ab-pyrkon-plan             | [agenda](prototype/index.html#/pilot/agenda)         | UC-17         | Plan and entitlement                                                  |
| ab-small-desk              | [access](prototype/index.html#/pilot/access)         | UC-07         | Information desk verification                                         |
| ab-medium-door             | [door](prototype/index.html#/pilot/door)             | UC-09         | Assigned room and handover. Ticket scanning stays separate.           |
| ab-pyrkon-scanner          | [door](prototype/index.html#/pilot/door)             | UC-09         | Assigned room and handover. Ticket scanning stays separate.           |
| ab-small-settings          | [settings](prototype/index.html#/pilot/settings)     | UC-12         | Stage and edition settings for the four samples                       |
| ab-medium-settings         | [settings](prototype/index.html#/pilot/settings)     | UC-12         | Stage and edition settings for the four samples                       |
| ab-dni-settings            | [settings](prototype/index.html#/pilot/settings)     | UC-12         | Stage and edition settings for the four samples                       |
| ab-pyrkon-settings         | [settings](prototype/index.html#/pilot/settings)     | UC-12         | Stage and edition settings for the four samples                       |
| ab-small-form              | [editor](prototype/index.html#/pilot/editor)         | UC-01         | Item draft and publication                                            |
| ab-dni-rooms               | [release](prototype/index.html#/pilot/release)       | UC-16         | Room directory and schedule checks                                    |
| ab-dni-form                | [editor](prototype/index.html#/pilot/editor)         | UC-01         | Item and draft with separate booking settings                         |
| ab-pyrkon-form             | [editor](prototype/index.html#/pilot/editor)         | UC-01         | Item and draft with separate booking settings                         |
| ab-medium-import           | [import](prototype/index.html#/pilot/import)         | UC-04         | Preview and import. Export from Changes.                              |
| ab-dni-proposals           | [people](prototype/index.html#/pilot/people)         | UC-15         | Scoped application assessment                                         |
| ab-pyrkon-proposals        | [people](prototype/index.html#/pilot/people)         | UC-15         | Scoped application assessment                                         |
| ab-dni-grid                | [timetable](prototype/index.html#/pilot/timetable)   | UC-16         | Timetable with conflicts checked in Programme drafts and Release desk |
| ab-pyrkon-cancel           | [release](prototype/index.html#/pilot/release)       | UC-19         | Cancellation with the original item link                              |
| ab-medium-entitlements     | [access](prototype/index.html#/pilot/access)         | UC-14         | Ticket states and booking authority                                   |
| ab-pyrkon-entitlements     | [access](prototype/index.html#/pilot/access)         | UC-14         | Ticket states and booking authority                                   |
| ab-worldcon-list           | Outside delivery                                     | Outside scope | Worldcon stress example outside delivery                              |
| ab-worldcon-tabletalk      | Outside delivery                                     | Outside scope | Worldcon stress example outside delivery                              |
| ab-worldcon-hybrid         | Outside delivery                                     | Outside scope | Worldcon stress example outside delivery                              |
| ab-worldcon-casting        | Outside delivery                                     | Outside scope | Worldcon stress example outside delivery                              |
| ab-dni-people              | [directory](prototype/index.html#/pilot/directory)   | UC-05         | Published names and item links only under E01 and E02                 |
| ab-dni-guest               | [directory](prototype/index.html#/pilot/directory)   | UC-05         | Published names and item links only under E01 and E02                 |
| ab-medium-person           | [directory](prototype/index.html#/pilot/directory)   | UC-05         | Published names and item links only under E01 and E02                 |
| ab-small-person            | [directory](prototype/index.html#/pilot/directory)   | UC-05         | Published names and item links only under E01 and E02                 |
| ab-medium-changes          | [copies](prototype/index.html#/pilot/copies)         | UC-18         | Published changes and previous locations                              |
| ab-pyrkon-moved            | [copies](prototype/index.html#/pilot/copies)         | UC-18         | Published changes and previous locations                              |
| ab-dni-now                 | [explore](prototype/index.html#/pilot/explore)       | UC-03         | Now and upcoming filters                                              |
| ab-small-announcements     | [copies](prototype/index.html#/pilot/copies)         | UC-18         | Published changes and notices replace a standalone announcement feed  |
| ab-dni-room                | [venue](prototype/index.html#/pilot/venue)           | UC-25         | Room programme and written route                                      |
| ab-pyrkon-reminders        | [agenda](prototype/index.html#/pilot/agenda)         | UC-03         | Individual reminders                                                  |
| ab-dni-plan                | [agenda](prototype/index.html#/pilot/agenda)         | UC-03         | Plan without bookings in MVP 1                                        |
| ab-medium-review           | [reviews](prototype/index.html#/pilot/reviews)       | UC-10         | Rating and privacy controls                                           |
| ab-dni-speaker-profile     | [people](prototype/index.html#/pilot/people)         | UC-05         | Public credit only. No automatic speaker biography.                   |
| ab-dni-confirm             | [people](prototype/index.html#/pilot/people)         | UC-06         | Confirmation and invitation for an appearance                         |
| ab-pyrkon-speaker-schedule | [people](prototype/index.html#/pilot/people)         | UC-06         | Confirmation and invitation for an appearance                         |
| ab-pyrkon-invite           | [people](prototype/index.html#/pilot/people)         | UC-06         | Confirmation and invitation for an appearance                         |
| ab-dni-availability        | [people](prototype/index.html#/pilot/people)         | UC-16         | Availability and schedule warnings                                    |
| ab-pyrkon-perks            | [access](prototype/index.html#/pilot/access)         | UC-15         | Manual assessment and ticket follow-up. No automatic benefit.         |
| ab-dni-claim               | [people](prototype/index.html#/pilot/people)         | UC-27         | Coordinator invitation for one appearance replaces public claiming    |
| ab-pyrkon-dayof            | [programme](prototype/index.html#/pilot/programme)   | UC-18         | Live item link, time and room                                         |
| ab-dni-people-admin        | [people](prototype/index.html#/pilot/people)         | UC-05         | Cast and manual entries                                               |
| ab-medium-release          | [release](prototype/index.html#/pilot/release)       | UC-01         | Release checks and history                                            |
| ab-pyrkon-conflicts        | [release](prototype/index.html#/pilot/release)       | UC-16         | Conflict and completeness checks                                      |
| ab-small-completeness      | [release](prototype/index.html#/pilot/release)       | UC-16         | Conflict and completeness checks                                      |
| ab-dni-panel-casting       | [people](prototype/index.html#/pilot/people)         | UC-06         | Cast, decisions, replies, declined offers and relay                   |
| ab-pyrkon-decisions        | [people](prototype/index.html#/pilot/people)         | UC-06         | Cast, decisions, replies, declined offers and relay                   |
| ab-pyrkon-reserve          | [people](prototype/index.html#/pilot/people)         | UC-06         | Cast, decisions, replies, declined offers and relay                   |
| ab-medium-message          | [people](prototype/index.html#/pilot/people)         | UC-06         | Cast, decisions, replies, declined offers and relay                   |
| ab-dni-move-live           | [release](prototype/index.html#/pilot/release)       | UC-01         | Live change                                                           |
| ab-pyrkon-today            | [timetable](prototype/index.html#/pilot/timetable)   | UC-18         | Current published timetable and changes                               |
| ab-pyrkon-badge            | [access](prototype/index.html#/pilot/access)         | UC-07         | Badge verification. Physical collection stays with accreditation.     |
| ab-small-prints            | [timetable](prototype/index.html#/pilot/timetable)   | UC-18         | Print and versioned copies                                            |
| ab-dni-dictionaries        | [settings](prototype/index.html#/pilot/settings)     | UC-12         | Edition rules and inherited methods                                   |
| ab-pyrkon-team             | [settings](prototype/index.html#/pilot/settings)     | UC-24         | Delegation and scope                                                  |
| ab-dni-status              | [guide](prototype/index.html#/pilot/guide)           | UC-20         | Readiness and recorded checks                                         |
| ab-pyrkon-speaker-rule     | [people](prototype/index.html#/pilot/people)         | UC-15         | Contribution decision stays manual                                    |
| ab-small-copy              | [import](prototype/index.html#/pilot/import)         | UC-04         | Start from a sheet. No automatic copy of private records.             |
| ab-medium-signups          | [seats](prototype/index.html#/pilot/seats)           | UC-08         | Seat and waiting status                                               |
| ab-pyrkon-lottery          | [allocation](prototype/index.html#/pilot/allocation) | UC-11         | Ranked requests and recorded outcomes                                 |
| ab-dni-candidacy           | [people](prototype/index.html#/pilot/people)         | UC-06         | Candidacy, refusal, requested change and withdrawal                   |
| ab-dni-decline             | [people](prototype/index.html#/pilot/people)         | UC-06         | Candidacy, refusal, requested change and withdrawal                   |
| ab-dni-proposal-mine       | [people](prototype/index.html#/pilot/people)         | UC-06         | Candidacy, refusal, requested change and withdrawal                   |
| ab-dni-full-room           | [door](prototype/index.html#/pilot/door)             | UC-09         | Authoritative room state and admission                                |
| ab-dni-allday              | [programme](prototype/index.html#/pilot/programme)   | UC-03         | Edition time and day. Sample dates and timed occurrences only.        |
| ab-small-before-release    | [release](prototype/index.html#/pilot/release)       | UC-01         | Draft visibility. The sample starts with a published version.         |
| ab-dni-desktop             | [timetable](prototype/index.html#/pilot/timetable)   | UC-03         | Desktop timetable and list alternative                                |
| ab-dni-items               | [editor](prototype/index.html#/pilot/editor)         | UC-01         | Programme items and draft page                                        |
| ab-dni-proposal-detail     | [people](prototype/index.html#/pilot/people)         | UC-15         | Assessment and correction request                                     |
| ab-medium-announce         | [copies](prototype/index.html#/pilot/copies)         | UC-18         | Published notices, separate from report replies                       |
| ab-medium-reimport         | [import](prototype/index.html#/pilot/import)         | UC-04         | Re-import, conflict and error handling                                |
| ab-medium-import-errors    | [import](prototype/index.html#/pilot/import)         | UC-04         | Re-import, conflict and error handling                                |
| ab-medium-reviews          | [reviews](prototype/index.html#/pilot/reviews)       | UC-10         | Audience and moderation                                               |
| ab-dni-first-run           | [editor](prototype/index.html#/pilot/editor)         | UC-01         | Start a new item in a populated sample                                |

## Role journeys

The 16 historical journey families provide comparison points. Independent screen
states from the earlier conventions share one task where the current rule is the same.
For J13, start as head and then inspect the editor with block access. For J16, the
admin checks measured programme limits. Platform suspension, restoration and deletion
are outside this brief.

| Journey | Starting context | Entry                                            | Related case |
| ------- | ---------------- | ------------------------------------------------ | ------------ |
| J01     | guest            | [explore](prototype/index.html#/pilot/explore)   | UC-03        |
| J02     | attendee         | [agenda](prototype/index.html#/pilot/agenda)     | UC-03        |
| J03     | player           | [seats](prototype/index.html#/pilot/seats)       | UC-08        |
| J04     | candidate        | [people](prototype/index.html#/pilot/people)     | UC-06        |
| J05     | self             | [people](prototype/index.html#/pilot/people)     | UC-06        |
| J06     | manual           | [people](prototype/index.html#/pilot/people)     | UC-27        |
| J07     | door             | [door](prototype/index.html#/pilot/door)         | UC-09        |
| J08     | help             | [access](prototype/index.html#/pilot/access)     | UC-07        |
| J09     | read             | [people](prototype/index.html#/pilot/people)     | UC-13        |
| J10     | head             | [settings](prototype/index.html#/pilot/settings) | UC-12        |
| J11     | write            | [editor](prototype/index.html#/pilot/editor)     | UC-01        |
| J12     | write            | [release](prototype/index.html#/pilot/release)   | UC-18        |
| J13     | head             | [settings](prototype/index.html#/pilot/settings) | UC-24        |
| J14     | head             | [settings](prototype/index.html#/pilot/settings) | UC-13        |
| J15     | tickets          | [access](prototype/index.html#/pilot/access)     | UC-14        |
| J16     | admin            | [settings](prototype/index.html#/pilot/settings) | UC-20        |

## Boundaries of a local rehearsal

The sample uses a local clock, fictional names, existing publications and one-hour
reference slots. A new item can carry a different duration. The comparison examples
are isolated from real orders, other editions, notification delivery and room systems.
A UI walkthrough cannot prove authentication, concurrent writes, durable history,
network delivery, real scanner operation or accessibility with assistive technology.
The [pilot conditions](../0004-programme-across-convention-scales.md#11-checks-with-real-people)
apply separately.
