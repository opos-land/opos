# 0219. Set a response period for programme role invitations

- Status: Proposed
- Date: 2027-01-01

## Context

An invitation gives a candidate time to consider a specific role. An organiser
recruiting months ahead can wait longer than a coordinator filling a vacancy days
before the convention. The team needs a predictable point at which to follow up.
The [revision period](0218-give-requested-programme-revisions-an-independent-deadline.md)
covers a different action and may still be running when an offer expires.

## Decision

Each edition sets a default response period for role invitations, initially seven
days from issue. The responsible coordinator may shorten or extend the deadline
for an individual offer before it expires. Show the effective date, time and
convention time zone to the candidate and coordinator. A change to the default
applies to future offers only.

An unanswered invitation expires at its deadline and returns to the coordinator.
A fresh offer gets a new identity and deadline. The old invitation stays expired.
A correction request and an invitation keep independent deadlines.

## Alternatives

- A fixed seven days across all conventions leaves no way to handle late vacancies.
- One duration per edition still forces the whole team to use the same period for
  early invitations and urgent replacements.
- Requiring a date for every invitation adds manual work and makes accidental
  differences between otherwise similar offers more likely.

## Consequences

[S3](../specs/0044-programme-decisions-and-invitations.md#invitation-deadline)
records the effective deadline and adjustments. Replies and expiry processing
must check the same current revision and server time. A stale timer cannot close
an extended offer. The team must handle expired offers separately from overdue
application revisions. Implementation awaits acceptance.
