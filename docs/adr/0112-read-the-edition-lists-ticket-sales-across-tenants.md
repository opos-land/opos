# 0112. Read the edition list's ticket sales across tenants in one query

- Status: Accepted
- Date: 2026-11-29

## Context

The card of a coming edition on the portal's home page says where its ticket sales stand: from
what price a ticket sells, free, not started, sold out or over. What it is made of, the shop, its
ticket types with their price tiers and the orders that hold places, lives under each tenant's row
security, out of the reach of the cross-tenant role of the list
([0043](0043-list-every-published-edition-on-the-portals-home-page.md)). `GET /public/editions`
therefore read each listed edition's sales in its tenant's transaction, as the shop's offer does:
a dozen statements for every listed edition, one edition after another. On Dev, a list of two
coming editions answered in over a second, against a tenth of a second for the past ones, which
read no sales; the time grew with every listed edition, and a failure in one tenant's transaction
answered the whole list with a `500`.

The home page is the first thing a visitor sees, and it has to answer fast for the first visitor
too, whoever came before.

## Decision

The list reads the sales of every edition of a page in one statement on the cross-tenant role,
and opens no tenant's transaction. This is the one cross-tenant read of what a tenant sells and of
what its orders hold, taken on purpose for this route alone.

- It reads only published editions of tenants that are not suspended, whatever identifiers it is
  given; the ticket types of an opened shop alone, and none that is hidden.
- Of a ticket type it reads what its state in the shop's offer depends on: its sale window, its
  capacity, whether it is shown outside its window and its price tiers. Of orders it reads the sum
  of the places they hold of a ticket type. It reads no name or text, no perk, no supporter
  price, nothing a ticket type offers, nothing of an add-on, of merchandise or of a discount code,
  and no order, buyer or amount.
- The state is told by the same code as the shop's offer, from those rows, and the answer carries
  the summary alone: a state and the range of prices on sale now.
- The exception is not a pattern. No other feature reads a tenant's catalog or orders across
  tenants; a slow tenant read is made faster inside its tenant's transaction. The read, its
  columns and its filters change only on the user's explicit request, with a decision record that
  supersedes this one.

## Alternatives

- **Read each edition's sales in its tenant's transaction on every request** (the state before):
  turned down for its time, which grows with the list, and for tying every convention's listing to
  the slowest one.
- **Keep what was read in the API's memory for five minutes, and read a few editions at once**:
  the visitors within the five minutes wait for nothing, but the first one past them, and the
  first after every start of the API, still waits for a tenant's transaction of every listed
  edition, a few at a time: about half a second on Dev with two editions, and over a second from
  five. A card would lag its shop by up to five minutes, and each API process would keep its own
  memory.
- **A table of summaries a job refreshes, which the list reads across tenants**: no request waits
  for a tenant's transaction, but it takes a table under row security, grants to the cross-tenant
  role, a job and its spec, and a card lags its shop by the job's interval.
- **Compute the public state in one cross-tenant SQL query**: the offer's rules, the sale window,
  the tier in force, what is hidden and what sells out, would live twice, in the offer's code and
  in SQL, and drift apart.
- **A `security definer` function that answers the rows to the tenant role**: no runtime role
  executes such a function
  ([ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation)), and the cross-tenant
  role with its grants by column is the place the cross-tenant reads already live.

## Consequences

- The list answers a page of coming editions in two statements, whatever their number, and a card
  says what its shop says at that moment.
- The cross-tenant role reads, for the first time, rows that are not public as they stand: a
  price tier that is not in force yet, the window of a ticket type the shop does not show yet and
  the number of places orders hold. They reach the API's memory for the length of a request and
  never an answer. A mistake in this one query, or a column added to it, would let a tenant's
  commercial data out for every convention at once: the query, its grants in `globalReads` and
  the shape of what it reads are pinned by tests, and the method, the migration and AGENTS.md
  warn against changing or copying it.
- The grants are by column, on `ticket_types`, `ticket_type_price_tiers`, `order_lines`, `orders`
  and `edition_shops`; `pnpm db:verify` refuses any other.
- The contract's `ticketSales` is null only for a past edition.
