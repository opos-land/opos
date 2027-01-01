# 0222. Register the attendee per edition independently of the buyer

- Status: Proposed
- Date: 2027-01-01

## Context

A buyer can pay for several people in separate orders. One person can hold
tickets for several days. Guests, children and visitors with a physical badge
can take part without an account. [Checkout A3](../specs/0004-checkout-and-orders.md#open-questions)
left registration unimplemented pending the registration owner's rules.

## Decision

Use [F01](../briefs/0004-programme-across-convention-scales.md#registration-and-booking-access)
for the registration boundary. Give each attendee one independent identity per
edition. Link verified tickets, accreditation, a badge or an account to that
identity. A purchase alone establishes neither the attendee's identity nor
control over their bookings. Check eligibility and authority independently.

## Alternatives

- A registration per buyer account as proposed in A3 collapses different
  children into one set of claims and excludes attendees without accounts.
- A registration per ticket duplicates limits across day tickets and leaves
  guests without a way to participate.
- Matching on names or email can give one person access to another's bookings.

## Consequences

[B1](../specs/0048-attendee-identity-and-entitlements.md) must reconcile existing
evidence through verification. Never backfill registrations from order ownership.
[B2](../specs/0049-booking-authority-and-recovery.md) needs separate proof of
control. Ticket changes affect only dependent rights. Account deletion can
leave a valid ticket and its reservations intact. Keep the checkout and order
history unchanged and test the boundary in both modules.
