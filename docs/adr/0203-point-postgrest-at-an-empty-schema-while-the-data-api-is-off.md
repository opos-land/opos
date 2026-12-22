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

A migration creates the empty schema `pgrst_no_exposed_schemas` and sets `pgrst.db_schemas` on
Supabase's `authenticator` role to it, Supabase's own workaround. PostgREST reads its configuration
from that role's settings before its environment, loads the empty schema without error and still
exposes nothing. The schema holds no object and grants nothing to any role but its owner, which a
test of `packages/db` keeps.

## Alternatives

- **Leaving the error in the logs.** It costs nothing, but the error count would never be zero, and
  an alert on it would always need this error filtered out.
- **Filtering the message out where the logs are read.** Each place that reads them would need the
  same filter, and Supabase's own count of the project's errors would still include it.
- **Running the workaround by hand in the SQL editor.** It would reach only the project it is run
  on, and nothing would record it.
- **A check in `db:verify`.** It runs in every release, so a setting reset from the dashboard would
  stop releases over log noise. The test is enough to keep the migration's effect.

## Consequences

- A migration changes a role Supabase owns, the first to do so. The `postgres` role, which runs the
  migrations both locally and in the releases, holds the admin option on `authenticator`.
- Turning the Data API on again first resets the setting:
  `alter role authenticator reset pgrst.db_schemas; notify pgrst;`. Otherwise PostgREST keeps
  exposing the empty schema.
- If the Data API toggle in the dashboard resets the setting, the error comes back; a new migration
  sets it again.
- Once Supabase fixes the issue, a migration may reset the setting and drop the schema.

## Sources

- Supabase's troubleshooting guide,
  [schema "pg_pgrst_no_exposed_schemas" does not exist](https://supabase.com/docs/guides/troubleshooting/schema-pg_pgrst_no_exposed_schemas-does-not-exist).
- [ARCHITECTURE.md, Applications and packages](../ARCHITECTURE.md#applications-and-packages).
