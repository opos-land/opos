# 0145. Let a scanner's token pass where its address is out of refusals

- Status: Accepted
- Date: 2026-12-04

## Context

A request of a scanner's route counts against the scanner its token names, or against the client
IP address when the token names none; an address that has spent those refusals is refused before
a token is looked up ([0095](0095-count-a-rate-limit-against-what-a-request-proves.md)). The
scanners of a venue share its address with every device on its network. 0095 took the
consequence: one device there that sends 300 requests without a scanner's token in an hour stops
every scanner behind the address until the hour passes, and their org moves them to another
network or hands out in the panel.

This record is the team's proposal. The rules are business rules of the tickets module: its
domain owner confirms them.

## Decision

- An address out of refusals is still refused a request with no token, before anything is looked
  up.
- A request of such an address with a token is looked up all the same. A token that names a
  scanner passes and counts against that scanner, as everywhere else; one that names none is
  refused as the address is, `429`, and spends nothing more.
- The lookups of addresses out of refusals take turns: one process runs two of one address and
  eight in all at once, and one that waits five seconds for its turn is answered `503`.
- 0095 stands. Its sentence that an address out of refusals is refused before a token is looked
  up, and its consequence for a device on a venue's network, hold as changed here.

## Alternatives

- **Keep the refusal before the lookup.** One device on a venue's network keeps stopping the
  scanners behind it for an hour.
- **Look up every token of such an address with no bound.** Each made-up token would cost a
  lookup across tenants with no limit at all, which 0095 turned down.
- **A higher count of lookups for such an address.** A device that sends that many stops the
  scanners again, a window at a time: 0095 found that no number fits a venue and a guesser alike.

## Consequences

- A device on a venue's network no longer stops its scanners. A flood of made-up tokens from that
  address makes their requests wait their turn, and only one that fills the turns for five seconds
  answers them `503`.
- An address out of refusals still costs a lookup for each request with a token, a few at once.
- The turns live in the memory of each API process, as the counters do.

## Sources

- [Scanner](../specs/0007-scanner.md); [0095](0095-count-a-rate-limit-against-what-a-request-proves.md),
  Consequences.
