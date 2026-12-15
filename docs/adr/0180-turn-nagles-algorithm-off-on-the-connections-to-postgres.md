# 0180. Turn Nagle's algorithm off on the connections to Postgres

- Status: Accepted
- Date: 2026-12-14

## Context

Statements that do not wait for each other's answer are sent together and cost one round trip
between them ([0178](0178-send-every-statement-drizzle-sends-in-one-round-trip.md),
[0179](0179-send-what-opens-a-tenant-transaction-together.md)), each with its text. postgres-js writes what it holds to
its socket as soon as that is over a kilobyte, and the rest behind it, so a long batch leaves in
several writes.

postgres-js opens its sockets with Nagle's algorithm on, as Node does by default. The kernel then
keeps a small write back while an earlier one is not yet acknowledged, and the database
acknowledges the first write with its answer to it. Counted on the local stack, a batch of 23
statements of the shop's offer went out as 13, a wait for their answers, then 10: one round trip
more for every batch over a kilobyte, on a database tens of milliseconds away.

postgres-js has no option for the algorithm. It takes a function that hands it the socket of a
connection, which then opens the socket itself.

## Decision

- The client of every pool hands postgres-js a socket with Nagle's algorithm off
  ([client.ts](../../packages/db/src/client.ts)). The socket is handed over before it is
  connected, as postgres-js opens its own, and connects in a microtask: before postgres-js goes on
  with it, and before any error of the connect is raised. It carries its host, which postgres-js
  names to TLS as the server it expects.
- A test holds a batch too long for one write to one round trip
  ([round-trips.test.ts](../../apps/api/test/round-trips.test.ts)). Others hold each pool to a
  socket that has the algorithm off and names its host, a pool whose database is out of reach to
  serving a statement again once the database is back, and a pool whose address the network
  refuses at once, or whose port cannot be connected to at all, to failing each of its statements
  ([client.test.ts](../../packages/db/test/client.test.ts)).
- The scripts that open a client of their own for a statement or two keep postgres-js's socket.

## Alternatives

- **The algorithm left on.** One round trip more for every batch over a kilobyte: the shop's offer
  and every other read made of many statements.
- **Batches kept under a kilobyte.** A bound no query can keep, and the statements of one batch
  are long.
- **A socket handed over once it is connected.** A database out of reach then fails the function
  itself, where postgres-js listens for no close: the pool never gets the connection back.
- **A socket that connects as it is handed over.** postgres-js listens for its error a moment
  later. The error of an address the network refuses at once is raised before that, when the
  connection is opened from a timer as every attempt is, the first too, and ends the process.
- **The option set in the patch postgres-js carries.** One line more in it, but the patch is to
  go with the move to postgres-js 4
  ([0177](0177-carry-a-patch-of-postgres-js-pinned-to-an-exact-version.md)), while a socket
  handed over is an option postgres-js documents.

## Consequences

- A batch costs no round trip more for being too long for one write: what opens an edition
  write's own transaction is one, and the write makes 7 round trips around its handler where it
  made 8. It still costs more than one
  where postgres-js holds its statements back: past 100 sent on a connection and not yet
  answered, and behind a statement it describes first. A statement no longer waits in the kernel
  for an acknowledgement, so two statements issued one after the other in different turns of the
  event loop leave as two packets where they might have left as one: more small packets, on a
  connection that is mostly a statement and its answer.
- The client opens the socket in place of postgres-js, to one host and port, with no turn through
  a list of hosts and no Unix socket. A pool whose URL names a list of hosts, or no host where
  `PGHOST` names a socket's directory, is refused when it is created: its sockets would connect
  to the first host again and again. The time to connect stays bound by postgres-js, which starts
  its bound when it has the socket.
- An update of postgres-js that changes how it takes a socket fails the tests above. The TLS of
  a deployed environment is not run by them: after such an update the first release to Dev shows
  it, in the API's health check, which asks the database.
