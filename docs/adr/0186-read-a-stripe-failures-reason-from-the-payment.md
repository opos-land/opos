# 0186. Read a Stripe failure's reason from the payment, not from its event

- Status: Proposed
- Date: 2026-12-17

## Context

The Stripe module ([0183](0183-take-payments-through-stripe-beside-przelewy24.md)) names one API
version in every call it makes, but Stripe words the events it sends to a webhook endpoint at the
endpoint's own version. An endpoint takes the account's default version unless one is chosen when
it is created, cannot be changed afterwards, and is created by the org in Stripe's Dashboard, which
offers the account's default or the latest version, never the module's. The request that caused an
event does not change how it is worded, and neither does reading the event again through the API.

The module read a failed payment's reason from `payment_intent.payment_failed` itself. From
`2026-09-30.endive` on, Stripe tells a refused BLIK payment by its own decline code: the code was
wrong, it expired, the buyer canceled, a limit was exceeded, the bank declined. An older version
words every one of them `generic_decline`. Through an endpoint at an older version, which is what
Dev's sandbox has, every refused BLIK code read as a decline, and the buyer was told the payment
was declined when the code was wrong or ran out. A card's decline codes are the same in both
versions. The weekly check of the sandbox
([0185](0185-check-stripes-answers-against-a-sandbox-of-ci-weekly.md)) built the failure's event
from the payment read at the module's version, so it could not see this.

Stripe clears a payment's last error once the payment changes, as when the buyer tries again on the
same session's page, and its events come in no guaranteed order.

## Decision

- A failure's event serves to tell which attempt failed and which payment. The module reads the
  failure the payment holds, at its own version, with one call to Stripe per failure. The port of a
  payment provider gains a `failure` that a module may give: a notification of a failure names the
  provider's payment, the API asks the provider between two transactions, as it does to take a
  payment ([0047](0047-take-a-payment-in-three-steps-around-the-providers-call.md)), and a provider
  without it is told by its notification alone, as Przelewy24 is.
- A payment that holds a failure records that failure, a canceled one included. One that moved on
  since records none: Stripe took it, holds it or is taking it, or its buyer is trying again, and
  what comes of it is notified on its own, so its buyer is not shown a failure. One with no error,
  another attempt's or one Stripe does not know records what the event told.
- When Stripe does not answer the read, an attempt that holds no failure yet records what the event
  told at once, and the notification is refused as unavailable, so that Stripe repeats it; the
  repeat records the payment's failure, unless the payment has moved on by then. The event's
  wording never replaces a failure already recorded.
- A failure of an attempt already confirmed or ended asks Stripe nothing.
- The reason of the failure delivered last stands. No order of events is kept: every delivery reads
  the payment as it is then, and a reason decides only what the buyer and the orgs are told, never
  a payment or an order.

## Alternatives

- **Ask every org to create its endpoint at the module's version.** It rests on every org doing
  so, an endpoint already created keeps its version, and the module cannot read the version an
  endpoint uses, as one at the account's default names none.
- **Thin events of Stripe's event destinations.** They carry no object and are read at the
  caller's version, but they ask every org for a new destination and its secret, and a read of the
  object for each event, a completed session included.
- **Read the event again through Stripe's API.** An event keeps the version it was made at.
- **Read the reason from the payment's charge.** Its outcome tells a refused BLIK code as
  `generic_decline` at every version.
- **Make the port's `read` call the provider.** It runs inside the tenant's transaction, which a
  call out never does, and every provider would pay for a call only Stripe needs.
- **Leave the failure unrecorded until Stripe answers.** The buyer would see no reason until
  Stripe repeats the notification, after a wait Stripe does not state.
- **Record the event's reason and answer Stripe well.** The read would never be repeated, and a
  refused BLIK code through an older endpoint would stay a decline.

## Consequences

- A refused BLIK payment tells its buyer and the orgs the same reason whatever the version of the
  endpoint, and the weekly check reads the failure as checkout does.
- A failure costs one call to Stripe, under the account's own rate limit, and a key that cannot read
  payments refuses every failure's notification until it is replaced, as it already refuses a
  payment's.
- A failure whose event is read after the payment moved on records nothing: the attempt keeps no
  trace of a decline the buyer got past. One recorded from its event while Stripe did not answer
  stays, when the payment moved on before the repeat.
- A late repeat may put an older reason over a newer one, until the next failure's event.
- A completed session is still read from its event: the fields it reads are the same at every
  version since `2024-11-20.acacia`, and the payment it names is read at the module's version when
  it is settled.

## Sources

- [opos-land/opos#395](https://github.com/opos-land/opos/issues/395)
- Stripe's documentation of webhook versioning, of the PaymentIntent's `last_payment_error` and of
  the BLIK decline codes of `2026-09-30.endive`
