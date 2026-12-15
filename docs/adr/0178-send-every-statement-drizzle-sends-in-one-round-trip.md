# 0178. Send every statement Drizzle sends in one round trip, keeping none on a connection

- Status: Accepted
- Date: 2026-12-15

## Context

A deployed environment's Postgres is tens of milliseconds from the API, through Supavisor's session
mode ([0115](0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)). A request
waits that long for every round trip to it, so its time is its round trips, far more than the work
of its queries.

Drizzle hands every statement to postgres-js through `unsafe`, unprepared. postgres-js has the
server describe an unprepared statement with parameters first and sends the values on the answer:
two round trips, and nothing is sent behind it meanwhile, so statements issued together still went
one by one. Counted on the local stack, a read of a tenant made 13 round trips around one statement
of its handler, and a write under an edition 30 before its handler ran.

Prepared, a statement is kept on its connection and runs in one round trip from its second run
there. postgres-js 3 keeps it until the connection closes, 30 to 60 minutes, and a release runs its
migrations while the previous release still serves
([ARCHITECTURE.md, Environments](../ARCHITECTURE.md#environments)). Once a migration changes a type
a kept statement uses, postgres-js 3 either fails that statement on every run on its connection, or
prepares it again while other statements are in flight on the same connection and hands their
answers to the wrong callers: the rows of one request to another, possibly of another tenant, a
statement left waiting for good, a rollback never sent. Its retry also writes a boolean value of the
retried statement as false. A migration whose new type the server casts from the old one stores the
cast value with no error. No 3.x release fixes any of it. postgres-js 4 fixes the misrouted answers
but still fails a stale statement once in a transaction and still stores the cast value, and its own
documentation says to leave statements unprepared where columns change type while the application
runs.

postgres-js describes an unprepared statement first so that it writes each value by the type the
server gives its parameter. For the values Drizzle hands it, that type changes nothing: Drizzle
writes dates, JSON and arrays of a column as text itself, and postgres-js writes a string, a number
and a bigint as their text, and a boolean and bytes by the type it infers from them and names to the
server.

## Decision

- The patch postgres-js carries, pinned to the exact version it is for
  ([0177](0177-carry-a-patch-of-postgres-js-pinned-to-an-exact-version.md)), adds the option
  `describe: false` to `unsafe` ([patches/postgres@3.4.10.patch](../../patches/postgres@3.4.10.patch)):
  an unprepared statement with parameters is then parsed, described, bound and run in one message,
  without waiting for its description. With the option unset postgres-js behaves as released.
- The client of every pool ([client.ts](../../packages/db/src/client.ts)) sends every statement
  Drizzle sends with `describe: false`, in a transaction and outside one, when each of its values is
  a string, a number, a bigint, a boolean, bytes or null. A statement holding another value, an
  array, a date or an object, is described first as before, and counted: every test of the API fails
  on one ([setup.ts](../../apps/api/test/setup.ts)), so the API sends none.
- The pools are made with `prepare: false`: no statement is kept on any connection, the ones
  postgres-js sends itself included.
- postgres-js is 3.4.10 or later, under which a statement that fails to build fails alone.
- Tests hold that no statement is kept on a connection, in a transaction, a savepoint or outside
  one; that a statement, a batch issued together in a transaction and an insert of more than 100
  parameters each cost one round trip from their first run; that statements issued together keep
  their own rows; that a statement holding an array is described first, counted and answered; and
  that a statement failing to build fails alone ([client.test.ts](../../packages/db/test/client.test.ts)).
  The round trips of a request are held to their number
  ([round-trips.test.ts](../../apps/api/test/round-trips.test.ts)).

## Alternatives

- **Statements kept on postgres-js 3, with a patch of its retry.** One round trip from a statement's
  second run, but a patch of the driver's most intricate path, and a statement whose parameter a
  migration gave another type would still store the cast value or fail on every run.
- **Statements kept, with rules for the migrations.** A migration would never change the type of a
  column or a function's argument in place. A rule no check enforces, broken by the first migration
  that forgets it, and the misrouted answers of postgres-js 3 cross tenants when it is broken.
- **postgres-js 4 now.** A new major under every statement of the API, whose latest release
  `minimumReleaseAge` does not admit yet. With statements kept it still fails a stale one
  in a transaction and stores a cast value; with `prepare: false` it describes every statement
  first, as postgres-js 3 does.
- **node-postgres in place of postgres-js.** It runs an unprepared statement in one round trip, but
  one statement at a time on a connection, so nothing travels together.
- **Statements left as they were.** Two round trips for every statement with parameters, and no way
  to send two together.

## Consequences

- A statement costs one round trip from its first run on a connection, and statements issued
  without waiting between them travel together from the first run.
- Postgres parses and plans every statement on every run, as it did before this record; that is a
  fraction of a millisecond for the API's statements, against tens of milliseconds a round trip.
  Nothing on a connection outlives a migration, and Postgres never runs a statement on a generic
  plan.
- A batch carries the text of each of its statements, several times longer than a batch of prepared
  statements, and postgres-js writes a long one in several pieces. Turning Nagle's algorithm off on
  the connections to Postgres, which a later record decides, matters more for it: with the
  algorithm on, a piece can wait for the acknowledgement of the one before.
- A value given for a boolean parameter as a string or a number is read by Postgres from its text,
  so `'true'` is true, where postgres-js wrote every such value as false. A string given for bytes
  is read as the text form of bytes, where postgres-js wrote its UTF-8 bytes; the schema has no
  bytes column.
- A new version of postgres-js is taken by hand with the patch carried over to it, as 0177 says. The
  option goes when postgres-js sends an unprepared statement in one round trip by itself; a move to
  postgres-js 4 needs that too.
