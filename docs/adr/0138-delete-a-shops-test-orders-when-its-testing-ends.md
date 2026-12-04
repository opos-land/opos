# 0138. Delete a shop's test orders when its testing ends

- Status: Accepted
- Date: 2026-12-04

## Context

An order is the convention's sales record: what it names is kept by foreign keys that do not
cascade ([0048](0048-keep-what-an-order-names-with-foreign-keys-that-do-not-cascade.md)), no
role deletes it, and it is kept for at least five years
([0082](0082-keep-orders-for-at-least-five-years-from-the-end-of-their-edition.md)); an edition
that has an order is never deleted. A test order
([0137](0137-test-a-shop-through-a-test-account-that-takes-no-money.md)) sells nothing: it was
paid through an account that takes no money and admits nobody, yet it holds stock, capacity and
the uses of a discount code as any order does, so that the test shows the limits.

## Decision

- Every test order of an edition is deleted with what it holds when its shop's testing ends,
  whether an org ends it or opens the shop, and when its edition or its convention is deleted.
  Nothing else deletes an order, and no real order is ever deleted.
- The application role may delete an order only while it is a test order, by a restrictive
  policy; the rows of the order go with it by their cascade, and its QR code with it.
- The panel asks first, in a modal that names how many test orders go.

## Alternatives

- **Keep test orders after the test, marked and left out of everything.** They would keep their
  stock, capacity and code uses taken, or need a second meaning of "holds" across every limit,
  and every reader of orders would filter them for good.
- **Mark them ended without deleting them.** The same filters in every reader, for rows that
  record no sale and that nobody needs once the shop opens.

## Consequences

- The rule that nothing purges an order holds for real orders; a test order is no sales record.
- A test order never keeps an edition or a convention from being deleted.
- A provider's notification about a deleted test order finds no attempt and changes nothing.
