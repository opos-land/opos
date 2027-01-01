# 0225. Treat coordinator approval as a separate entry method

- Status: Proposed
- Date: 2027-01-01

## Context

Some workshops, games and other activities select participants against
published criteria. The organiser needs to review requests before committing
places. An attendee needs to know whether submitting a request guarantees
admission. UC-23 exercises withdrawal, refusal and confirmation.

## Decision

From MVP 3 offer coordinator approval as the sixth independent method under
[A08](../briefs/0004-programme-across-convention-scales.md#42-seat-ladder-and-allocation-method).
The edition enables it explicitly. Apply the existing edition, format and
occurrence precedence. Keep one active method per occurrence. The default
remains no sign-up.

List pending requests oldest first. An assigned coordinator may decide them
in any order against the published criteria. Receipt time establishes no
priority. A pending request consumes no seat, allowance or token. Approval
and one valid reservation commit together. Record who decided and when.

## Alternatives

- External sign-up alone leaves OPOS without an authoritative reservation.
- Mandatory receipt order prevents selection by the announced criteria.
- Adding approval to every method makes queue, draw and ranking outcomes
  depend on an additional decision and obscures when a seat is guaranteed.

## Consequences

[B10](../specs/0057-approval-based-sign-ups.md) keeps application state separate
from [B3 reservations](../specs/0050-reservations-and-withdrawals.md).
Recheck eligibility and capacity at decision time. A released seat never
promotes a pending application automatically. Existing bookings and open
sign-ups retain their protection when defaults change.
