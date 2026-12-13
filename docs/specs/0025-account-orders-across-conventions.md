# An account's orders across conventions

- Status: Draft
- Domain owner: the domain owner of tickets ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Brief: [0001](../briefs/0001-convention-shop.md), F9.3 and "Orders across conventions on the
  account" of [Postponed](../briefs/0001-convention-shop.md#postponed)
- Decisions: none of its own; what the owner still has to confirm is among its
  [open questions](#open-questions)

## Goal

A signed-in account finds every order it holds, in every convention, in one place of its
account, without remembering where it bought. Each order opens on a page of its own, which at the
edition holds the order's QR code to show at the entrance and tells what was already handed out. Until now the account sees
its orders only on each convention's page ([buyer self-service](0009-buyer-self-service.md), U1),
without their QR code, which left the orders across conventions out of scope. It follows step 5
of the MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)), once the tickets
are bought, and serves step 8, at the gate.

## Business rules

The **Brief** column names where a rule comes from; "new" marks a rule this draft adds for the
domain owner to confirm.

### The page

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                       | Brief                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| A1  | A signed-in account has a page of its orders in every convention, linked from the portal's header.                                                                                                                                                                                                                                                                                                                         | Postponed                                 |
| A2  | The page groups the orders by edition, never by convention. A group names its edition and the edition's convention and links to the edition's page.                                                                                                                                                                                                                                                                        | new                                       |
| A3  | A group lists the account's orders in its edition, the newest first, each in a short row: its number, its status, its edition and the day it was placed, whom it is for, its total, a test order marked as on the convention's page ([test a shop](0023-test-a-shop-with-a-test-account.md), O4), and an order whose every line was handed out marked so (Q3). The row holds nothing more and opens the order's page (A9). | F9.3; the row is new                      |
| A4  | The edition of the account's latest order comes first.                                                                                                                                                                                                                                                                                                                                                                     | new                                       |
| A5  | An edition that is not published is not on the page, nor are the test orders in it, which its org sees on the convention's page. Nor is an edition of a suspended convention: its orders come back once the convention is restored.                                                                                                                                                                                        | new; follows U1                           |
| A6  | "Pay now" pressed on an order's page brings the buyer back to the convention's page.                                                                                                                                                                                                                                                                                                                                       | new                                       |
| A7  | An account with no order sees that it has none, and that an order shows here once it is placed while signed in or paid under the account's email address.                                                                                                                                                                                                                                                                  | new                                       |
| A8  | The page names only the editions of the account's own orders, and shows and acts on its own orders alone.                                                                                                                                                                                                                                                                                                                  | U4                                        |
| A9  | Each order of the account has a page of its own, which its row opens, here and on the convention's page. It leads back to the account's orders and to the order's edition.                                                                                                                                                                                                                                                 | new                                       |
| A10 | The order's page tells the order's status, the day it was placed and whom it is for, marks a test order as its order link does, holds its QR code (Q1–Q2), its lines with what was handed out (Q3–Q6) and the pick-up information (Q8), and offers "Buy more" and "Pay now" as buyer self-service sets them (U2–U3).                                                                                                       | U2–U3 for the actions; their place is new |
| A11 | An order the account does not hold, and one in a convention there is not, is not found at that address.                                                                                                                                                                                                                                                                                                                    | U4                                        |
| A12 | An account has no way to have an order's confirmation sent again: the order's page holds its QR code. An org of the edition still sends it again from the panel ([order management](0006-order-management.md)).                                                                                                                                                                                                            | new; replaces "Resend QR code" of U2      |
| A13 | An edition's page offers an account that holds a ticket there, in a paid order whose email is the account's, "My ticket" beside "Buy a ticket", or alone while the shop is closed. It opens the page of that order, the newest when there are several.                                                                                                                                                                     | new                                       |

### The QR code and what was handed out

| #   | Rule                                                                                                                                                                                                                                                                                                                                                           | Brief                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Q1  | A paid order whose email is the account's has its QR code shown on its page as its order link shows it: the picture, the code under it for a desk to type, and that whoever holds it can use it. A list of orders shows no QR code.                                                                                                                            | new; F9.1 for the order link                       |
| Q2  | A "Buy more" order carries the QR code of the order it extends: the page of either names, under the code, every order of the account that carries it.                                                                                                                                                                                                          | new; follows F9.4                                  |
| Q3  | Each line handed out at the edition, entry for the ticket with its perks and each add-on and merchandise item, shows on the order's page whether it was handed out and when, in the convention's time zone. What is still to pick up stands apart from what was picked up, and an order whose every line was handed out says so, in its row of a list as well. | new                                                |
| Q4  | Who handed a line out, a scanner or an org, is not shown. A hand-out an org took back shows as not handed out.                                                                                                                                                                                                                                                 | new; follows D13 of the [scanner](0007-scanner.md) |
| Q5  | An order an org moved to another email shows neither its QR code nor what was handed out of it: both belong to whoever the order passed to ([0101](../adr/0101-send-nothing-of-an-order-to-the-address-it-left-or-at-its-old-accounts-asking.md)).                                                                                                             | new; follows 0101                                  |
| Q6  | An unpaid and a canceled order show no QR code and nothing handed out. A test order shows its QR code on a page that marks it a test order, and nothing as handed out, since nothing is handed out of it ([test a shop](0023-test-a-shop-with-a-test-account.md), O5).                                                                                         | new; follows BR-11                                 |
| Q7  | The convention's page lists the account's orders in the same short rows as this page, each opening the same page of the order.                                                                                                                                                                                                                                 | new                                                |
| Q8  | While a merchandise item of an order is still to pick up, the order's page shows the edition's pick-up information, as the order link shows it ([buyer self-service](0009-buyer-self-service.md), K7). Once every item is picked up, it shows it no longer.                                                                                                    | new                                                |
| Q9  | The page of an order link shows what was handed out of its order as Q3, Q4 and Q6 say, to whoever holds the link.                                                                                                                                                                                                                                              | new; F9.1 for the order link                       |

## Shape

### Tables

None. `opos_app_global` gains a grant to read four columns of `order_accounts`
([checkout and orders](0004-checkout-and-orders.md)): the account, the tenant, the edition and
when the row was made.

### Routes

An account route, behind a session and with no tenant, marked `portal`:

| Route                    | Does                                                                                                                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /me/order-editions` | the published editions, of tenants not suspended, that hold an order attached to the session's account: each once, with its slug and name and its tenant's slug, name and time zone, the latest attachment first |

A group's orders come from its tenant's `GET /orders/mine` of buyer self-service, asked once for
a tenant whatever the number of its editions on the page and kept to the group's edition by the
portal. An order's page takes its order from the same answer, and the convention's time zone from
the convention's public page. That route answers besides, for each order, its QR code as text, for each of its lines
when it was handed out, and the edition's pick-up information while Q8 shows it, each null where
Q1–Q8 show none. `POST /public/order-links/open` answers besides, for each line, when it was
handed out. Neither answers anything of who handed a line out. The actions are buyer
self-service's routes, unchanged: "Pay now" and the checkout of "Buy more". Buyer self-service's
`POST /orders/mine/{orderId}/resend-confirmation` goes (A12), and with it the order's `resendable`
in `GET /orders/mine` and the error `order.passed-on`, which only that route answered.

### Screens

The portal:

| Screen                                            | Holds                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/account/orders`, "My orders"                    | a group for each edition answered, in its order, filled from its convention's orders, with a short row of each order that opens its page; A7 when the account has none                                                                                                                                       |
| `/account/orders/:tenantSlug/:orderId`, "Order …" | the way back to the orders, the order's edition, status, day and holder; the actions; its QR code, named by the orders that carry it when it carries more than one; its lines with what was handed out; the pick-up information while an item waits; "Page not found" for an order the account does not hold |
| the convention's page                             | the account's orders in the same short rows, each opening the order's page                                                                                                                                                                                                                                   |
| an edition's page                                 | "My ticket" beside "Buy a ticket" in its folder, for an account that holds a ticket there (A13)                                                                                                                                                                                                              |
| an order, opened by its link                      | its lines tell what was handed out, as on the order's page                                                                                                                                                                                                                                                   |
| the portal's header                               | for a signed-in account, a link to its orders before the one to the account, in a word on a phone                                                                                                                                                                                                            |
| the home page                                     | its sentence on where an order waits names the account's orders beside the convention's page                                                                                                                                                                                                                 |

Both pages sit inside `RequireSession`, and their heads on the server are `unlisted`; `account`
is already among the reserved slugs. The groups of a convention share its request and load, fail and
refresh with it: a convention that answers slowly or with an error shows it in its own groups
alone. A group whose edition holds none of the orders its convention answered is left out. An
order's page shares its convention's request with the rows, and polls with it while an order
awaits its payment. The QR code is drawn in the browser by the order link's component, black on white whatever the theme.

### Seed

Konwent B 2026 gains a shop with one ticket type, and the demo account that holds orders in
Konwent A 2026 a paid order there, so that its orders span two editions of two conventions. Its
paid order in Konwent A 2026 has its entry and one merchandise item handed out and another item
still to pick up.

## Tenant isolation and permissions

- `GET /me/order-editions` is a new cross-tenant query of `GlobalDbService`, bound by the
  session's account, whose identifier comes from the request store and never from the caller. It
  reads of `order_accounts` the account, the tenant, the edition and when the row was made; of
  `editions` the slug, the name and whether it is published; of `tenants` the slug, the name, the
  time zone and whether it is suspended. It answers what anyone reads of a published edition and
  its convention, and nothing else. It joins the table of cross-tenant queries in
  [ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation) and `globalReads` of
  `verify.ts`.
- No row of `orders`, of what an order holds or of a tenant's catalog is read across tenants:
  each convention's orders are read by `GET /orders/mine` in that tenant's transaction, which
  filters on the tenant and on the session's account. `listedTicketSales` stays the one
  cross-tenant read of what a tenant sells
  ([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)), unchanged and not
  copied.
- The QR code is unsealed, and the hand-outs read, in that same transaction, for an order those
  filters found, and only while its email is the account's
  ([0051](../adr/0051-keep-an-orders-secrets-as-hashes-and-its-qr-code-sealed.md)). The code is
  the one a scan finds, never one replaced. Nothing that names the scanner or the org that handed
  a line out leaves the API.
- An order link's hand-outs are read in its tenant's transaction, as its order is
  ([0063](../adr/0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md)). A
  changed email ends every link sent before (K5), so the address an order left reads nothing of
  what is handed out of it later.
- An order an org moved to another email stays on the account it was on, as on the convention's
  page (0101), and its edition stays in the answer of the lookup.

## Tests

Integration, in `packages/db/test`: `verify` fails on the new grant to `opos_app_global` broken
once, and on a column of `order_accounts` beyond the four.

Integration, in `apps/api/test`:

- The lookup answers the account's own editions alone: an edition where only another account
  holds an order is not answered; each edition once, whatever the number of its orders; two
  editions of one tenant answered apart; the latest attachment first.
- An edition not published left out, also with a test order in it; an edition of a suspended
  tenant left out, and answered again once the tenant is restored.
- An edition whose one order an org moved to another email still answered.
- No session refused with `401`, a session awaiting its second factor with
  `session.mfa-required`; the portal's origin reaches the lookup.
- The lookup's answer carries no order, number, status or amount.
- `POST /orders/mine/{orderId}/resend-confirmation` is not there, and `GET /orders/mine` carries no
  `resendable`; an org's resend of the same order still sends its confirmation.
- `GET /orders/mine` answers a paid order's QR code, the one the scanner reads, also after an
  org replaced it; for a "Buy more" order the code it shares; for an unpaid, a canceled and a
  moved order none.
- It answers when entry and each item were handed out, by a scanner and in the panel alike, and
  nothing of who; a hand-out taken back as none; nothing handed out for a moved order.
- It answers the pick-up information while a merchandise item of a paid order is still to pick
  up, none once every item is picked up, none when the edition sets none, and none for a moved
  and a test order.
- `POST /public/order-links/open` answers when each line was handed out and nothing of who; a
  hand-out taken back as none.

Unit, in `apps/portal`: the page shows a group for each edition answered, in its order, with the
orders of that edition alone; it asks a tenant with two editions on the page for its orders once;
it leaves out a group with no order, shows A7 when no edition is answered, and keeps the groups
of the other conventions when one fails; the portal's header links to it. A row holds the order's
number, status, edition, day, holder and total, marks a test order and one handed out whole, and
links only the order's page: no QR code, line or action. The order's page finds its order in its
convention's answer, and "Page not found" for an order the account does not hold or a convention
there is not; it shows the QR code the route answers, named by every order of the account that
carries it, and none for an order without one; its lines tell what was handed out and when, set
apart from what is still to pick up, and nothing of a test order; the pick-up information while
an item waits; the actions of buyer self-service, the order read again when one finds it paid,
expired meanwhile, and no way to have its QR code sent again. An edition's page offers "My
ticket" while the account holds a paid ticket there, leading to its newest such order, whether
the shop is open or not, and none to a visitor, for an unpaid or a moved order or for one of
another edition. The page of an order link tells
what was handed out the same way.

e2e, on a mobile viewport:

1. A signed-in account with paid orders in two editions of one convention and in an edition of
   another opens "My orders" from the portal's header, sees a group for each of the three
   editions, the edition of its latest order first, opens an order's page from its row and comes
   back, opens an edition's page from its group, and from there the order that holds its ticket
   with "My ticket".
2. A signed-in account opens its paid order from its orders, whose list shows no QR code, and sees
   the code on the order's page; once an org marks entry and one item handed out, the page shows
   both picked up with their time and the other item still to pick up beside the pick-up
   information, and the order's link shows the same hand-outs.
3. A signed-in account opens an unpaid order from its orders, pays it with "Pay now" on its page
   and comes back to the convention's page.

## Out of scope

- Claiming a visitor's orders placed before the account was made with their email
  ([buyer self-service](0009-buyer-self-service.md#out-of-scope)).
- Searching or filtering the orders.
- The confirmation email leading to the account's orders.
- A link to the panel, which the brief lists beside this: the portal's header carries it for an
  org of any convention.

## Open questions

- **For the domain owner to confirm:** the rules marked "new" above (A2, A4–A7, A9, A12, A13
  and Q1–Q9), and the actions moving from the convention's list to the order's page (A10); that a test order of an
  edition not published is left out here while the convention's page shows it; that "Pay now"
  brings the buyer back to the convention's page rather than to this one.
- **For the team:** whether the page asks for every convention's orders at once or as the groups
  come into view, for an account with orders in many conventions.
