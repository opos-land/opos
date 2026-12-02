# 0128. Let an operator's Scaleway key last 24 hours

- Status: Accepted
- Date: 2026-12-02

## Context

An operator reaches Scaleway with a key of their own that `deploy:login` makes, which works in the
environment's project alone
([0121](0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).
The key expired after 12 hours, so an operator working through a day signed in twice. The sign-in
keeps a key while it has more than an hour left.

## Decision

- The key `deploy:login` makes expires after 24 hours; the rest of
  [0121](0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)
  stands.

## Alternatives

- **12 hours, as before.** A shorter window for a key taken from a disk, but a second sign-in on
  most working days.
- **A key with no expiry.** No sign-in after the first, but a key taken from a disk would reach the
  project until someone noticed and revoked it.

## Consequences

- An operator's key lies on their disk for up to 24 hours; the organisation can still cap the
  lifetime of every key.
- A key made before the change keeps its 12 hours; the next sign-in makes one of 24.
