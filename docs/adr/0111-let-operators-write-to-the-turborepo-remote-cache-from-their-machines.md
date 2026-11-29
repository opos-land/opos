# 0111. Let operators write to the Turborepo remote cache from their machines

- Status: Accepted
- Date: 2026-11-29

## Context

CI shares turbo's results through a remote cache on the Coolify server that only a run on a push to
`develop` or `main` writes, and nothing but CI uses
([0037](0037-share-a-turborepo-remote-cache-that-only-develop-and-main-write.md)). A developer
runs the same tasks, the API and database tests above all, before every push, and CI runs them again
on the pull request: the cache could carry those results from the machine to CI and to the other
developers. Writing is what 0037 guarded: whoever writes to the cache can hand a later run a forged
or wrong result. Every developer is an operator today, with the operators' group's rights in the
environment's project, which reads the cache's secrets
([0036](0036-keep-every-secret-in-scaleway-secret-manager-and-give-ci-only-the-values-it-uses.md)).

## Decision

- The remote cache runs on the Coolify server as two instances over one volume, one that reads and
  writes and one that only reads, each with its own host and token. Artifacts are signed with a key
  the server never holds.
- An operator's machine reads and writes. `pnpm deploy:cache:run <environment> <task>...` runs
  turbo under the operator's own sign-in, with the writing token and the signing key taken from the
  environment's secrets for that run alone: they are never printed, stored or passed as an argument.
- The pre-push hook runs its type checks and tests that way. Where the remote cache is out of reach,
  the operator signed out or their key expired, it says why, waits three seconds so the line is
  read, and runs on the local cache alone: a push never fails or waits for a sign-in.
- In CI, a run on a push to `develop` or `main` writes; any other run of the repository reads, and
  one that gets no secret, such as a fork's or Dependabot's, works without the remote cache. GitHub
  admits only those two branches to the environment that holds the writing token.
- A run on a push and a run on a pull request into `main` take no result from any cache: they
  compute every task themselves. A result an operator's machine wrote stands in on a pull request
  into `develop` alone, where CI blocks nothing and the push after the merge computes it again.
- The image builds on the server use neither cache.

## Alternatives

- **Only CI writes, as before.** Nothing on a machine holds the writing token, but every pull
  request runs again what its author ran minutes before.
- **Operators read and never write.** No forged result possible, but CI gains nothing, and the
  results that are worth sharing are the ones a machine computed first.
- **A group and a Scaleway project of their own for the cache's secrets.** Lets a developer who is
  no operator write, with rights to two secrets alone; more parts than are worth it while every
  developer is an operator.
- **A proxy in front of the cache that takes a GitHub token and checks the team.** No Scaleway
  account per developer, but a service of its own that hands out the signing key.
- **Logins that last longer than a day.** The hook would reach the cache more often, but the key
  holds every right of the operators' group, and the deployment's spec keeps it to the day it was
  made.
- **The hook stops a push until the operator signs in.** Every result would be shared, but a push
  would depend on Scaleway and on a browser sign-in.
- **Pull requests into `develop` uncached too.** No result from a machine ever stands in, which
  leaves nothing for the cache to share.

## Consequences

- Any operator can make a pull request into `develop` look green with a result they forged or that
  only their machine produced, such as a test that passes against the state of their local stack.
  The pull request into `main` runs it again.
- A pull request into `main` and every push run the whole of their tasks, without a cache.
- Removing an operator who could write means a new writing token and a new signing key: raising
  `turbo-token-rw` and `turbo-signature-key` in `env.yaml` and applying, which empties the cache.
- A run from a working tree no commit holds writes artifacts no other run asks for. The server does
  not evict, so the volume grows faster until something prunes it.
- A developer who is not an operator, or an operator not signed in, runs with the local cache alone,
  three seconds later.
- A push asks Scaleway for the key's expiry and the two secrets, a few calls before the tasks start.
