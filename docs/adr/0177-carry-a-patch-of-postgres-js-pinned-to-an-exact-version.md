# 0177. Carry a patch of postgres-js, pinned to an exact version

- Status: Accepted
- Date: 2026-12-15

## Context

The API and the `db:*` scripts reach Postgres through postgres-js 3.x, under drizzle-orm. The
runtime roles bound how long a transaction may run or idle (`RUNTIME_TIMEOUTS` of
[client.ts](../../packages/db/src/client.ts)), and past a bound Postgres ends the session; a pooler
or a network that resets the connection, or a backend ended by hand, end it too.

A transaction, and a connection reserved from the pool, have to end with their session: what they
send afterwards fails, and never runs on the session that replaces it. A new session starts
without the error the old one ended with. postgres-js 3.4.10 does not hold to that once the
session ends, and 3.4.11, the latest 3.x release, behaves the same.

postgres-js 4.x, a rewrite of the driver, keeps a transaction to its session. Its latest release,
4.3.0, came out on 2026-12-08, and `minimumReleaseAge` admits it from 2026-12-15T21:53Z.

## Decision

- The catalog of [pnpm-workspace.yaml](../../pnpm-workspace.yaml) pins postgres-js to the exact
  version 3.4.10, and its `patchedDependencies` has pnpm apply
  [postgres@3.4.10.patch](../../patches/postgres@3.4.10.patch) to it on every install. The patch
  changes the driver's ES module, CommonJS and Cloudflare copies alike: the API loads the first,
  drizzle-kit the second.
- Once the connection of a transaction closes, every later statement of that transaction, its
  rollback and commit included, fails with the connection's error: none is written to the closed
  connection or sent on the session that replaces it.
- A connection that opens a new session drops the error its previous session ended with.
- Once a reserved connection closes, its later statements fail the same way, and its release leaves
  it to the pool, which connects it again for its next statement.
- [postgres-session.test.ts](../../packages/db/test/postgres-session.test.ts) holds these cases,
  through postgres-js itself and, for a transaction, through the API's client, and fails on the
  driver unpatched.

## Alternatives

- **postgres-js 4.x now.** A new major of the driver under every statement of the API, whose
  latest release `minimumReleaseAge` does not admit yet. It is the way out of the patch, to revisit
  in a change of its own once it has been out longer.
- **Handling it in the API alone.** Outside the driver, the API cannot tell which session a
  statement of a transaction goes to; only the driver can refuse it.
- **Leaving it.** The rules above would not hold.

## Consequences

- An update of postgres-js moves the patch by hand: the patch is made again with `pnpm patch` on
  the new version, and the pin and `patchedDependencies` change together. Until then the install
  fails, as pnpm refuses a patch it does not apply, and refuses one that no longer applies.
- Dependabot leaves postgres-js out of its updates, which would fail on that install: an `ignore`
  entry in [dependabot.yml](../../.github/dependabot.yml) names it.
- `turbo prune` carries the patch into the images of the API and of the tools, which install
  postgres-js, and drops it from the others.
- Moving to postgres-js 4.x drops the patch and the exact pin, and a new record supersedes this
  one.
