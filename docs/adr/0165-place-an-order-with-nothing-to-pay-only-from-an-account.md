# 0165. Place an order with nothing to pay only from an account

- Status: Superseded by [0184](0184-hold-at-most-one-free-ticket-an-account-in-an-edition.md)
- Date: 2026-12-12

## Context

A buyer orders as a visitor under an email address typed twice, which nobody confirms, or as an
account under its own ([checkout and orders](../specs/0004-checkout-and-orders.md)). An order with
nothing to pay, of a ticket type at a price of zero or with a code of 100%
([0061](0061-lower-a-price-with-a-discount-code-and-give-free-entry-with-one-of-100-percent.md)),
is paid the moment it is placed, and its confirmation with its QR code goes out at once. Placed by
a visitor, it goes to an address nobody confirmed, once for every order placed, bounded only by
the bot check and by the orders one client address may place in an hour, and each such order takes
a place of its ticket type. An order with something to pay sends its QR code only once its
payment is confirmed.

## Decision

- An order that comes to nothing to pay is placed only by a signed-in account, under the
  account's own email address. The API refuses a visitor's once the total is known: after telling
  a visitor who saw another total the new one, and before anything of the order is taken or
  written.
- At the Summary the portal offers a visitor whose order comes to nothing to pay to sign in, in
  the place of the button that places the order, or to create an account. The checkout the tab
  keeps goes on under the account signed in to.
- Free entry stays a code of 100% for a ticket type; its holder places the order from an account,
  unless merchandise beside the ticket leaves something to pay.

## Alternatives

- **A limit of orders an email address receives, counted across client addresses.** It bounds the
  confirmations an address is sent, but still sends them to an address nobody confirmed, and lets
  a visitor take the free places of a ticket type under many addresses.
- **Confirming the address before the order is paid.** One email for every order would still go
  to an address nobody confirmed, and an order with nothing to pay would gain a state of its own
  between placed and paid.
- **The bot check alone.** It stops a script, not a person sending orders to another person's
  address.

## Consequences

- At a convention whose entry is free, every buyer of a ticket signs in or creates an account; an
  order with something to pay still needs none.
- A person entitled to free entry needs an account, where
  [0061](0061-lower-a-price-with-a-discount-code-and-give-free-entry-with-one-of-100-percent.md)
  asked only for an email address and a browser.
- A visitor who creates an account from the Summary comes back through the email that confirms
  its address. Opened in another tab, as a mail app opens it, it leads to the checkout of the same
  ticket type begun anew, since a checkout is kept in its tab.
- An order with nothing to pay is never a visitor's, so it never waits for an account confirming
  its address to become that account's.
