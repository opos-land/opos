# Platform statistics

- Status: Implemented
- Domain owner: admin
- Decisions: [0204](../adr/0204-let-the-admin-count-editions-shops-and-files-across-tenants-and-never-orders.md)

## Goal

An admin sees at a glance how the platform grows, which convention stands still on its way to an
open shop and what waits for an admin. The admin application lists the conventions and says none of
it. The feature adds one screen that only reads, beside the ones of
[platform administration](0001-platform-administration.md), and serves step 1 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)) from the platform's side.

## Business rules

| #   | Rule                                                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Only an admin reads the statistics, on the terms of every admin route. Reading them changes nothing and leaves no entry in the log.                                                                                                                                                                                                                |
| S2  | The numbers are those of the moment the screen is opened.                                                                                                                                                                                                                                                                                          |
| S3  | **Waiting for an admin:** the open reports of profiles with the date of the oldest, and the profiles taken down whose account asked for a review. Each leads to its list.                                                                                                                                                                          |
| S4  | **Conventions:** those not suspended, those suspended, and those created in the last 30 days, suspended or not.                                                                                                                                                                                                                                    |
| S5  | A convention that is not suspended stands at the furthest stage any of its editions has reached now: no edition; an edition; a published edition; a published edition with an open shop. The screen says how many conventions reached each stage, one further on counted in the stages before it.                                                  |
| S6  | **Editions**, of conventions not suspended: the published ones that are coming, under way and past, and how many are not published.                                                                                                                                                                                                                |
| S7  | **Accounts:** those with a confirmed email address, and apart from them the unconfirmed ones. Of the confirmed: how many have two-factor authentication on, how many have their profile published, and how many were created in the last 30 days and in the 30 days before.                                                                        |
| S8  | The confirmed accounts created in each of the last 12 calendar months, the current one included, a month being one of Polish time. A month with none counts zero.                                                                                                                                                                                  |
| S9  | **Every convention in a table:** its name, its stage or that it is suspended, when its nearest edition takes place, and the size of the files it keeps. The nearest edition is the one under way or coming that starts first, published or not, which the row says; without one, the last that ended. Its dates are in the convention's time zone. |
| S10 | The table begins with the conventions whose edition is under way or coming, the one that starts first on top; the others follow by name. A row opens the convention's page.                                                                                                                                                                        |
| S11 | No name of an edition, no person, and nothing of what a convention sells: no order, ticket, price, amount or payment provider, not as a total either.                                                                                                                                                                                              |
| S12 | A deleted account or convention is in no number, those of past months included; the screen says so.                                                                                                                                                                                                                                                |

## Shape

### Tables

None is new. `opos_admin` gains the read of these columns, and no write:

| Table            | Columns                                                   |
| ---------------- | --------------------------------------------------------- |
| `accounts`       | `created_at`                                              |
| `editions`       | `id`, `tenant_id`, `starts_at`, `ends_at`, `is_published` |
| `edition_shops`  | `tenant_id`, `edition_id`, `opened_at`                    |
| `uploaded_files` | `tenant_id`, `size`                                       |

### Route

| Route                   | Needs | Answers |
| ----------------------- | ----- | ------- |
| `GET /admin/statistics` | admin | S3–S9   |

It is answered by a database service of its own in the admin module, on the connection of
`AdminDbService`, as the profiles' one is.

### Screens

The admin application gains the tab "Statistics" at `/statistics`, after "Conventions", which stays
the start page:

- the numbers of S3, S4, S6 and S7 as tiles, a group a section, and the stages of S5 in order;
- the months of S8 as a chart, with the same numbers in a table a screen reader reaches;
- the table of S9.

The chart is shadcn/ui's, as on the sales screen of the panel.

### Seed

Nothing is new: the demo conventions hold published and unpublished editions, open shops and files,
one is suspended, and profiles are reported and taken down.

## Tenant isolation and permissions

- The bound of the read is the admin role of the session's account, as of every admin route. It
  opens no tenant transaction.
- The new columns join `adminReads` of `verify.ts`. The role holds nothing on orders, their lines,
  ticket types, price tiers, payment attempts and provider accounts.
- The sentence of [ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation) that the
  admin routes read nothing of a tenant's editions changes with the code.

## Tests

Integration, in `packages/db/test`: `opos_admin` reads exactly its columns, and is refused the name
of an edition and every column of an order.

Integration, in `apps/api/test`:

- The route against every actor of an admin route.
- Each number of S3–S8 before and after rows the test makes, since the database holds other
  tests' rows too: a report closed, a convention suspended, an edition published and then its shop
  opened, an open shop of an unpublished edition, an unconfirmed account, an account created 31 days
  ago and one created at the turn of a month in Polish time.
- A row of S9 for a convention with no edition, with an unpublished one, with a past one and a
  coming one, and with files; the order of S10.
- The answer holds no field but those of its schema, and none of S11.

Admin application: the screen with its numbers, with none of anything, while it loads and when it
fails; a row opens its convention.

e2e: an admin opens the statistics, finds a convention with its stage and opens its page from the
row.

## Out of scope

- What the conventions sell, and any total of it
  ([0204](../adr/0204-let-the-admin-count-editions-shops-and-files-across-tenants-and-never-orders.md)).
- How many accounts are active: nothing records it.
- The numbers of a past day, a chosen range of dates, an export and a report by email.
- The state of the servers, the database and the errors, which Cockpit shows
  ([0157](../adr/0157-alert-on-production-from-metrics-and-logs-pushed-to-cockpit.md)).
