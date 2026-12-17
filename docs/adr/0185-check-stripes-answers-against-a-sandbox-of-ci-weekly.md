# 0185. Check Stripe's answers against a sandbox of CI weekly

- Status: Accepted
- Date: 2026-12-17

## Context

The Stripe module ([0183](0183-take-payments-through-stripe-beside-przelewy24.md)) is tested
against a stand-in of Stripe's API, written from Stripe's documentation, so that its tests run
without a network, a key or Stripe's rate limits. The stand-in answers as the documentation said
when it was written: when Stripe answers a code or a field the module reads otherwise, the tests
stay green and the module misreads it. The checks of a sandbox by hand found two such gaps, BLIK's
decline codes among them.

Stripe allows calls to a sandbox from CI to check that its answers have not changed, if they are
made infrequently, and a sandbox of their own for them. It does not allow automating its Checkout
page, which has measures against it. It makes a sandbox and a restricted key only in its
Dashboard.

## Decision

- A workflow calls the API of a Stripe sandbox kept for CI once a week, and on demand, never on a
  pull request or a push. It runs the module's own operations against it and passes the answers
  through the module's own reading: a card payment held and captured with its fee, one held and
  canceled, declined cards, a BLIK payment taken, each failure of BLIK the sandbox simulates by the
  buyer's email, and a Checkout Session opened as the module opens it. A difference fails it.
- The stand-in stays the test of the module. A difference the weekly check finds is fixed in the
  module and in the stand-in together.
- The sandbox's restricted key holds the module's permissions alone. A person makes it in Stripe's
  Dashboard and enters it into Secret Manager; OpenTofu writes it into a GitHub environment that
  admits `develop` alone, so the code of a pull request never reads it.
- A failure opens an issue in the public repository, or comments on the one still open, from a job
  that runs no code of the repository and holds no secret: Stripe answering otherwise is no
  weakness of OPOS.
- What happens on Checkout's page, and the notifications Stripe delivers to Dev, stay checks by
  hand.

## Alternatives

- **Run the check on every pull request, or nightly.** A change at Stripe is found sooner, at
  many more calls than Stripe asks for, and a pull request would need the key, which its code
  could read.
- **Replace the stand-in by the sandbox in the module's tests.** The tests would need a network
  and a key, run slower, and fail on Stripe's limits and outages, and a sandbox cannot simulate
  what the stand-in does: Stripe out of reach, a capture that fails, a notification signed wrong.
- **Record Stripe's answers and replay them in the tests.** The recordings age as the stand-in
  does, and still need a call to Stripe to notice it.
- **Drive Checkout's page in a browser.** Stripe's page refuses automation.

## Consequences

- A change at Stripe in what the module reads is found within a week, in an issue.
- An operator makes the sandbox, with card and BLIK turned on and Poland as its country, and its
  key by hand, and rotates the key as every other entered secret.
- The check fails when Stripe is out of reach or the key is revoked, and its issue says so as well
  as a difference.
