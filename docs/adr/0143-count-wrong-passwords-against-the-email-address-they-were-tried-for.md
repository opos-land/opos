# 0143. Count wrong passwords against the email address they were tried for

- Status: Accepted
- Date: 2026-12-04

## Context

A sign-in with a password counted only against the client IP address, under the limit the public
routes of authentication share
([0095](0095-count-a-rate-limit-against-what-a-request-proves.md)). Nothing tied the tries to the
account they aimed at, so the guesses at one account's password grew with the addresses a guesser
held: an IPv6 network gives thousands. An account without a second factor and with a guessable
password could be taken over that way. 0095 turned down counting tries against what they aim at,
since anyone could spend them, for a discount code every buyer shares.

## Decision

- A sign-in that Supabase Auth refuses for a wrong password counts against the email address it
  was tried for, trimmed and in lower case, from any client IP address: twenty in fifteen minutes.
  An address that used them up is refused with `429` before Supabase Auth is asked, the right
  password included, until its window passes.
- A sign-in that succeeds, or that fails for any other reason, spends nothing of the address.

## Alternatives

- **A count per pair of email address and client IP address.** Nobody could lock another out,
  and a guesser with many addresses would guess as before.
- **Leave it to the second factor.** It protects the accounts that turned it on alone.
- **A bot check or a check of leaked passwords at Supabase Auth.** The portal holds no bot check
  yet, and the check of leaked passwords needs a paid plan of Supabase.

## Consequences

- One account's password takes at most about two thousand guesses a day, whatever the guesser's
  addresses.
- Anyone who knows an account's email address can keep its password sign-in refused, fifteen
  minutes at a time, by sending wrong passwords; a sign-in with Google still works, and nothing is
  taken over. Unlike a discount code's, the cost falls on one account, not on every buyer.
- The answer is the same for an address with an account and one without, since Supabase Auth
  refuses both as a wrong password.
- The counters live in the memory of each API process, so the limit holds once per process.
