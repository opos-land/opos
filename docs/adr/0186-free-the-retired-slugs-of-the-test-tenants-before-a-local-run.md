# 0186. Free the retired slugs of the test tenants before a local run

- Status: Proposed
- Date: 2026-12-17

## Context

The slug of a deleted tenant is never a tenant's again
([0031](0031-suspend-a-tenant-before-deleting-it.md)): a trigger of `tenants` retires it, and
another refuses it to any later tenant. Only the seed freed slugs, those of its demo tenants.

The test suites of `packages/db`, `apps/api` and `e2e` make a tenant of their own for each test
and delete it afterwards, about 2,500 a full run, so on a local database that outlives many runs
the retired slugs only grow: one developer's database held more than a hundred thousand after
eight days. The suites drew a slug from eight hex digits, which met a retired one in about one run
of the API tests in twenty, failing a different test each time. CI starts from an empty database
and never saw it. Several checkouts of one machine share one local database, and their runs may
overlap.

## Decision

- **A test tenant's slug is its suite's prefix and sixteen hex digits**, drawn by one helper of
  `packages/db` that every suite uses. A collision is then negligible whatever the table holds.
- **Before a run, each suite frees the retired slugs of its own prefixes**, as `postgres`, the only
  role that reaches the table, and only those that read as a test drew them and were retired more
  than ten minutes before. A run of another suite, or of the same suite in another checkout, keeps
  the slugs its tests still read.
- **It frees nothing unless OPOS_ENV is local**, and then reaches a database on the loopback
  interface alone, so neither Dev nor production ever frees a slug. Where it refuses or the
  database does not answer, a run on a developer's machine goes on as it would have; in CI, where
  the stack is always local and up, the run fails, so that a suite handing the wrong environment
  is seen rather than letting the slugs grow again.

## Alternatives

- **Sixteen hex digits alone.** Ends the failures, but the table of a local database keeps growing
  for no reason until the stack is reset.
- **Freeing alone, with eight hex digits.** A run still meets a slug it retired itself, about one
  run in 2,400, as CI does today.
- **Emptying the whole table, or every slug retired before the run.** Frees the slugs a run in
  another checkout retired a moment ago and is about to read, failing that run and leaving behind
  the tenant it then creates; it also frees slugs a developer retired by hand in the local admin
  application.
- **Freeing in each suite's teardown the slugs it retired.** Leaves the slugs of a run that was
  stopped and of every run before the change.

## Consequences

- The rule that a retired slug is never a tenant's again holds wherever OPOS_ENV is not local; on a
  local database it holds for every slug but the tests' own.
- A new suite that makes tenants draws their slugs through the helper with a prefix of its own and
  frees that prefix before its runs.
- A test that reads a retired slug reads one it retired itself within the margin.

## Sources

- Issue #357 and PR #391.
- [ARCHITECTURE.md, Invariants](../ARCHITECTURE.md#invariants)
