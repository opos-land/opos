# 0199. Let a convention control the data of its orders

- Status: Accepted
- Date: 2026-12-20

## Context

Every processing of personal data has a controller who answers for it under the GDPR. An order is
the convention's sales record, kept for its own accounting
([0082](0082-keep-orders-for-at-least-five-years-from-the-end-of-their-edition.md)). The buyer's
contract is with the convention, whose seller's details every page of its shop names
([0176](0176-show-the-sellers-details-in-the-shops-preview-and-test.md)), and the money goes to the
convention's own payment provider account
([0081](0081-take-ticket-payments-into-the-conventions-account-and-review-one-that-does-not-match.md)).
OPOS stores the order, sends its emails and shows it to the convention's organizers.

## Decision

- Each convention controls the data of its orders: the buyer's email address, the ticket holder's
  name and age band, the answers to the edition's custom fields, the consents accepted, what the
  order holds and what its emails said.
- The business that runs OPOS controls everything else: an account, its profile and what it does on
  the platform ([0198](0198-name-the-business-that-runs-opos-in-its-privacy-policy.md)).
- OPOS processes the data of orders on the convention's behalf and on its instructions. A request
  about an order's data that reaches OPOS is passed on to the convention.
- A payment provider is a separate controller of what a buyer gives it.
- The privacy policy states this split, and each purpose's legal basis from the controller's side:
  a convention's for its orders, the contract of sale and its tax and accounting duties.

## Alternatives

- **OPOS controls the orders too.** OPOS would answer for the conventions' sales records and their
  tax duties, which are not its own, and for a contract it is not a party to.
- **OPOS and each convention as joint controllers.** It needs an arrangement under Art. 26 with every
  convention, and both answer every request, where the convention alone decides why and how long an
  order is kept.

## Consequences

- OPOS and each convention keep an agreement on processing on the convention's behalf, with what
  Art. 28(3) of the GDPR asks of it.
- [PRODUCT.md, 10. Personal data and privacy](../PRODUCT.md#10-personal-data-and-privacy) states the
  split.
