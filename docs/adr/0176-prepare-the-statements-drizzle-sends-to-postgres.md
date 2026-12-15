# 0176. Prepare the statements Drizzle sends to Postgres

- Status: Accepted
- Date: 2026-12-14

## Context

A deployed environment's Postgres is tens of milliseconds from the API, through Supavisor's session
mode ([0115](0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)). A request
waits that long for every round trip to it, so its time is its round trips, far more than the work
of its queries.

Drizzle hands every statement to postgres-js through `unsafe`, which prepares a statement only when
asked, and Drizzle asks only for a query the code names with `.prepare()`. The API named none, so no
statement of it was prepared. postgres-js runs such a statement with parameters in two round trips:
it has the server describe the statement, then sends the values on the answer. It also sends
nothing behind a statement it is describing, so statements issued together still went one by one.
Counted on the local stack, a read of a tenant made 13 round trips around one statement of its
handler, and a write under an edition 30 before its handler ran.

[0039](0039-verify-postgres-tls-against-the-supabase-ca-trusted-by-node.md) and 0115 turned
Supavisor's transaction mode down to keep the prepared statements postgres-js makes, which the API
never made.

## Decision

- The client of every pool prepares the statements Drizzle sends, in a transaction and outside one
  ([client.ts](../../packages/db/src/client.ts)). A statement is kept on its connection, runs in
  one round trip from its second time there, and the statements issued without waiting between
  them travel together.
- A statement with more than 100 parameters is sent unprepared, as before.
- A test counts the round trips of a request through a proxy in front of the local Postgres and
  holds each counted request to its number
  ([round-trips.test.ts](../../apps/api/test/round-trips.test.ts)).

## Alternatives

- **Statements left unprepared.** Two round trips for every statement with parameters, and no way
  to send two together.
- **Each query named with Drizzle's `.prepare()`.** The same result one query at a time, lost by
  every new query that forgets it.
- **node-postgres in place of postgres-js.** It runs an unprepared statement in one round trip,
  but one statement at a time on a connection, so nothing travels together.
- **postgres-js patched to skip the describe.** A fork of the driver to keep up with it.
- **Every statement prepared, whatever its parameters.** A statement whose text grows with its
  input, a list of ids or the rows of an insert, is a new one for each length, and a connection
  keeps them all.

## Consequences

- The same read of a tenant makes 8 round trips and the write under an edition 17. Sending together
  the statements that do not wait for each other's answer, which is now possible, is the next step
  and not part of this record.
- A statement still costs two round trips the first time on a connection, and postgres-js closes a
  connection after 30 to 60 minutes: a process with little traffic meets that more often.
- Postgres keeps a connection's prepared statements in memory until it closes. A statement under
  the bound whose text changes with its input is kept once for each length: a join, a subselect or
  one array parameter in place of a list keeps one text.
- Postgres may run a prepared statement on a generic plan after its fifth run. Should a statement
  suffer from it, `plan_cache_mode` as a setting of the runtime roles brings custom plans back for
  every statement.
- A statement keeps the types Postgres gave its parameters when it was prepared. postgres-js
  prepares a statement again only after the errors Postgres raises for a changed result type, so a
  statement whose result type a migration changed is prepared again at once. One whose parameter a
  migration gave another type, as a text column turned into an enum, fails on every run on that
  connection until it closes. The release still running keeps its connections across the
  migrations of the next, so a migration never changes the type of a column or of a function's
  argument in place: it adds the new one, and a later release drops the old. A migration that only
  adds changes no statement.
- Supavisor's transaction mode stays refused: it would now break every statement.
