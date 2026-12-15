# 0182. Show a shop not yet open to the holder of a verification link

- Status: Accepted
- Date: 2026-12-15

## Context

Every convention takes its payments on a provider account of its own
([0010](0010-send-ticket-payments-to-the-conventions-own-account.md)). Przelewy24 activates such
an account only after it has verified the website of the shop: the convention gives the shop's
address, and Przelewy24 looks at the seller's details, the documents, what is sold and at what
price, and the way to an order.

A shop opens only once its convention's provider account is ready
([spec 0002](../specs/0002-shop-setup.md), O2), and until it opens it shows to nobody but the
edition's orgs, signed in
([0136](0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)). So the convention
cannot show the shop the provider wants to see before the account that would let it open.

0136 turned down a secret link that opens an unpublished edition to anyone holding it: it
reaches beyond the team and outlives a membership, and the team's own sign-in already says who
may look. That holds for the team's own preview. Whoever verifies a shop for a provider is
outside the team, and has no sign-in to be told by.

## Decision

- An org with tickets write access issues a verification link of an edition's shop. Whoever
  holds it sees, with no sign-in, the edition's page, its shop and its checkout as the edition's
  orgs see them in the preview, with the seller's details and the provider of the convention's
  account, and walks the checkout to its Summary. Nothing is ordered and no cart is priced.
- The link needs complete seller's details and the shop terms and privacy policy, and no
  provider account. A condition that stops holding later does not end it; the panel warns.
- A shop has one link at a time. It opens for 14 days, and ends at once when an org ends it,
  when a new one is issued and when the shop opens.
- The link is the portal's address `/verify` with a token after the `#`, stored as a hash and
  found across tenants by it, as an order link is
  ([0063](0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md)). The token
  reaches the API in the body of a request, through public routes of the link's own.
- The public routes there were do not change, and neither does what anyone without the link
  sees.

The domain owner of tickets decided it ([spec 0031](../specs/0031-shop-verification-link.md)).

## Alternatives

- **A place in the convention's team for the provider.** It would open the panel, with the
  orders and the buyers' data, to someone who came to read a shop's pages, and ask the provider
  to register an account.
- **Opening the shop, or publishing the edition, quietly.** The shop's address is easy to guess,
  and it would offer buyers tickets that the provider account cannot yet take payment for.
- **Screenshots, or a demo convention.** The provider verifies the shop it will pay out to.
- **A shop that shows to everyone and sells nothing.** What a convention prepares would be
  public before it chooses to publish it.
- **The link at the shop's own address, the token after its `#`.** The server that answers the
  portal's documents never sees the token, so the address of an unpublished edition would answer
  `404` to whoever reads its status. An address of the link's own answers `200` for every
  edition, and names none.
- **The convention's address in the link, so that no lookup crosses tenants.** The link would be
  tied to the shop's address, and the lookup by hash already has its bound and its precedent.
- **Letting the holder pay, through the test account.** Test orders would be placed by someone
  outside the team, hold places and send emails to any address. The provider does not need a
  payment to verify a shop whose account it has not activated.
- **Ending the link when a condition stops holding.** The convention would have to issue and
  hand over a new link after fixing a detail, while the provider may be in the middle of its
  check.

## Consequences

- Someone outside the convention's team reads an unpublished edition and a shop that is not
  open, for up to 14 days, because an org chose so. That is the exception to what 0136 keeps:
  the link is issued on purpose, for one shop, for a short time, and an org ends it at any time.
- The seller's details, personal data for a sole trader, and the provider reach the holder before
  the shop opens. They are what every buyer reads once it does.
- A forwarded link opens the shop for its new reader. The panel says so where the link is
  issued.
- `verify` joins the slugs no convention takes.
- Whether Przelewy24 takes the link in place of the shop's own address is known once a convention
  hands it one; the rules change with what that shows.
- [PRODUCT.md](../PRODUCT.md), the tickets module, and [ARCHITECTURE.md](../ARCHITECTURE.md),
  the cross-tenant queries and "The shop's setup", state the rule.
