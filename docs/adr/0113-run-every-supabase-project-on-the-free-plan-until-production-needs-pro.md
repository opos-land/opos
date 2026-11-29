# 0113. Run every Supabase project on the Free plan until production needs Pro

- Status: Accepted
- Date: 2026-11-29

## Context

[0003](0003-use-hosted-supabase-for-postgres-and-auth-only.md) put each deployed environment on a
hosted Supabase project in the EU: production on the Pro plan, Dev on a Free project. Neither is
made yet, and production has no traffic to pay for. The Pro plan costs a monthly fee per
organisation. A Free project costs nothing, but Supabase allows a person two active Free projects
across every organisation they own or administer, and it pauses a Free project after a week with
too little database activity. A Free project also has no backups of Supabase's own, a database of
0.5 GB and a direct connection reached over IPv6 alone. Upgrading an organisation to Pro keeps its
projects, their references and their keys, so the plan can change later without a migration.

## Decision

- A hosted Supabase project per deployed environment, in the EU: production in `eu-central-1` and
  Dev, each on the Free plan, in an organisation of its own; locally the Supabase CLI's stack.
- A Free project counts against its owners' quota, so Dev's organisation is owned by whoever has a
  Free project left; production's is owned by its operators.
- Production's organisation is upgraded to Pro when a Free plan's limit comes near, when Supabase
  warns that production will pause, or when production paused. Dev stays on Free.
- OPOS uses Postgres and Supabase Auth alone. The Data API, Realtime, Storage and Edge Functions
  are off, and only the API calls Supabase
  ([0004](0004-make-the-api-the-only-backend-with-the-session-in-cookies.md)).
- The project's settings live in `supabase/config.toml` for the local stack and in
  `infra/modules/supabase` for a deployed project, applied by the `supabase` unit
  ([0035](0035-describe-the-infrastructure-in-opentofu-units-run-by-terragrunt.md)).

## Alternatives

- **Production on Pro from the start** (0003). Daily backups, no pause and no quota, at a monthly
  fee before production holds anything; the same plan is one upgrade away when it is needed.
- **Dev and production in one project.** One Free project, but Dev's seed and demo accounts would
  share Supabase Auth and the database with attendees' data, which never leaves production
  ([PRODUCT.md 10](../PRODUCT.md#10-personal-data-and-privacy)).
- **Supabase run by the team for Dev.** No quota, but the team runs and upgrades its services,
  which 0003 turned down, for an environment a Free project serves.

## Consequences

- Upgrades and Auth's security fixes come from Supabase. Until production's organisation is on Pro,
  Supabase keeps no backup of it: OPOS's own backups
  ([0114](0114-keep-productions-backups-in-a-bucket-and-a-copy-on-devs-server.md)) are its only
  ones, and they are built before production's first deployment.
- Production must not pause. Its API's checks query the database, and Supabase's warning reaches
  production's operators, who upgrade the organisation rather than wait.
- A Free project's direct connection is IPv6 only, and the IPv4 add-on needs Pro: both
  environments reach Postgres through Supavisor, which answers over IPv4
  ([0115](0115-reach-postgres-through-supavisors-session-mode-with-verified-tls.md)).
- Dev's and production's projects sit in separate organisations, so no member or token of one
  reaches the other.
- The API depends on Supabase Auth's behaviour, quirks included: what it sends to a confirmed
  address, what a recovery link confirms. The API tests run against the real local stack, not a
  mock.
- `pnpm db:roles` strips Supabase's default grants to `anon`, `authenticated` and `service_role`;
  `pnpm db:verify` checks what a hosted project could add.
- Moving away from Supabase Auth touches only the API, never a frontend.
