# 0218. Give requested programme revisions an independent deadline

- Status: Proposed
- Date: 2027-01-01

## Context

A team may review a workshop after the call closes and need more information from
the applicant. The organiser needs a predictable time to finalise the programme.
Applicants need to know whether the team still expects a reply. Some requests arrive
close to publication and some need more time than others.

## Decision

An explicit request from the team opens a response period for that application alone,
including after intake closes. Use the edition default, initially seven days from
issue. An assigned coordinator can shorten or extend the individual deadline. Show
the applicant and the team the effective date, time and convention time zone.

When the deadline passes, stop accepting the revision and return the request to the
coordinator. Keep the application pending for human resolution and preserve any
accepted role. The call stays closed to new applications.

## Alternatives

- Ending all revisions at call closure prevents the team from asking for changes
  during later assessment.
- Leaving revisions open indefinitely gives the team no point to follow up.
- One deadline for the entire edition gives a late request less time and may require
  extending every other request to accommodate it.

## Consequences

[S2](../specs/0043-programme-calls-and-applications.md#deadline-for-a-requested-revision)
stores each effective deadline and checks it at submission. The team needs an overdue
queue and a record of adjustments. An edition default change leaves existing requests
intact. Expiry cannot silently clear a decision hold or revive an invitation.
Implementation awaits acceptance.
