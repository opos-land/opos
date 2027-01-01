# 0220. Expire programme room locks after five idle minutes

- Status: Proposed
- Date: 2027-01-01

## Context

An editor can temporarily lock a room while scheduling it. Other editors may
need that room while the holder is away. Scheduling involves reading a proposal,
comparing availability and making changes before saving. A silent expiry can
interrupt an editor who is still working. An unattended tab can also keep polling
long after the editor leaves.

## Decision

Use the same five-minute inactivity period across editions in MVP 2. Renew
automatically when the holder edits the schedule for that room. An open tab,
presence updates, refreshes, polling and work on another room do not count.
Warn the holder with 60 seconds remaining and offer an explicit extension.
The holder can release the lock at any time.

Server time determines expiry. Preserve unsaved input locally for comparison
while access remains valid. Recheck ownership and revisions before writing.
Expiry never permits overwriting an intervening change.

## Alternatives

- The two-minute rehearsal interval leaves little time to compare slots or
  consult another organiser.
- A five-minute timeout alone gives no warning or way to keep the room while
  actively working through an unsaved change.
- An edition setting adds configuration and different expectations for editors
  moving between conventions before there is evidence that the duration must vary.

## Consequences

[S4](../specs/0045-programme-rooms-and-scheduling.md#room-lock-lifetime) needs
room-specific activity signals, a server deadline, an accessible warning and
recovery after a suspended tab returns. A late renewal cannot revive a lock.
The server must distinguish retries from new activity without collecting private
draft values. Test the production duration with controlled time independently of
the accelerated prototype. Implementation awaits acceptance.
