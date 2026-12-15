# Stripe

- Status: Implemented
- Domain owner: the domain owner of tickets ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0183](../adr/0183-take-payments-through-stripe-beside-przelewy24.md); every business
  decision of [Przelewy24](0005-przelewy24.md) holds for Stripe as it was taken there; read
  against Stripe's API reference and its guides of Checkout, BLIK, P24, placing a hold, webhooks,
  restricted keys and refunds, on 2026-12-14

## Goal

A second payment provider behind the port of [checkout and orders](0004-checkout-and-orders.md): a
convention that settles through Stripe connects its own Stripe account, and its buyers pay by
card or BLIK on Stripe's page. It serves steps 4 and 6 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)) beside Przelewy24. The spec
decides only what is Stripe's own: every rule of the order stays in checkout and orders, and
every question the domain owner answered for Przelewy24 is answered the same here.

## Business rules

The **Source** column names what a rule rests on: "docs" for Stripe's documentation, a rule of
[Przelewy24](0005-przelewy24.md) whose decision it keeps (such as "0005 N4"), "new" for a rule
Stripe needs that Przelewy24 had no counterpart of.

### The account

| #   | Rule                                                                                                                                                                                                                                                                                                                                  | Source                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| A1  | An org connects the convention's account by giving a restricted API key of the account and the signing secret of a webhook endpoint it created in Stripe's dashboard, for the address the provider account's screen shows, and turns card and BLIK on in the account's payment methods settings. A full-access secret key is refused. | docs: restricted keys, webhooks; new |
| A2  | The endpoint listens to two events: `checkout.session.completed` and `payment_intent.payment_failed`. The key reads and writes Checkout Sessions and PaymentIntents, and reads charges and the balance.                                                                                                                               | docs: permissions; new               |
| A3  | A sandbox key takes no money: it connects as the test account anywhere, and as the real account only where no real money is taken. The key's prefix says which it is.                                                                                                                                                                 | 0005 A2; spec 0023 T3                |
| A4  | The key is checked by reading the account's Checkout Sessions with it. The signing secret and the key's other permissions are proven only by the first payment a buyer starts: the provider account's screen says so, and that a test account proves them before a sale.                                                              | 0005 A4; docs: restricted keys       |
| A5  | Two sets of credentials name one account only when their key is the same. A new key gives way to the stored one as any other account does: once no payment is under way, or once Stripe refuses the stored one.                                                                                                                       | 0005 A1; ARCHITECTURE.md             |
| A6  | The account sells in PLN.                                                                                                                                                                                                                                                                                                             | 0005 A6                              |
| A7  | A live key's account is not ready until an org confirms that Stripe activated it, as for Przelewy24: reading with the key does not tell an activated account from one Stripe has not activated. A sandbox key needs no confirmation.                                                                                                  | spec 0031 A1; 0005                   |

### The shop's pages

| #   | Rule                                                                                                                                                                       | Source                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| G1  | The shop names two methods: BLIK and card. Przelewy24 through Stripe is not offered.                                                                                       | new                       |
| G2  | The module limits the email to no fewer characters than the shop itself does.                                                                                              | 0005 G2                   |
| G3  | The shop shows no consent of Stripe's, and the module requires none of checkout.                                                                                           | 0005 G3                   |
| G4  | The shop's footer names Stripe as the payment provider. It shows no logo until the designer places one from Stripe's own assets.                                           | 0005 G4                   |
| G5  | An order whose total is above nothing and below Stripe's lowest charge, 2.00 PLN, is refused before it is placed, and the shop's summary says so before the buyer goes on. | new; docs: minimum charge |

### A payment attempt

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                        | Source                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| T1  | Each payment attempt is a Checkout Session of its own, which carries the attempt's identifier as its reference and in its metadata and its payment's. A new attempt voids no earlier one.                                                                                                                                                                                                                                   | 0005 T1                                      |
| T2  | The attempt is saved before the session is created. The session carries the amount in grosze, PLN, one line named by the convention and the order's number, the order's email and the language of the buyer's interface. The buyer's name is not sent, no customer is created and no receipt is asked for.                                                                                                                  | 0005 T2                                      |
| T3  | The session closes 31 minutes after it starts: Stripe's shortest time, 30 minutes, with a minute for the clocks. A payment made after the order's hold is a payment after the hold, as checkout and orders takes it.                                                                                                                                                                                                        | 0005 T3; docs: `expires_at`                  |
| T4  | The session offers card, with Apple Pay and Google Pay, and BLIK. A card payment is held, not taken: Stripe takes it only when the order takes it. A BLIK payment is taken at once, since Stripe cannot hold one.                                                                                                                                                                                                           | 0005 T4 and N4; docs: placing a hold, BLIK   |
| T5  | The buyer stays at Stripe until the result is known, so a paid buyer returns to "Paid".                                                                                                                                                                                                                                                                                                                                     | 0005 T5; docs: Checkout's wait for a webhook |
| T6  | The buyer's return says nothing of how the payment ended: it carries the order's result token alone, and every return without a confirmation shows "Not paid yet".                                                                                                                                                                                                                                                          | 0005 T6                                      |
| T7  | The attempt keeps Stripe's identifier of its session from the moment it starts: Stripe finds a session by that identifier alone, and only that session, or once confirmed its payment, is the attempt's: in an account two conventions share, either can open a session naming the other's attempt. An attempt whose start Stripe did not answer has none, and was never paid: its buyer never had the address of its page. | new; docs: listing Checkout Sessions, search |
| T8  | A failed payment, as `payment_intent.payment_failed` reports it, records the attempt as failed, with Stripe's code and message kept for the orgs. A failure does not close the attempt: a payment confirmed for it later still counts.                                                                                                                                                                                      | 0005 T8                                      |
| T9  | The buyer is shown a reason from the shop's own list, chosen by Stripe's decline code or error code, and the general one for a code the module does not know.                                                                                                                                                                                                                                                               | 0005 T9                                      |
| T10 | Nothing of a card or a bank account an event carries is stored or logged.                                                                                                                                                                                                                                                                                                                                                   | 0005 T10                                     |

### Confirming a payment

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Source                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| N1  | A notification counts only once its signature holds: an HMAC with SHA-256 over its timestamp and its exact bytes, with the convention's own signing secret, no older than five minutes. A completed session names the attempt, the amount, Stripe's identifier of the payment and when the event was made.                                                                                                                                                                    | 0005 N1; docs: webhooks          |
| N2  | A payment its order takes is finished with Stripe at once: a held card payment is captured, and only a payment Stripe answers as taken makes the order "Paid". The order is decided on what Stripe took, which a capture for less in Stripe's dashboard makes less than the session's total.                                                                                                                                                                                  | 0005 N2                          |
| N3  | A payment that sends its order to "Needs review" is finished too: the money is then with the convention, and declining the order leaves returning it to the org, in Stripe's dashboard.                                                                                                                                                                                                                                                                                       | 0005 N3                          |
| N4  | A payment its order no longer needs is refused where Stripe can: a held card payment is canceled, which costs nothing and leaves the money with the buyer. A BLIK payment was taken at once and cannot be refused: its money is with the convention, and the orgs are alerted, as for any payment that could not be refused. A payment Stripe does not say is held or taken, such as one whose cancel did not answer, is confirmed only when Stripe repeats its notification. | 0005 N4; checkout and orders Y10 |
| N5  | Stripe repeats a notification it was not answered well for up to three days. Each repeat is answered as the first was and changes nothing.                                                                                                                                                                                                                                                                                                                                    | 0005 N5; docs: webhooks          |
| N6  | Asked for an attempt's state, the module reads its session and the session's payment. A payment held or taken counts as made at Stripe's own time of its charge; a session open, expired or whose payment was canceled is not paid; a payment Stripe is still processing is neither, and is asked about again.                                                                                                                                                                | 0005 N6                          |
| N7  | The money of a payment taken is with the convention. The money of a held card payment that was canceled is with the buyer: the card's bank releases it. The buyer's email says so.                                                                                                                                                                                                                                                                                            | 0005 N7; docs: refunds           |
| N8  | An attempt keeps Stripe's identifier of its payment, by which an org finds it in Stripe's dashboard, and Stripe's fee once Stripe gives it.                                                                                                                                                                                                                                                                                                                                   | 0005 N8                          |
| N9  | OPOS asks Stripe for no refund.                                                                                                                                                                                                                                                                                                                                                                                                                                               | 0005 N9                          |
| N10 | An email of a payment tells of the payment that queued it, whatever the order took before or after it: with BLIK taken and a held card canceled for one order, the orgs are told of the BLIK payment and the buyer of each where its money is.                                                                                                                                                                                                                                | new                              |

## Shape

### The module

`apps/api/src/modules/payments/stripe` implements the port of
[checkout and orders](0004-checkout-and-orders.md) and holds no table of its own. It calls
Stripe's REST API with `fetch`, form-encoded, with the key as a bearer token, a pinned API
version, and the attempt's identifier as the idempotency key of the session it opens. A capture
and a cancel carry no key: Stripe answers a key with its first answer for 24 hours, an error of its
own included, while the payment read before each says whether it is still held.

| Operation      | For Stripe                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `connect`      | lists one Checkout Session with the key; a key that is not a restricted one is refused before it is sent                                                                                      |
| `requirements` | an email of up to the shop's own limit; no consent and no logo                                                                                                                                |
| `methods`      | the two of G1                                                                                                                                                                                 |
| `start`        | creates the session with T1–T4, the card held and BLIK taken; answers its page, and its identifier for the attempt to keep (T7)                                                               |
| `read`         | checks the signature over the bytes as they came, then reads a completed session as a payment (N1), a failed payment as a failure (T8), and any other event of the attempt as nothing         |
| `settle`       | reads the payment: captures it while it is held, answers it settled once taken, with what Stripe took (N2), and unavailable otherwise, for Stripe to repeat its notification                  |
| `refuse`       | cancels a held payment and says it was refused; says a payment already taken was not; unavailable otherwise (N4)                                                                              |
| `state`        | reads the session with its payment and its charge (N6); an attempt with no session is not paid (T7)                                                                                           |
| `moneyWith`    | N7                                                                                                                                                                                            |
| `information`  | N8: the payment's identifier, and the fee from its charge's balance transaction when it is in PLN, read after the payment was finished and again by the payments export while it is not there |

The credentials live in `payment_provider_accounts.credentials`. The session's identifier lives in
`payment_attempts.provider_reference` from the start, and the payment's in its place once the
payment is confirmed: the port's `start` answers it, and the port's `AttemptOf` carries it to the
module.

### Notifications

Stripe sends every event of an account to the one address its endpoint names, not to an address
for each payment. The API takes them at `POST /payments/{provider}/notifications`, beside the
addresses of an attempt. The module reads the attempt a notification names from its body before
anything else is judged; from there it is taken as one of an attempt's addresses is: the same
cross-tenant query of a payment attempt by its identifier, the signature checked with that
tenant's own secret inside its tenant transaction. A notification the API does not take is
answered `200`, changes nothing and is logged with why, so that Stripe neither repeats it nor turns
the endpoint off: one that names no attempt or an attempt this API does not hold, an event of the
account no attempt of OPOS made, and one whose signature does not hold under its attempt's account,
as each endpoint of an account two conventions or two environments share receives the other's
events. A suspended convention's attempt answers as an unknown address, as at an attempt's own.
One whose attempt's account this API cannot open the credentials of is answered `503`, so that
Stripe repeats it once they open again.

The route lies outside the oRPC contract, as the send-email hook does: its signature is judged
over the bytes as Stripe sent them, which only the HTTP request keeps.

### Routes and screens

The provider account's screen ([shop setup](0002-shop-setup.md)) shows the fields of A1, the
address of the notifications to enter in Stripe's dashboard, and the events of A2 in the hint of
the signing secret. The provider account's state answers that address for each provider that
takes its notifications there.

### Seed

None: the seed's conventions use the fake provider.

## Tenant isolation and permissions

- A notification reaches its tenant through the cross-tenant query of a payment attempt by the
  identifier its body names. Its signature is checked with that tenant's own signing secret,
  inside its tenant transaction, before anything else is read. A body that names another
  convention's attempt is judged with that convention's secret, and its own cannot sign it.
- The credentials are read by the module alone and leave the API only toward Stripe. No log line
  holds a key, a secret, a signature or an email address.
- One convention's credentials never capture or cancel another's payment: the module takes them
  from the tenant context of the request, never from its input.

## Tests

Unit, beside the module:

- The signature against a value worked out by hand from Stripe's documentation; a timestamp older
  than five minutes; a header with two `v1` signatures; a header with none.
- The prefixes of A1 and A3; the form encoding of nested fields; the reasons of T9; the end of
  the session of T3.

Integration, in `apps/api/test`, against a stand-in for Stripe's API that answers as the
documentation says:

- Connecting: a key read well, a key Stripe refuses, a full-access key refused before it is sent,
  a sandbox key as the test account, Stripe out of reach.
- The shop names two methods and asks no consent; an order below Stripe's lowest charge is refused
  before anything is written, and one of the lowest charge is placed.
- An attempt: a session of its own, saved first, its identifier kept, the buyer sent to Stripe's
  page; an attempt Stripe did not answer, and one it refused.
- A card payment: captured, and only then the order paid; a repeat changes nothing; a capture
  that does not answer, then the repeated notification; one captured for less in Stripe's
  dashboard, its order sent to review.
- A BLIK payment: taken, the order paid with no capture.
- A notification with a bad signature, too old, for another convention's attempt, one that names
  no attempt and one that names an attempt this API does not hold: each answered `200`, changing
  nothing.
- A payment an order no longer needs: a card payment canceled and the buyer told the money is with
  them; a cancel that does not answer, then the repeated notification; a BLIK payment kept, the
  orgs alerted; a BLIK payment kept and a card one canceled for one order, each email telling of
  its own.
- A payment made within the hold whose notification never came: found through `state`, then
  finished; an earlier attempt paid instead of starting another.
- A failed payment: the attempt failed with Stripe's code, the buyer's reason from the list, the
  general one for a code the module does not know; a payment confirmed afterwards still counts.
- No column and no log line holds a key, a secret or a card's details.

In a Stripe sandbox, by hand, before the first convention sells: what Stripe's documentation does
not settle, as [issue 363](https://github.com/opos-land/opos/issues/363) lists it.

## Out of scope

- Refunds through Stripe's API; the payout a payment went into.
- Przelewy24 through Stripe, delayed payment methods and any method beside the two of G1.
- Another currency than PLN.
- Stripe Connect, and an endpoint OPOS creates in the convention's account.
- Closing a session at the end of the order's hold.

