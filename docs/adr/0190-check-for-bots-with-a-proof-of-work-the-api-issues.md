# 0190. Check for bots with a proof of work the API issues

- Status: Accepted
- Date: 2026-12-18

## Context

Placing an order needs a passed bot check
([checkout and orders](../specs/0004-checkout-and-orders.md), O4, Q3). Until one was chosen, a
stand-in passed one fixed token on `local` and `dev` and nothing passed on production, so a shop
there placed no order
([0052](0052-stand-in-for-the-bot-check-until-the-portal-has-one.md)). That blocked the first
production shop.

The check runs in the portal, which loads nothing from another origin outside the consent banner
([0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)). The check is strictly
necessary, so refusing it in the banner would close checkout. The shop's pages meet WCAG 2.1 AA, so
a puzzle the buyer has to see or hear cannot be the only way through.

## Decision

- The bot check is a proof of work in the way ALTCHA does it, written in the API and the portal
  with no dependency. The API issues a challenge: a random salt carrying its expiry, the SHA-256
  of the salt followed by a secret number from 0 to a maximum, and an HMAC-SHA-256 signature of
  that hash. The portal finds the number with WebCrypto before it sends an order, and sends the
  salt, the number and the signature as the order's bot check token. The API recomputes the hash,
  checks the signature and the expiry, and passes the token once.
- The buyer is asked nothing and nothing comes from another origin. In headless Chromium,
  25,000 digests (the average) took 0.14 s and 50,000 (the most) 0.28 s; with the processor
  throttled four times, as a mid-range phone, 0.58 s and 1.08 s.
- A challenge lives ten minutes. Each process of the API remembers the solutions it passed until
  they expire, so one solution places one order on each replica at most.
- The key that signs challenges is derived from `INVITE_SECRET` by HKDF under a label of its own:
  the deployment gains no secret, and nothing signed with one key passes for the other.
- The same check runs on every environment. `local` and `dev` also pass the stand-in token of 0052,
  for the tests that place orders without solving a challenge; production does not.

## Alternatives

- **Google reCAPTCHA, scored**, as the shop brief proposed. A script and cookies from Google on
  checkout need an exception to 0026, and a low score falls back to a puzzle that fails WCAG 2.1 AA
  on its own.
- **The ALTCHA widget and its library.** Same algorithm, but it adds two dependencies, a web
  component with its own texts outside Lingui, and a worker script, all for about sixty lines of
  hashing.
- **Remembering spent solutions in the database.** That would refuse a replay on every replica,
  but it adds a table and a write to every order. A replay still costs a solved challenge, expires
  in minutes, and counts against the per-address limit on placing orders.
- **A secret of its own for the key.** Cleaner to rotate, but it adds a generated secret, its
  ExternalSecret and an operator's apply before the release, for a key whose challenges live ten
  minutes.

## Consequences

- A shop sells on production once this is released.
- At this difficulty the check stops a client that does not run the portal's challenge, not a
  script that hashes natively, which solves one in milliseconds. What holds a script back is that
  every order needs a fresh challenge and the limits on placing orders per address. Scripted buying
  of limited tickets from many addresses is not stopped by this check.
- A solution replayed to another replica, or to one restarted since, passes there once more
  within its ten minutes.
- Rotating `INVITE_SECRET` also rotates the bot check's key: the challenges issued before then
  fail, and the portal draws a new one on the buyer's next try.
- The difficulty is one constant of the API. Raising it slows every buyer's device as much as a
  script's.
