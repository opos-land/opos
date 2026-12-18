# 0189. Keep a provider account for a day from the start of an attempt nobody confirmed

- Status: Proposed
- Date: 2026-12-16

## Context

A provider account stays in place while a payment is under way, so that a payment is confirmed
with the account it started with
([0093](0093-change-a-provider-account-under-a-payment-only-where-the-payment-loses-nothing.md)).
0093 counts a payment under way while an order awaits payment, and for 24 hours from the end of
the hold of an expired order with an attempt nobody confirmed. It counts nothing of an order
that another attempt settled.

An order may have more than one attempt: a buyer who left a payment page starts another one, and
the first stays payable. A Checkout Session of Stripe stays open 31 minutes from its start
([Stripe](../specs/0032-stripe.md), T3); a transaction of Przelewy24 stays payable until the end
of the hold ([Przelewy24](../specs/0005-przelewy24.md), T3). When one attempt pays the order, the order is paid, or sent to review, and an org may
replace or disconnect the account at once. A payment of the other attempt made after that comes
to OPOS judged with the new account's secret, which does not match: Stripe's notification is
answered `200` and never repeated, as every notification whose signature does not hold is
([0183](0183-take-payments-through-stripe-beside-przelewy24.md)), and Przelewy24's is refused. The
expiry asks about no attempt of a paid order, so the money stays at the old account with no word
to the orgs, where a payment the order no longer needs would have alerted them or told the buyer
where their money is.

This record is the team's proposal after the review of Stripe's payments. The rule is a business
rule of the tickets module: its domain owner confirms it.

## Decision

- A payment is also under way for 24 hours from the start of an attempt nobody confirmed,
  whatever the status of its order: an order paid or settled by another attempt keeps no hold to
  count from.
- An attempt its provider refused to register keeps nothing in place, as under 0093. A refusal is
  marked with the moment the attempt started, and asking once more about an attempt is marked an
  hour after the end of its order's hold at the earliest, which is more than an hour after the
  attempt started: a mark no later than an hour after the start is a refusal.
- An attempt of another provider than the account's keeps nothing in place either: a payment is
  confirmed only with an account of its attempt's provider, so once the account gave way to
  another provider's, nothing of that attempt is confirmed again.
- Everything else of 0093 stands: the three accounts that give way under a payment, and the
  24 hours from the end of the hold of an expired order.

## Alternatives

- **The lifetime of the provider's session or transaction instead of a day.** Stripe's session
  closes after 31 minutes, but a notification answered with an error is repeated for days, and
  Przelewy24 repeats one for hours; its transaction lasts what is left of the hold
  ([Przelewy24](../specs/0005-przelewy24.md), T3), no fixed time.
  0093 already took one day for every provider, a time an org can be told.
- **Close the order's other sessions at the provider once one attempt pays it.** Stripe can
  expire a session, Przelewy24 cannot cancel a transaction, and the call can fail: the account
  would still need keeping. It would keep a buyer from paying twice, which is a question of its
  own.
- **Close the open sessions before an account gives way.** Calls with the credentials about to
  go, for one provider alone, in the route that replaces them.
- **Answer a notification whose signature does not hold with an error, for Stripe to repeat it.**
  Every endpoint of an account shared by two conventions receives the other's events (0183): each
  would be repeated for days.

## Consequences

- A convention that moves to another account, or disconnects its own, also waits a day from the
  start of each attempt nobody confirmed, also of an order another attempt paid. A buyer who
  opens a payment page and leaves it holds the account that long.
- A payment of such an attempt made after its order was paid is found and handled as a payment
  the order no longer needs: a BLIK payment stays with the convention and its orgs are alerted, a
  card payment is canceled, a Przelewy24 payment is not verified and its buyer is told.
- No column is added: the moment an attempt started and its mark tell a refusal apart.
- A signing secret of the same Stripe account given wrong still loses the events of such an
  attempt, since nobody asks Stripe about an attempt of a paid order; that is not decided here.

## Sources

- The review of Stripe's payments (#361), raised as #383.
- [Stripe](../specs/0032-stripe.md), T3 and N1; [Przelewy24](../specs/0005-przelewy24.md), T3
  and N1.
