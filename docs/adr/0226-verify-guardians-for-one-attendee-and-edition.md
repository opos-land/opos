# 0226. Verify guardians for one attendee and edition

- Status: Proposed
- Date: 2027-01-01

## Context

A buyer may pay for several people. A child can attend without an account
and several guardians can act independently. A verified account identifies
its user but cannot establish which child's bookings they may manage.
Conventions differ in their ability to verify a relationship remotely.

## Decision

Keep [B2](../specs/0049-booking-authority-and-recovery.md) on-site verification
from MVP 3. On the full platform let the organiser enable a one-use code
issued after verification, approval by authorised staff online or an optional
trusted relationship source. Each method yields the same kind of authority
for one guardian, one attendee and one edition. Online use requires a verified
account. A desk check alone creates no online access.

Verify each relationship independently. Record the source, method, time,
responsible actor and changes of state. Keep evidence with the verifier.
Do not routinely collect document scans or birth certificates. Recheck live
authority on every operation. Permit suspension during a dispute, organiser
revocation and guardian withdrawal. Expire at the close of booking operations
without copying grants into another edition.

## Alternatives

- Self-declaration alone provides no independent evidence of the relationship.
- A mandatory desk-issued code excludes families who need a remote decision.
- Manual online approval as the sole method requires every convention to staff
  the same process, even where an approved verifier is available.

## Consequences

[F6](../specs/0066-delegation-and-online-guardians.md) needs per-relationship
history, one-use redemption and immediate invalidation across sessions.
Ending one grant preserves the child's claims and other independently verified
grants. An integration must support loss of authority before activation.
Review the verification procedure and the handling of minors' data before
deployment. No provider is selected by this decision.
