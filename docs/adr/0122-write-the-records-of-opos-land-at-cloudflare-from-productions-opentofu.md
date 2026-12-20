# 0122. Write the records of `opos.land` at Cloudflare from production's OpenTofu

- Status: Superseded by [0200](0200-route-every-address-of-opos-land-to-the-operators-through-an-email-worker.md)
- Date: 2026-11-30

## Context

[0034](0034-address-dev-under-dev-opos-land-in-a-dns-zone-of-its-own.md) gave Dev a zone of its own
at Scaleway, `dev.opos.land`, delegated from the `opos.land` zone by records set once by hand, so
that nothing automated holds a credential for `opos.land`. The `opos.land` zone is at Cloudflare,
whose API tokens reach a whole zone, never a part of one. Production lives at `opos.land` itself and
the hosts under it ([PRODUCT.md, URLs and domains](../PRODUCT.md#6-urls-and-domains)). Its
records are:

- the four hosts, pointing at its load balancer;
- the records of Transactional Email, which send production's mail from its domain;
- the delegation of `dev`.

Every change of them by hand would be one more step outside the code. A zone's apex cannot be
delegated to another provider: moving production's records to Scaleway would mean moving the whole
zone.

## Decision

- The `opos.land` zone stays at Cloudflare. Production's OpenTofu writes every record in it: the
  four hosts, the mail records, a `CAA` record that admits Let's Encrypt, and the `NS` records that
  delegate `dev`.
- The records are DNS only: Cloudflare answers for the names and proxies no traffic, so the visitor's
  address reaches production's load balancer unchanged.
- The token is a Cloudflare API token that may edit the DNS of the `opos.land` zone and nothing
  else. It is entered into production's Secret Manager and read for the length of an operator's run
  alone, like the other providers' tokens
  ([0121](0121-keep-every-secret-in-scaleway-secret-manager-and-read-productions-into-its-cluster-through-external-secrets.md)).
- `dev.opos.land` stays a zone of its own in Dev's Scaleway project, and Dev's records are written
  there by Dev's units. No credential of Dev reaches the `opos.land` zone, and Dev's project never
  holds a zone of production.
- Dev's deployment keeps its addresses: the portal at `dev.opos.land`, the panel, the API and the
  admin application at `panel.`, `api.` and `admin.` under it. `dev` is a word the platform uses
  itself, so no tenant gets it as an address.
- Cloudflare holds DNS alone: no hosting, no proxy, no Workers.

## Alternatives

- **The records set by hand from a runbook** (0034 for Dev's delegation). No credential, but every
  change, and the records of a rotated mail key, done in a dashboard.
- **The whole zone moved to Scaleway, in production's project.** One provider less, but Scaleway's
  rights over DNS reach every zone of a project. The move also changes the name servers of a zone
  that already serves.
- **Cloudflare's proxy in front of production.** Caching and a firewall at the edge, but the
  visitor's address would arrive in a header of Cloudflare's, with one more hop to count, and the
  edge would be a second place that terminates TLS.

## Consequences

- Cloudflare becomes a place the team manages through code: an account, a token to rotate and a
  provider in the lock files.
- The token reaches the whole `opos.land` zone, so it lives in production's project alone, and an
  operator of production can change Dev's delegation.
- Dev is the same site as production. The session cookies move to `__Host-` names before production
  is deployed ([ARCHITECTURE.md, Sessions and sign-in](../ARCHITECTURE.md#sessions-and-sign-in)).
- Scaleway removes an external domain that stops pointing at its name servers for 14 days, and its
  zone with it: the `NS` records of `dev` in the `opos.land` zone keep Dev's addresses alive.
- Not built yet: `dev` among the reserved tenant slugs, the Cloudflare provider and production's
  records ([spec 0020 Production deployment](../specs/0020-production-deployment.md)).
