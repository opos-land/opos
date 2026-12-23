# 0204. Let the admin count editions, shops and files across tenants, and never orders

- Status: Accepted
- Date: 2026-12-23

## Context

The admins run the platform and see no number of it: how many conventions got as far as an open
shop, which one stands still, how the accounts grow, who fills the storage. The
[statistics](../specs/0035-platform-statistics.md) are to say so in the admin application.

The database role of the admin routes reads by column only what they use, and of a tenant nothing
but its own row and its heads
([0030](0030-guard-admin-access-with-its-own-role-application-and-second-factor.md),
[ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation)): it reads nothing of a
tenant's editions. How far a convention has come lies exactly there.

The number an admin may ask for first is what the conventions sell. The rows it is made of are the
convention's: OPOS keeps the data of orders on its behalf and at its instruction
([0200](0200-let-a-convention-control-the-data-of-its-orders.md)), and one read alone crosses
tenants into them ([0112](0112-read-the-edition-lists-ticket-sales-across-tenants.md)).

## Decision

- `opos_admin` reads, by column, when an edition starts and ends and whether it is published,
  whether its shop is open, the size of a tenant's files and when an account was created. With
  them go the identifiers that join these rows, and nothing else.
- It reads no name, address or text of an edition, nothing a shop is set up with, no name of a file
  and nothing of a tenant's team but its heads.
- The statistics hold nothing of what a convention sells: no order, ticket, price, amount or
  provider account, not even as a sum over every convention. The role gains no privilege on those
  tables, and 0112 stands as it is.
- The numbers are counted when the screen is opened, on the role's own connection, behind the same
  guard as every admin route. No tenant transaction opens and nothing is stored.

## Alternatives

- **The sums of orders and revenue, for each convention or for the platform.** They would show
  every admin what each convention earns, which no convention agreed to, and use the data of
  orders for a purpose of the platform's own. They would also widen the one exception to tenant
  isolation, whose record says it is no pattern. The platform takes no share of the sales, so it
  needs no such number to run.
- **A tenant transaction for each convention.** The admin routes open none, a suspended tenant
  refuses it, and the time would grow with every convention.
- **A table of totals a job refreshes.** It takes a table, a job and its privileges, and shows old
  numbers, for counts Postgres answers at once at the platform's size. It is worth another look
  when they no longer do.
- **A view that answers totals alone**, owned by `postgres`, so that the role never reads a row. It
  would hide only dates and states, which the screen shows for each convention anyway, and would
  bring a second way of granting beside the columns `pnpm db:verify` checks.
- **Metrics pushed to Cockpit** ([0157](0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md)).
  They are kept 31 days, cost by the sample and need an account at the hosting provider. They tell
  whether production runs, not how the conventions get on.
- **An analytics tool.** The admin application holds no tracker
  ([0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)), and what is asked lies
  in the database already.

## Consequences

- Not built yet.
- An admin sees the dates of an edition that is not published, without its name.
- A taken-over API process that holds `opos_admin` could read those dates and states too, of every
  tenant; it still reaches no order through that role.
- A new number of the statistics that needs another column is a new privilege, and one about sales
  needs a record that supersedes this one and 0112.
- Deleted accounts and conventions leave no row, so they drop out of the numbers of past months as
  well.
- Nothing records when an account was last active, so the statistics cannot say it.
