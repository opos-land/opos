# 0109. Offer the field of a discount code only while a code could still be used

- Status: Proposed
- Date: 2026-11-28

## Context

A buyer enters a discount code on the Summary step of a checkout, and the shop refuses every code
it cannot use alike, so that trying texts tells nobody which codes exist, which ended and which are
used up ([0062](0062-keep-a-discount-codes-terms-in-the-api-and-refuse-every-unusable-code-alike.md)).
The offer of a shop names no code. The Summary showed the field to every buyer, also in an edition
that has no code at all or whose codes have all ended or been used up, where nothing the buyer
types can be taken. The team asked for the field to stand only where a code could help. The rules
of discount codes are the domain owner of tickets'
([discount codes](../specs/0008-discount-codes.md)), who has still to confirm this one.

## Decision

- The offer of an open shop says whether a code of the edition could still lower an order now:
  one not ended, inside its validity window and with a use left beside the orders that hold one.
  It names no code and says nothing of what one applies to.
- The Summary offers the field only while the offer says so. A code the buyer entered before stays
  in its field, so that its refusal is read and the code can be changed or removed.
- Every code that cannot be used is still refused alike.

## Alternatives

- **The field for every buyer**, as before: nothing about the codes is told, and a buyer in an
  edition without codes looks for one that does not exist.
- **The field behind a link that opens it.** It stays out of the way, but says nothing either, and
  a buyer with a code has one more step.
- **A flag the org sets on the edition.** The org would have to keep it in step with its codes; the
  codes themselves already say whether one can be used.

## Consequences

- Anyone who opens a shop learns whether its edition has a code that can still be used, never which
  one, nor what it applies to: guessing is no easier than before.
- A code whose last use an order holds takes the field away until that order lets the use go, and
  it comes back with it.
- A code that applies to nothing in a buyer's cart still shows the field; it is refused when tried.
