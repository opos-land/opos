# 0137. Test a shop through a test account that takes no money

- Status: Accepted
- Date: 2026-12-04

## Context

A convention connects one payment provider account, its own, and a shop takes real money through
it or nothing at all. [0054](0054-take-the-first-payments-through-przelewy24.md) keeps the fake
provider on `local` and `dev` and connects a Przelewy24 sandbox account only where no real money
is taken, so that no shop on production sells a ticket that admits for nothing paid
([spec 0005](../specs/0005-przelewy24.md), A2). A convention therefore cannot see its shop work
end to end, with an order, a payment, the emails and the QR code at the scanner, before it opens
to buyers; the [preview](0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)
stops at the Summary.

Production runs two processes of the API, and the fake provider keeps what it started in the
memory of the process that started it.

## Decision

- A convention holds a test account beside its real one: an account of the fake provider or a
  Przelewy24 sandbox account, which takes no money. A shop has a third state, testing, in which
  the edition's orgs with the tickets permission order in it through the test account, and every
  order placed then is a test order: it admits nobody at the scanner, the reports leave it out,
  and it goes when testing ends ([0138](0138-delete-a-shops-test-orders-when-its-testing-ends.md)).
- Whether an account takes money decides which mode it connects as, on every environment: the
  test account takes only one that takes none, and on production the real account only one that
  does. The fake provider is loaded everywhere, production included, for the test account.
- An order says whether it is a test order, and every step of its payment, from the attempt to
  the confirmation and the later asking, reads the account of that mode.
- The fake provider keeps what it started and what was paid in a table of the database instead
  of a process's memory, so that any process answers its pay page and its state.
- This replaces one point of 0054, where the fake provider is loaded and where a sandbox account
  connects; the rest of it stands.

## Alternatives

- **One account, switched to a sandbox for the time of the test.** No second row, but the shop
  then sells through whatever the switch left, a test can never run while another edition of the
  convention sells, and the real credentials are given again after every test.
- **A sandbox account allowed as the real account on production.** A shop opened on it would sell
  tickets that admit for nothing paid; the mode of an order would be whatever the account was.
- **A test convention apart from the real one.** It tries a copy, not the edition's own catalog,
  documents and consents, and its orders teach nothing about the real shop's setup.
- **The preview alone.** It shows the checkout but no payment, no email and no QR code.

## Consequences

- A shop in test mode is closed to buyers, and the cross-tenant read of the home page sees it as
  not open.
- The payment code takes a mode with every account it reads; an attempt whose order went finds
  no account and is answered as unknown.
- The fake provider's pay page is reachable on production, for the attempts of a test account.
- A Przelewy24 sandbox answers only the IP addresses its panel lists, so a convention testing on
  production enters production's IP address there too.
