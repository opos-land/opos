# 0111. Keep the edition list's ticket sales in the API's memory for five minutes

- Status: Accepted
- Date: 2026-11-29

## Context

The card of a coming edition on the portal's home page says where its ticket sales stand: from
what price a ticket sells, free, not started, sold out or over. What it is made of, the shop, its
ticket types with their price tiers and the orders that hold places, lives under each tenant's row
security, out of the reach of the cross-tenant role of the list
([0043](0043-list-every-published-edition-on-the-portals-home-page.md)). `GET /public/editions`
therefore read each listed edition's sales in its tenant's transaction, as the shop's offer does:
up to 50 transactions of about a dozen statements for one anonymous request, and a failure in any
of them answered the whole list with a `500`.

## Decision

The API keeps the sales it read of each coming edition in its memory, and the list answers them
from there for five minutes. Past them, it reads them again, in the edition's tenant's transaction
and with the shop offer's own code, before it answers. A few reads run at once, whoever asks for
them, and requests that ask for one edition at once read it once. A read that fails answers what
was read before, for half an hour at most, or null for that edition alone, and is not tried again
for five minutes; an edition whose tenant was suspended meanwhile leaves the page, as before.

## Alternatives

- **Read each edition's sales on every request** (the state before): turned down for its cost per
  anonymous request and for tying every convention's listing to the slowest one.
- **A table of summaries a job refreshes, which the list reads across tenants**: no request ever
  waits for a tenant's transaction, and every API process shares the summaries, but it takes a
  table under row security, grants to the cross-tenant role, a job and its spec, for a gain the
  memory gives while one process serves the portal and the coming editions are few. It is the way
  on when either stops being true.
- **Compute the public state in one cross-tenant SQL query**: exact and one query a page, but
  the offer's rules, the sale window, the tier in force, what is hidden and what sells out, would
  live twice, in the offer's code and in SQL, and drift apart.
- **Let the cross-tenant role read the ticket types, their tiers and the places orders hold, and
  filter in code**: it would read hidden ticket types, prices not yet shown and counts of orders,
  beyond the bound of publication.

## Consequences

- A card lags its shop by up to five minutes: a change of a price, the last place sold or a sale
  that opens shows within them. While an edition's sales cannot be read, its card keeps what was
  read, for half an hour at most. The shop's own pages stay exact.
- A visitor's request opens no tenant's transaction while what the list remembers is fresh; the
  first one past the five minutes reads the editions of its page before it answers, a few at a
  time.
- Each API process keeps its own memory, and it is empty after a start.
- The contract's `ticketSales` is null for an edition whose sales could not be read, as for a past
  one; the portal's card then says nothing of its sales.
