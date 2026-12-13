# 0160. Address a convention's pages at the root of the portal

- Status: Accepted
- Date: 2026-12-10

## Context

A convention links to OPOS from its own website, its posters and its profiles elsewhere: to an
edition's page and its shop. The portal addressed them as
`opos.land/conventions/<convention>/<edition>/shop`, which is long and names OPOS's structure
before the convention. Production is deployed but not yet in use, so the addresses can change
before anyone links to them.

The panel already addresses a tenant at its root, and a tenant's slug never takes one of the
panel's own paths ([PRODUCT.md 6](../PRODUCT.md#6-urls-and-domains)). A host of a convention's own,
`<convention>.opos.land`, waits beyond the MVP for the convention's website.

## Decision

- A convention's pages that anyone may open sit at the root of the portal's host: the convention's
  page at `/<convention>`, an edition's at `/<convention>/<edition>`, and the edition's shop, its
  checkout and the result of an order under `/<convention>/<edition>/shop`. The portal's own pages
  keep their paths beside them.
- A tenant's slug never takes a top-level path of the portal, nor `assets` and `healthz`, which the
  frontends' server answers itself, nor `conventions`. They are reserved slugs, which the database
  refuses, and a new top-level path of the portal joins them by a migration before it is routed.
- A fixed part of an address outranks a slug, in the portal's router and in the server that answers
  each page's head; that server asks the API nothing for a part no slug can be.
- The addresses under `/conventions` lead nowhere, with no redirect.

## Alternatives

- **A host for each convention, `<convention>.opos.land/<edition>/shop`.** As short, with the
  convention's name first, but at a cost to a single-page portal on more than one host: the API
  takes every convention's host as the portal, for its cookies, CORS with credentials and the
  redirects after sign-in and payment; a tab hears of a sign-out on another host only by asking the
  API again, since a `BroadcastChannel` reaches no other host; a move between hosts reloads the
  page; a visitor's language, theme and privacy settings without an account are kept for each host
  apart; and a certificate for every host takes a DNS credential in the cluster.
- **Keep `/conventions`.** The address stays long and names OPOS before the convention.
- **Redirect the old addresses.** No link to them exists outside Dev, and the redirect would stay
  in the code for none.

## Consequences

- A convention's shop is at `opos.land/<convention>/<edition>/shop`, as short as on a host of its
  own, with one session, one origin and no reload between the portal's pages.
- Every top-level path the portal adds is reserved first; the migration fails while a tenant holds
  the word, and the admin renames that tenant, which breaks its old links.
- The edition's slug takes the place under a convention's page: a page of the convention itself
  below its address would need reserved words for editions too.
- `<convention>.opos.land` stays open for the convention's website; it can lead there from these
  addresses once it exists.

## Sources

- [opos-land/opos#252](https://github.com/opos-land/opos/pull/252): the spec of a host for each
  convention, closed.
