# 0179. Send what opens a tenant transaction together

- Status: Accepted
- Date: 2026-12-14

## Context

A request's time is its round trips to a database tens of milliseconds away
([0178](0178-send-every-statement-drizzle-sends-in-one-round-trip.md)). Before its handler ran, a tenant
request awaited each of its opening statements in turn: the account, the tenant by its slug,
`BEGIN`, the tenant context, the suspension, the membership and, under an edition, the access to
it. A write did it twice, in the transaction that checks and in its own, with the three statements
of the tenant's write lock in the second
([0008](0008-serialize-the-writes-of-a-tenant.md)). That was 8 round trips for a read under an
edition and 17 for a write, none of which but the lock's last statement and the edition's access
needed an answer of the one before it.

postgres-js sends the statements issued on one connection without waiting between them one behind
another, and Postgres runs them in that order, each after the one before it ended, with a snapshot
and a `statement_timestamp()` of its own.

## Decision

- What opens a tenant transaction is sent together and costs one round trip: the tenant context,
  the suspension and, behind a requirement, the tenant's write lock, the membership and the access
  to the edition. The answers are judged in the order sent, and nothing a later statement answered
  is used when an earlier one failed: a pool on the wrong role, then a suspended tenant, then a
  busy lock, then the actor's access.
- The statement that restores the transaction's own `lock_timeout` reads it from a setting of the
  transaction the first one wrote, and the access to an edition finds the membership by the
  account in the same statement, so neither waits for an answer.
- The tenant a request names is looked up beside the account, on the other pool, once the token is
  verified. An account that is refused is answered without a wait for the lookup, whose answer
  nobody then reads.
- The three steps of a write stay as 0008 sets them, and a non-member is still answered `403`
  whatever edition it names.

## Alternatives

- **One statement for all of it.** The policies read the tenant context the same statement would
  set, and Postgres promises no order inside a statement.
- **`BEGIN` in the same round trip.** Drizzle's transaction awaits it; sending it along needs the
  transaction opened by hand on a reserved connection, around the core of tenant isolation. Left
  until the rest is measured.
- **The handler's first statement with the opening.** A handler would then run for an actor not
  yet admitted.
- **A cache of the tenant by its slug.** One round trip less on a public route, for a stale name,
  slug or time zone while it lasts; the lookup beside the account already costs a signed-in route
  nothing.
- **No transaction for the check of a write.** The check reads tables under row security, which
  needs the tenant context a transaction holds.

## Consequences

- A read under an edition makes 4 round trips around its handler and a write 8; every other
  tenant transaction, a public route's too, opens in one less than before. One of the write's 8 is
  Nagle's algorithm holding back the second piece of what opens its own transaction, which carries
  the text of each statement
  ([0178](0178-send-every-statement-drizzle-sends-in-one-round-trip.md)) and is too long for one
  write.
- The edition a non-member names is read before the answer is `403`. Nothing of it is used, and
  the membership's statement and the edition's run whatever they find, so the answer and its time
  tell nothing of the edition. An id that is no uuid is never sent, which follows from the id
  alone.
- A wrong role or a suspended tenant is known only once the whole opening is answered: the reads
  sent behind have run by then, on the same transaction, and are thrown away. A write to a tenant
  suspended since its lookup waits for the write lock before it is refused.
- A new statement in the opening must wait for no answer of another, or it costs a round trip of
  its own, which [round-trips.test.ts](../../apps/api/test/round-trips.test.ts) shows.
