# 0203. Point PostgREST at an empty schema while the Data API is off

- Status: Accepted
- Date: 2026-12-22

## Context

OPOS uses Supabase for Postgres and Auth alone, with the Data API off
([0003](0003-use-hosted-supabase-for-postgres-and-auth-only.md)). Turning it off does not stop
PostgREST on a hosted project. Supabase points it at `pg_pgrst_no_exposed_schemas`, a schema that
does not exist, so every reload of PostgREST's schema cache logs
`schema "pg_pgrst_no_exposed_schemas" does not exist`. The error harms nothing, but it counts among
the project's errors in every environment, so a real error is harder to see. Supabase knows of the
issue and documents a workaround.

## Decision

`db:roles` applies Supabase's workaround: it creates the empty schema `pgrst_no_exposed_schemas`
where it is missing, sets `pgrst.db_schemas` on Supabase's `authenticator` role to it, and tells
PostgREST to reload. PostgREST reads its configuration from that role's settings before its
environment, loads the empty schema without error and still exposes nothing. The schema holds no
object and grants nothing to any role but its owner, which the tests of `db:roles` keep.

`db:roles` runs in every release and after every restore
([ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation)), so the setting comes
back wherever it went missing.

## Alternatives

- **A migration.** It runs once per database. A dump holds neither the schema nor a role's
  settings, but it holds the record of the migrations applied, so a restored project would never
  run it again. A setting reset from the dashboard would also need a new migration.
- **Leaving the error in the logs.** It costs nothing, but the error count would never be zero, and
  an alert on it would always need this error filtered out.
- **Filtering the message out where the logs are read.** Each place that reads them would need the
  same filter, and Supabase's own count of the project's errors would still include it.
- **Running the workaround by hand in the SQL editor.** It would reach only the project it is run
  on, nothing would record it, and a restore would lose it.
- **A check in `db:verify`.** It would stop a release over log noise. `db:roles`, which runs just
  before it, sets the value again anyway.

## Consequences

- `db:roles` changes a role Supabase owns. The `postgres` role, which runs it both locally and in
  the releases, holds the admin option on `authenticator`.
- PostgREST reloads its configuration and its schema cache in every release, which costs it nothing
  that matters with an empty schema.
- Turning the Data API on again means taking the step out of `db:roles` first, then resetting the
  setting: `alter role authenticator reset pgrst.db_schemas; notify pgrst;`. Otherwise the next
  release points PostgREST at the empty schema again.
- Once Supabase fixes the issue, `db:roles` may drop the step, reset the setting and drop the schema.

## Sources

- Supabase's troubleshooting guide,
  [schema "pg_pgrst_no_exposed_schemas" does not exist](https://supabase.com/docs/guides/troubleshooting/schema-pg_pgrst_no_exposed_schemas-does-not-exist).
- [ARCHITECTURE.md, Applications and packages](../ARCHITECTURE.md#applications-and-packages).
