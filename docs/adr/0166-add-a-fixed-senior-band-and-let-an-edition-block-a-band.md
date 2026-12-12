# 0166. Add a fixed senior band and let an edition block a band

- Status: Accepted
- Date: 2026-12-12

## Context

An edition divides its ticket holders into three fixed age bands, child, teen and adult, by two
ages it sets, and each ticket type allows some of them
([catalog](../specs/0003-catalog.md)). A convention lets a child under 13 in free with no ticket,
and the shop must not sell one a ticket, not even a free one; it lets a senior from 65 in on a free
ticket type, while a senior may still buy any other. Neither rule fits three bands: a senior is an
adult, and a band no ticket type allows only refuses the buyer with the names of none
([age band messages and blocks](../specs/0026-age-band-messages-and-blocks.md)).

## Decision

- A fourth fixed band, senior, from a third age an edition may set above the adult's. Without it
  the edition keeps three bands. A senior has no guardian rule.
- An edition may set a message for each band, which checkout shows once the band is chosen, and
  may block a band, which then needs a message: the shop sells no ticket to it and shows the
  message instead. No ticket type allows a blocked band.
- The settings of the bands are rows of an edition table of their own, one a band set, beside the
  ages the edition's shop keeps.

## Alternatives

- **Bands each edition names and divides itself.** It fits any convention's rules, but the guardian
  rules, the scanner, the dashboard, the exports and the translations all name the bands, and each
  would have to follow bands no one knows in advance. No convention has asked for more than four.
- **A band no ticket type allows counted as blocked.** It needs no switch, but hiding the last
  ticket type of a band would block it unasked, and a band left out by mistake would read as a
  rule.
- **A column of the edition's shop for each band's switch and message.** Eight columns that grow
  with every band, where a table holds one row a band set.

## Consequences

- The age band enum, the contract's bands and every list of bands gain senior: a breaking change
  of the contract.
- A ticket type allows the senior band on its own; the existing ones allow it where they allow an
  adult, so an edition that sets the senior age keeps selling to those ticket holders.
- A free ticket a senior is offered is placed from an account, like every order with nothing to
  pay ([0165](0165-place-an-order-with-nothing-to-pay-only-from-an-account.md)).
