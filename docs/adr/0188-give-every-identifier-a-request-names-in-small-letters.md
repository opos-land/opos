# 0188. Give every identifier a request names in small letters

- Status: Accepted
- Date: 2026-12-16

## Context

An identifier is a `uuid`, one whatever the case of its letters, and Postgres answers every `uuid`
in small letters. The contract took one with `z.uuid()`, which accepts capitals, or as plain text
where the address names a row. A handler that compares an identifier the request named with one
the database answered, in memory, then found nothing: a cart naming its ticket type in capitals
was refused as unavailable, and "Pay now" at an address naming the order in capitals answered
`404`. The portal sends identifiers as the API gave them, so only another client of the API met
it.

## Decision

The contract gives every identifier its routes take in small letters, before any handler sees it; an
identifier of another service, whose case may carry meaning, stays as it was sent. It names an
identifier through `uuid()` of `packages/contract/src/common.ts`, which refuses what is no uuid, or
through `textId()` where a handler answers `404` for an identifier that is no uuid (an address, a
row a body names), which refuses nothing. A test of the contract fails on `z.uuid()`, `z.guid()` and
an identifier, or a list of them, taken as plain text.

## Alternatives

- **Compare without regard to case in each handler.** Every comparison of identifiers in memory
  would have to remember it, and a new one would bring the fault back.
- **Refuse an identifier in capitals.** A valid identifier would be refused, and an address
  naming one would answer `400` where a row that is not there answers `404`.
- **Make every identifier in an address a `uuid()`.** An address naming no uuid would answer `400`,
  where the rules of tenant isolation answer `404`.

## Consequences

- A handler compares identifiers as strings, and no handler lowercases one itself.
- An identifier the API answers is in small letters, as the database gives it.

## Sources

- Issue #359; review of #358, which fixed its own case of it.
