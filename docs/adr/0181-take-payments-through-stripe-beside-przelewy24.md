# 0181. Take payments through Stripe beside Przelewy24

- Status: Accepted
- Date: 2026-12-14

## Context

A convention is paid into its own payment provider account
([0010](0010-send-ticket-payments-to-the-conventions-own-account.md)), and Przelewy24 was taken
as the first provider, with the next one to fit the port or change it
([0054](0054-take-the-first-payments-through-przelewy24.md)). Some conventions settle through
Stripe and cannot sell through OPOS.

Stripe does several things differently from what the port was shaped by:

- it sends every event of an account to the one address of a webhook endpoint, not to an address
  for each payment, and signs the bytes of the request rather than fields of its body;
- it finds a Checkout Session by its own identifier alone: its list filters by nothing a
  merchant chose, and its search is not read after a write and may be a minute late;
- it can hold a card payment and capture or cancel it later, but takes a BLIK payment at once;
- a Checkout Session stays open at least 30 minutes, as long as an order's whole hold.

Every business question the domain owner answered for Przelewy24 is answered the same for Stripe
([Stripe](../specs/0030-stripe.md)).

## Decision

- Stripe is a second payment provider behind the port, as its spec sets it out, loaded in every
  environment. A convention connects its own account with a restricted API key and the signing
  secret of a webhook endpoint it creates itself for the address the account's screen shows.
- Its buyers pay by card and BLIK on Stripe's page. A card payment is held and captured when the
  order takes it, canceled when the order no longer needs it; a BLIK payment is taken at once,
  and one its order no longer needs stays with the convention, the orgs alerted.
- The port changes in five places: `start` answers the provider's identifier of the attempt,
  which the attempt keeps and `AttemptOf` carries back to the module; `read` may judge the bytes
  and headers of the request as they came; a module may read the attempt a notification names
  from its body, which the API then takes at one address for the provider beside the addresses of
  an attempt; `settle` may answer what the provider took, on which the order is decided; `refuse`
  may answer that the provider did not say whether it refused, as a module that did not answer
  does, and the payment is then taken again when its notification repeats, never counted as the
  convention's money.
- A notification at the provider's own address that the API does not take is answered `200`,
  changes nothing and is logged with why: one that names no attempt of this API, and one whose
  signature does not hold under its attempt's account. Every endpoint of an account receives
  every event, each signed with its own secret, so an account two conventions share, or a sandbox
  two environments share, sends each endpoint the other's events; answered otherwise, Stripe
  would repeat them for days and could turn the endpoint off.
- The module calls Stripe's REST API with `fetch` and a pinned API version, as Przelewy24's does,
  with no SDK.

## Alternatives

- **Stripe Connect**, with OPOS as the platform and each convention a connected account. It
  creates the webhook and keys for the convention, and puts OPOS between the convention and its
  money, which 0010 rules out.
- **OPOS creates the webhook endpoint in the convention's account.** No step for the org, and a
  key that may create, change and delete any of the account's endpoints, which Stripe itself warns
  to isolate, and an endpoint created again on every check of the credentials.
- **Take every payment at once.** No capture and simpler, and every payment an order no longer
  needs stays with the convention, where a card's could cost nobody anything.
- **Refund a payment the order no longer needs.** Stripe keeps its fee, and OPOS asks no provider
  for a refund ([Przelewy24](../specs/0005-przelewy24.md), N9).
- **Find a session through Stripe's search, or a table of the module's own.** The search is late
  and not read after a write; the attempt already has a column for the provider's identifier.
- **Przelewy24 through Stripe.** Stripe's terms for it bar ticket and event merchants, and a
  convention that wants it connects Przelewy24 itself.
- **Close a session at the end of the hold.** Another call in the expiry job, for a payment that
  checkout and orders already takes when it comes after the hold.

## Consequences

- A payment after the order's hold is likelier than through Przelewy24: a session stays open up
  to half an hour past the hold.
- A BLIK payment an order no longer needs is returned by an org, in Stripe's dashboard, at
  Stripe's fee.
- The signing secret and the key's write permissions are proven only by a payment: the account's
  screen says so, and a test account proves them before a sale.
- A wrong signing secret shows in Stripe's dashboard as notifications answered well: it is told
  by a test payment that does not pay its order at once, and by the API's log.
- A notification may be taken at the address of its attempt or at the provider's own, and both
  reach the attempt through the same cross-tenant query
  ([ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation)).
- A held card payment whose cancel Stripe never answers stays unconfirmed, and Stripe lets the
  hold go back to the buyer once it lapses.
- A rollback of production to a release before this one leaves the schema as it is and an API
  with no module of Stripe: it starts no Stripe payment and answers Stripe's notifications as an
  unknown address, which Stripe repeats for up to three days, while the expiry leaves the orders
  of those attempts waiting. A release with the module back while Stripe still repeats takes the
  notifications it sends; once the repeats stop, a payment the API has not confirmed is found in
  Stripe's dashboard and settled by hand.
- The module is tested against a stand-in for Stripe's API. What Stripe's documentation does not
  settle is checked in a Stripe sandbox before the first convention sells through it
  ([issue 363](https://github.com/opos-land/opos/issues/363)).
