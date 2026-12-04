# 0136. Let an edition's orgs preview it and its shop in the portal

- Status: Accepted
- Date: 2026-12-04

## Context

An unpublished edition answers every public route as one that does not exist, and a shop that is
not open offers nothing to anyone
([spec 0014](../specs/0014-edition-list-and-edition-page.md),
[spec 0004](../specs/0004-checkout-and-orders.md)). Its organizers prepare both in the panel and
cannot see what the portal will show until they publish the edition and open the shop for real;
[0043](0043-list-every-published-edition-on-the-portals-home-page.md) already names publishing an
edition on production to try the platform out as the way people would go.

The portal's public routes read no session: what they answer is the same for every visitor, and
the server that fills the head of the portal's pages reads them as a stranger
([0091](0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)). The panel opens an
edition to an org with a permission in it or read access to the settings, and keeps each part of
the edition behind its own permission.

## Decision

- The orgs of an edition see it in the portal before it is published, and its shop before it
  opens, at the URLs visitors will use, each page saying in a notice that only its organizers see
  it.
- The edition shows to whoever the panel opens it to; each part of it follows the permission that
  holds the part in the panel: the edition page's permission for its partners, its questions and
  the way to its venue, the tickets permission for the shop's offer and its checkout.
- In a shop that is not open the org walks the checkout to its Summary and orders nothing; the
  seller and the provider stay unnamed until the shop opens.
- The preview is read through tenant routes of its own, which admit the account by its membership
  and judge the edition's permission as every tenant route does. The public routes do not change:
  they keep reading no session, and an unpublished edition stays a page not there for them, for
  the head of the portal's pages and for search engines.
- The panel links the edition's page and its shop in the portal, and learns the portal's URL when
  it is built.

## Alternatives

- **The public routes read a session when one comes.** One route for both, but the answer of a
  public route would differ by the cookie that came with it, and every public route would carry a
  check of membership. An expired access token would answer as a stranger, since a public route
  never asks for a new one, and the head of a page would still be read with no session at all.
- **A preview inside the panel.** A second rendering of the edition's page, its shop and its
  checkout, to keep in step with the portal's; what the org checks would not be what visitors see.
- **A secret link that opens the unpublished edition to anyone holding it.** It reaches beyond
  the team and outlives a membership; the team's own sign-in already says who may look.
- **Orders in a shop that is not open, placed by its orgs.** The payments would go to the
  convention's real account and the orders would count as sales; a sale outside the shop is
  already a manual order, and a test of payments is a decision of its own.

## Consequences

- The rules that an unpublished edition answers as unknown and that buyers reach a shop only while
  the edition is published and the shop is open keep holding for visitors and buyers alone; no
  order is placed and no cart is priced outside them.
- The portal's pages read an edition both ways: the public route for everyone, the preview routes
  for a signed-in member of the convention's team. A visitor makes no request more than before.
- An org signed in to the panel alone sees nothing more in the portal until it signs in there too,
  since each application keeps its own session.
- The pictures of an unpublished edition reach the portal through the routes that serve them to
  the panel, loaded with the session.
- The panel's build takes the portal's URL beside the API's, in every environment that builds it.
