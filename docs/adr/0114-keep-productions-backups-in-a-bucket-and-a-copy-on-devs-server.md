# 0114. Keep production's backups in a bucket and a copy on Dev's server

- Status: Accepted
- Date: 2026-11-29

## Context

[0014](0014-back-up-production-beyond-supabase.md) backs production up beyond Supabase: an
encrypted `pg_dump` every 6 hours into a repository on production's server and one off it. Nothing
of it is built. Production's Supabase project is on the Free plan, which keeps no backups
([0113](0113-run-every-supabase-project-on-the-free-plan-until-production-needs-pro.md)), so these
are its only ones. Production runs on a managed platform with no server of its own to hold a
repository. Scaleway already holds production's secrets, files and mail, and a locked or lost
account there would take a backup kept only there along. Dev runs on the team's Coolify server, on
another provider, which the team already manages
([0033](0033-host-dev-on-the-teams-coolify-server-and-leave-productions-hosting-open.md)).

## Decision

- Every 6 hours a job beside production's API writes an encrypted `pg_dump` of `public`, `auth`
  and `drizzle` into a bucket in a Scaleway project of its own, which the job's key alone writes.
- Dev's server pulls each new dump from that bucket with a key that only reads it, and keeps its
  copies for three months, deleting none because the bucket deleted it. Production holds no
  credential to Dev's server.
- The dumps are encrypted before they leave the job. The key that decrypts them is a production
  secret, kept also outside Scaleway by production's operators, and never on Dev's server.
- Both copies are kept up to three months
  ([PRODUCT.md 10](../PRODUCT.md#10-personal-data-and-privacy)). Once production's organisation is on
  Pro, Supabase's daily backups come beside them.
- A monthly restore drill on a throwaway server, never on a developer's machine nor on Dev's, ending
  with `pnpm db:verify` and a sign-in with a restored account. `pnpm db:roles` follows every restore.

## Alternatives

- **Both repositories on Scaleway** (a second bucket). One provider and one account: a lock takes
  both.
- **A second repository on GCP.** Off Scaleway, but one more account and its keys to keep, where
  Dev's server is already run by the team.
- **The job pushing to Dev's server.** Each copy could have its own encryption key, but production
  would hold a credential to Dev's server, and a breach of production could delete both copies.

## Consequences

- A lost Scaleway account leaves the copies on Dev's server, which the key held outside Scaleway
  opens; a lost Dev server leaves the bucket.
- Dev's server holds production data only as ciphertext it cannot open. Production still never runs
  on it, and Dev's own data stays demo data.
- One key encrypts both copies, so its leak exposes both.
- Whoever administers Dev's server can delete its copies, but not read them nor touch the bucket.
- The dumps hold personal data and secrets, including Supabase Auth's password hashes and the
  secrets of TOTP factors.
- The job is one of only two places that hold the `postgres` URL.
- A backup nobody restored is not trusted: the monthly drill is the proof that one works.
- Not built yet: the job, the bucket, the pull on Dev's server and the drill come before
  production's first deployment.
