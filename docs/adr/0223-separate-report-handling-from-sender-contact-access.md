# 0223. Separate report handling from sender contact access

- Status: Proposed
- Date: 2027-01-01

## Context

The team handling a timetable or room problem needs its context and status.
Only some handlers need the sender's optional email for direct follow-up.
Verification of a booking serves a different purpose. A grouped case can
contain reports from several people.

## Decision

Require current assignment to the receiving team for the case. Require a
separate contact permission in the same edition to reveal the address supplied
for one report. Neither permission substitutes for the other. Check both on
every reveal. Keep addresses out of ordinary case responses.

On the full platform OPOS relays each reply to the channel chosen for that
report. A responder can use the relay without seeing the private address.
Anonymous reports have no reply channel at any stage.

## Alternatives

- Returning addresses with every case exposes them to every handler and
  makes it impossible to revoke contact access independently.
- Requiring address access for relayed replies exposes data the responder
  does not need to deliver the message.

## Consequences

[S6](../specs/0047-item-and-room-reports.md#sender-contact-access) needs a
separate, revocable contact check. [B8](../specs/0055-verified-individual-reports.md)
cannot use a ticket or account address to complete a missing contact.
[F10](../specs/0070-cross-module-report-handling.md) must route replies per
report even when the team groups or reassigns cases.
