# Test a shop with a test account

- Status: Implemented
- Domain owner: the domain owner of tickets ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0137](../adr/0137-test-a-shop-through-a-test-account-that-takes-no-money.md),
  [0138](../adr/0138-delete-a-shops-test-orders-when-its-testing-ends.md)

## Goal

A convention that sets up its shop wants to see it work before anyone pays: an order placed, a
payment at the provider's page, the emails, the QR code at the scanner. Today a shop sells or
sells nothing, the only money it takes is real, and production connects no account that takes
none. The [preview](0022-organizers-preview-an-edition-and-its-shop.md) walks a closed shop's
checkout to its Summary and stops there.

A shop gets a third state beside closed and open: testing. While it tests, the edition's orgs
order in it as buyers will, paid through a test account of the convention that takes no money,
and every order placed then is a test order that admits nobody and goes when testing ends. It
serves step 3 of the MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)):
the shop is tried before tickets go on sale.

It builds on the [shop's setup](0002-shop-setup.md), [checkout](0004-checkout-and-orders.md),
[Przelewy24](0005-przelewy24.md) and the [preview](0022-organizers-preview-an-edition-and-its-shop.md),
whose rules for the real account, buyers and visitors stay as they are.

## Business rules

Every rule is the domain owner of tickets'.

### The test account

| #   | Rule                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Beside its payment provider account, a convention holds a test account, which takes no money: an account of the fake provider OPOS runs, or a Przelewy24 sandbox account.                                                   |
| T2  | An org with shop write access connects, replaces and disconnects the test account as it does the real one, and an org with shop read access sees it; its credentials are sealed and never shown again.                      |
| T3  | On every environment the test account takes only an account that takes no money, and on production the real one only an account that does: the fake provider and a sandbox account connect there as the test account alone. |
| T4  | The provider account's screen names the IP address the API calls from for the test account too: a Przelewy24 sandbox answers only the IP addresses its own panel lists.                                                     |
| T5  | While a shop of the convention is testing, its test account is neither disconnected nor given credentials that leave it not ready to sell.                                                                                  |
| T6  | A payment under way through the test account keeps the test account as one under way through the real account keeps that one.                                                                                               |

### Testing a shop

| #   | Rule                                                                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | A shop is closed, testing or open. An org with tickets write access starts testing a shop that is not open once the convention's test account is ready to sell; a refusal says so. Testing needs no seller's details and no published document. |
| S2  | Testing ends when an org with tickets write access ends it or opens the shop. Either deletes every test order of the edition with what it holds; the panel asks first in a modal that names how many test orders go.                            |
| S3  | Opening needs what it always needs: the real account ready to sell, the seller's details and the published documents. The test account opens nothing.                                                                                           |
| S4  | A shop that is testing is closed to buyers: a visitor, an account outside the team and an org without tickets read access see its "sales closed" message, and the portal's home page lists the edition as not yet on sale.                      |

### Test orders

| #   | Rule                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | While the shop tests, an org with tickets read access signed in to the portal orders in it as a buyer does, the edition published or not, under a notice: each such order is a test order, paid through the test account. A visitor orders nothing there, and there is no "Buy more". |
| O2  | A test order takes stock, capacity and the uses of a discount code as any order does, and counts in no buyer's limit of orders awaiting payment.                                                                                                                                      |
| O3  | Its emails say in their subject and their text that it is a test order; it has its QR code and its order link as any order.                                                                                                                                                           |
| O4  | The panel's list and page of orders, the buyer's own orders and the order link mark a test order. The sales reports, the production numbers and the reminder before the edition leave test orders out.                                                                                |
| O5  | The scanner reads a test order's QR code as a test ticket: it admits nobody and hands nothing out, and the panel hands nothing out of a test order either.                                                                                                                            |
| O6  | A test order is never a manual order; cancelling it and reviewing its payment work as for any order.                                                                                                                                                                                  |
| O7  | A test order is deleted when testing ends (S2) and when its edition or its convention is deleted, and never otherwise; it never keeps an edition or a convention from being deleted. A notification its provider sends after it went finds nothing.                                   |

### The glossary

| Term             | Meaning                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| **test mode**    | the state of a shop in which the edition's orgs order in it, paid through the test account, and buyers do not |
| **test account** | a convention's payment provider account that takes no money: the fake provider's or a Przelewy24 sandbox's    |
| **test order**   | an order placed while its shop is in test mode: it admits nobody and goes when the test mode ends             |

Polish renders them "tryb testowy", "konto testowe" and "zamówienie testowe".

## Shape

### Tables

| Table                       | Level   | Change                                                                                                          |
| --------------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `payment_provider_accounts` | tenant  | gains `mode`, live or test; one account of each mode a tenant                                                   |
| `edition_shops`             | edition | gains `testing_since`, never set together with `opened_at`                                                      |
| `orders`                    | edition | gains `test`; a test order has an email and is no manual order                                                  |
| `fake_provider_attempts`    | tenant  | new: what the fake provider keeps of an attempt it started, so that any process of the API answers its pay page |

### Routes

Tenant routes, under the convention the `X-Tenant-Slug` header names:

| Route                                           | Needs         | Does                                                |
| ----------------------------------------------- | ------------- | --------------------------------------------------- |
| `GET /shop/test-provider-account`               | shop>=read    | the test account as the real one's route answers it |
| `PUT /shop/test-provider-account`               | shop=write    | connects or replaces it (T1-T5)                     |
| `DELETE /shop/test-provider-account`            | shop=write    | disconnects it (T5)                                 |
| `POST /editions/{editionId}/shop/start-testing` | tickets=write | starts testing a shop that is not open (S1)         |
| `POST /editions/{editionId}/shop/end-testing`   | tickets=write | ends it and deletes its test orders (S2)            |

The edition's shop answers whether it is testing, whether the test account is ready and how many
test orders it holds; `POST /editions/{editionId}/shop/open` ends testing first. The account's
checkout routes place and price a test order while the shop tests (O1); the visitor's refuse it as
a closed shop. An order answers whether it is a test order, and the scanner refuses a test order
with a reason of its own.

### Screens

- The panel: the convention's shop settings hold the test account beside the real one; the
  edition's shop page starts and ends testing; the orders mark a test order.
- The portal: a shop in test mode, for its orgs, sells under a notice; the result page, the
  buyer's own orders and the order link mark a test order.

## Tenant isolation and permissions

- `fake_provider_attempts` is a tenant table under RLS; its rows go with their payment attempt.
- The application role deletes an order only while it is a test order, by a restrictive policy
  of its own; what the order holds goes with it, its QR code too. No other order is ever deleted.
- The credentials of the test account are sealed for their tenant, their provider and their mode,
  so a value moved between the accounts opens nothing.
- No read across tenants changes: whether an order is a test order, and so which account its
  payment reads, is read inside its tenant's transaction.
- The read across tenants for the home page
  ([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)) is not touched: a
  shop in test mode is not open there, and its test orders are gone before it opens.

## Tests

Integration, in `packages/db/test`: the new column and table under RLS; the delete of a real
order refused and of a test order allowed; `verify` on each new privilege.

Integration, in `apps/api/test`: the test account's routes against the permission matrix, the
accounts each environment takes for each mode; starting, ending and opening a testing shop; a test
order placed and paid through the test account, refused to a visitor and to an org without
tickets read access; the reports, the limit and the reminder without it; the scanner's refusal;
the deletions of S2 and O7; the fake provider's pay page answered by another process.

End to end, in `e2e`: an org connects a fake test account, starts testing, orders and pays at the
fake provider, sees "Test" on the order and the scanner refuse it; opening the shop asks first,
deletes it and frees its place.

## Out of scope

- Testing with money that is really paid and returned.
- A test of the scanner's admission: a test ticket admits nobody.
