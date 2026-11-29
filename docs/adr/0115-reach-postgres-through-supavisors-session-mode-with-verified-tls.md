# 0115. Reach Postgres through Supavisor's session mode, with verified TLS

- Status: Accepted
- Date: 2026-11-29

## Context

[0039](0039-verify-postgres-tls-against-the-supabase-ca-trusted-by-node.md) has a deployed
environment reach its project over the direct connection and turns Supavisor, Supabase's shared
pooler, down for its extra hop and for its transaction mode, which forbids the prepared statements
postgres-js makes. Every project is now on the Free plan
([0113](0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)), whose
direct connection is IPv6 alone; the IPv4 add-on needs Pro. Production will run on Scaleway Kapsule,
which has no IPv6. Supavisor answers over IPv4 on every plan. Its session mode, on port 5432, holds
one Postgres connection per client for the client's whole life, so prepared statements, settings and
advisory locks behave as on the direct connection. Its certificate, for `*.pooler.supabase.com`,
comes from Supabase's own CA, the one the images already ship.

## Decision

- The API, the tools and the backup reach the project's Postgres through Supavisor's session mode:
  port 5432 of the environment's `aws-N-<region>.pooler.supabase.com` host, with the user named as
  the role followed by the project's reference.
- Every database URL of a deployed environment asks for `sslmode=verify-full`. The images ship
  Supabase's root CA and name it in `NODE_EXTRA_CA_CERTS`, so Node verifies the server against it in
  every client alike.
- On Dev and production, `env.ts` and the URL of the `db:*` scripts refuse a URL without
  `sslmode=verify-full`, a host that is not Supavisor's or a port other than 5432 in any place of a
  host list, and a missing `NODE_EXTRA_CA_CERTS`
  ([migration-url.ts](../../packages/db/src/migration-url.ts)); a URL whose every host is on the
  loopback interface never leaves the machine and passes. `env.ts` also refuses a pool's URL whose
  user is not its own runtime role followed by a project's reference, so the API never holds
  `postgres`; the compose file hands `postgres`'s URL to the tools container alone.

## Alternatives

- **The direct connection** (0039). No hop, but IPv6 alone on a Free project, which Kapsule cannot
  route.
- **Pro and the IPv4 add-on.** The direct connection over IPv4, at the plan's monthly fee and the
  add-on's on top, before production needs either.
- **Supavisor's transaction mode.** It shares connections between clients, but forbids the
  prepared statements postgres-js makes, and a setting or an advisory lock outlives no transaction.
- **A proxy with IPv6 on an Instance beside the cluster.** The direct connection kept, for one more
  machine to run, which every connection would pass through.

## Consequences

- Dev reaches its project the same way as production, so its deployment proves the path before
  production uses it, and its server needs no IPv6.
- Supavisor is a hop between the API and Postgres: a pause in it stops every connection. The
  runtime roles' timeouts are settings of the roles, so they hold through it.
- In session mode Supavisor's pool size bounds the connections each role holds, across every process
  of the API together; a process's pools are sized within it.
- `pnpm db:roles` and `pnpm db:verify` reach the project through Supavisor too.
- Node trusts Supabase's CA for every TLS connection of the API and the tools, not Postgres alone.
  Supabase already holds the database.
- The certificate expires in April 2031; a new one comes in the images before then.
- Production on Pro could return to the direct connection with the IPv4 add-on, in a record of its
  own.
