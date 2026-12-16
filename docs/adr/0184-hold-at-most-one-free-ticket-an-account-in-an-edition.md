# 0184. Hold at most one free ticket an account in an edition

- Status: Accepted
- Date: 2026-12-16

## Context

An order with nothing to pay, of a ticket type at a price of zero or with a code of 100%
([0061](0061-lower-a-price-with-a-discount-code-and-give-free-entry-with-one-of-100-percent.md)),
is paid the moment it is placed and sends its QR code at once. Since
[0165](0165-place-an-order-with-nothing-to-pay-only-from-an-account.md) only a signed-in account
places one. A ticket a code took whole off beside merchandise left to pay was still a visitor's to
order, and nothing counted the free tickets an account held: the limit of three orders awaiting
payment ([checkout and orders](../specs/0004-checkout-and-orders.md), O12) never counts an order
that is paid at once. One account could take every free place of a ticket type, or every use of a
code of 100%.

Attendance is to be per ticket: each ticket of an order will sign its holder up for programme
items. Free tickets without a limit would then let one account sign up for as much as it likes.
The tickets module's domain owner set the rule.

## Decision

- A free ticket is a ticket at a price of zero, or one a discount code takes whole off together
  with whatever else the code lowers. A ticket a code lowers only in part, or one a code leaves at
  its price while it lowers merchandise, is not free.
- An account holds at most one free ticket in an edition. An order that would give it a second is
  refused. Its free tickets are those of its orders that still hold what they took: awaiting
  payment, paid, or needing review without having let go of their hold. An expired, declined or
  canceled order gives its place back.
- A free ticket is held by the account its order is on, however the order came there. An order
  of a free ticket is the account's that placed it: paid, it goes onto no other account, where a
  visitor's order goes onto the account of its confirmed email. One whose account is gone stays
  on none, whoever confirms its email after, and holds no account's free ticket.
- A payment that comes for an expired order whose free ticket the account has replaced does not
  pay it: the order needs review, as one whose places are gone, and the panel cannot mark it paid
  until the other free ticket goes.
- An order that comes to nothing to pay, or that holds a free ticket, is placed only by a
  signed-in account, under the account's own email address. The API refuses a visitor's once the
  total is known: after telling a visitor who saw another total the new one, and before anything
  of the order is taken or written.
- At the Summary the portal offers a visitor whose order comes to nothing to pay, or whose ticket
  is free, to sign in, in the place of the button that places the order, or to create an account.
  The checkout the tab keeps goes on under the account signed in to.
- An order records whether its ticket was free as it was priced, since the code's terms may
  change after. The free tickets are counted under the lock that counts the account's orders
  awaiting payment, so two placed at the same moment cannot both pass.
- A test order counts in no limit of free tickets, as it counts in no limit of orders awaiting
  payment. A manual order is on no account and counts in none.

## Alternatives

- **No limit, as before.** It leaves the free places of a ticket type to whoever orders them
  first, and per-ticket attendance without a bound.
- **A limit per email address.** A visitor's address is typed twice and confirmed by nobody, so
  a visitor would hold one free ticket under each address typed.
- **Counting free tickets from what an order keeps.** An order keeps its lines as priced and its
  discount as one line; which lines the code lowered is read from the code, whose terms an org
  may change later. The mark on the order keeps the count as it was priced.
- **A unique index.** The tie of an order to its account is a row of its own, and a canceled
  order must give its place back, so a count under the lock is simpler than a constraint.

## Consequences

- A family whose children enter free needs an account for each free ticket: the edition's free
  ticket type of a band, such as a child's, is ordered once an account.
- A visitor whose code of 100% leaves merchandise to pay beside the ticket signs in, where 0165 let
  them order as a visitor.
- One person with several confirmed email addresses holds one free ticket an account; the limit
  does not reach further, and is not meant to.
- The orders of the shop on an account placed before the column are marked by what they keep: a
  ticket at a price of zero, or a ticket in an order that came to nothing. A ticket a code took
  whole off beside merchandise left to pay before this record is not marked, and neither is a
  visitor's order still on no account, which an account it is attached to later does not count. A
  visitor's order already on the account of its email is marked: that account holds its free
  ticket, as it would hold one it placed.
- A test order counts in no limit also when it is paid late or an org marks it paid.
- While the release rolls out, an instance still on the old code places orders without the mark,
  which the limit does not count. A rollback to an earlier release goes back to the behaviour
  before this record for as long as it runs, and the orders placed meanwhile stay unmarked:
  marking them would carry the pricing rule into the database.
- The quote tells whether the cart's ticket is free, so that the portal asks a visitor to sign in
  before the order is sent.

## Sources

- [0165](0165-place-an-order-with-nothing-to-pay-only-from-an-account.md), which this record
  supersedes.
- [Checkout and orders](../specs/0004-checkout-and-orders.md) and
  [discount codes](../specs/0008-discount-codes.md).
