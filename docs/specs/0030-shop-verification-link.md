# Verification link of a shop

- Status: Implemented
- Domain owner: the domain owner of tickets for the shop and its checkout
  ([CONTRIBUTORS.md](../../CONTRIBUTORS.md)); the team for the edition's page, part of the core
- Decisions: [0181](../adr/0181-show-a-shop-not-yet-open-to-the-holder-of-a-verification-link.md);
  the domain owner of tickets accepted this spec and that record on 2026-12-15

## Goal

Przelewy24 activates a merchant's account only after it has verified the website of the shop: it
looks at the seller's details, the documents, what is sold and at what price, and the way to an
order. Every convention has an account of its own
([0010](../adr/0010-send-ticket-payments-to-the-conventions-own-account.md)), so every convention
goes through that verification. Until now it had nothing to show: a shop opens only with a
provider account that is ready ([shop setup](0002-shop-setup.md), O2), and a shop that is not open
shows to its edition's orgs alone
([preview](0022-organizers-preview-an-edition-and-its-shop.md)).

An org issues a verification link of the edition's shop and hands it to whoever verifies the
shop. Its holder, with no sign-in, sees the edition's page and walks its shop to the Summary as
buyers will, and orders nothing. It serves step 3 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)): the convention gets its own
provider account to the point where it takes payments.

Whether Przelewy24 takes such a link in place of the shop's own address is known only once a
convention hands it one. The link is built first, and its rules change with what the first
verification shows.

It builds on the [preview](0022-organizers-preview-an-edition-and-its-shop.md), the
[moment a preview shows](../adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md), the
[seller's details on the shop's pages](0029-seller-details-on-the-shops-pages.md) and the
[order link](../adr/0063-open-an-order-link-by-a-token-after-the-hash-found-across-tenants.md),
whose rules for orgs, visitors and buyers stay as they are.

## Business rules

The rules of the shop and its checkout are the domain owner of tickets'; what the holder sees of
the edition's page (V1) is the team's.

### Issuing a link

| #   | Rule                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I1  | An org with tickets write access to the edition issues the verification link of its shop, and ends it. An org with tickets read access sees whether the shop has a link and until when it opens.                                                                                                                         |
| I2  | A link is issued only for a shop that is not open, once the convention's seller's details are complete ([shop setup](0002-shop-setup.md), S5) and the edition has a published version of the shop terms and of the privacy policy (O3). It needs no provider account. The refusal names every condition that is missing. |
| I3  | A shop has one link at a time: issuing a new one ends the one before, and says so. Issuing without saying that it replaces is refused while the shop has a link that opens, so that no link ends unasked.                                                                                                                |
| I4  | The link is shown once, to the org who issues it. Afterwards the panel tells only that the shop has a link and until when it opens; a lost link is replaced by issuing a new one.                                                                                                                                        |

### What the holder sees

| #   | Rule                                                                                                                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | Whoever holds the link sees, with no sign-in, the edition's page, its shop and its checkout, the edition published or not: what an org with read access to the edition page and to the tickets sees in the preview. The programme is no part of it, and neither is the convention's page nor any other edition.        |
| V2  | The shop shows its offer as the preview does with no moment chosen: at the first moment from now at which a ticket type is on sale ([0164](../adr/0164-preview-a-shop-at-a-moment-its-orgs-choose.md)). The holder chooses no other moment.                                                                            |
| V3  | The pages name the seller as buyers will read it: the seller band on every page of the shop, with the shop terms and the privacy policy, and the Seller card on the Summary ([seller's details](0029-seller-details-on-the-shops-pages.md), R1-R3). While the seller's details are incomplete, the pages show neither. |
| V4  | While the convention has a provider account connected, ready or not, the pages name its provider and its payment methods as an open shop does, and the Summary asks the provider's consent where an open shop asks it. The test account is never named. With no account connected the pages name no provider.          |
| V5  | The holder walks the checkout's steps to the Summary, with the prices in force and the running total. Nothing is ordered: in place of the button that places an order, the Summary says that the shop does not sell yet. No discount code is entered, no bot check is asked and no sign-in is offered.                 |
| V6  | Every page shown under the link says so in a notice: it is shown for verification, and the shop does not sell yet.                                                                                                                                                                                                     |
| V7  | The pictures of the edition's merchandise, add-ons and partners show to the holder as they will to everyone.                                                                                                                                                                                                           |
| V8  | What such a checkout keeps in the tab is kept apart from a buyer's and from an org's preview.                                                                                                                                                                                                                          |
| V9  | The address of each page under the link carries the token, so that a reload stays under the link and an address copied from any of those pages opens it.                                                                                                                                                               |

### When a link stops opening

| #   | Rule                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | A link opens for 14 days from when it is issued.                                                                                                                           |
| E2  | A link ends for good when an org ends it, when a new one is issued, when the shop opens and when the edition is deleted.                                                   |
| E3  | A link opens nothing while the convention is suspended.                                                                                                                    |
| E4  | A link that does not open says only that it does not work. The answer is the same for an ended link, an expired one, one of a suspended convention and a text nobody made. |
| E5  | Opening a link counts against a rate limit for the client's address, spent by a token that opens nothing, and against one of the link's own.                               |
| E6  | A condition of I2 that stops holding after the link is issued does not end it: the link keeps opening, and the panel warns.                                                |

### What does not change

| #   | Rule                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | No route places an order or prices a cart in a shop that is not open or an edition that is not published, the holder's cart included ([preview](0022-organizers-preview-an-edition-and-its-shop.md), U1).                                                                                                                         |
| U2  | Everyone without the link sees what they saw before: an unpublished edition is a page not there, and a shop that is not open shows its "sales closed" message.                                                                                                                                                                    |
| U3  | A test order is placed by the shop's orgs alone ([test mode](0023-test-a-shop-with-a-test-account.md)): the holder of a link places none, the shop in test mode or not.                                                                                                                                                           |
| U4  | The heads of the edition's pages stay what a stranger reads ([0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)), the portal's home page lists the published editions alone, and its read across tenants ([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)) is not touched. |

### The panel

| #   | Rule                                                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | The edition's shop screen holds the link: whether the shop has one and until when it opens, each condition of I2 as met or missing, issuing one and ending it. While a link opens and a condition of I2 is missing, the screen warns that the shop under the link lacks it. |
| N2  | Issuing shows the link once, with a button that copies it, and says that it will not be shown again and that whoever holds it sees the shop. The address is kept until a status read after it says the link no longer opens.                                                |
| N3  | Ending a link, and issuing a new one while the shop has one (the modal's issue says it replaces), ask first in a modal: whoever was handed the link loses it, and no screen brings it back ([0023](../adr/0023-ask-in-a-modal-before-an-action-that-cannot-be-undone.md)).  |

## Shape

### Tables

| Table                     | Level   | Holds                                                                                                       |
| ------------------------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `shop_verification_links` | edition | the links of a shop: the hash of the token, when the link was issued, until when it opens and when it ended |

- The token is 32 random bytes, stored as a hash
  ([0051](../adr/0051-keep-an-orders-secrets-as-hashes-and-its-qr-code-sealed.md)); its hash is
  unique.
- At most one link of a shop has not ended, which a partial unique index keeps.
- Ending a link sets when it ended; issuing a new one ends the one before in the same
  transaction, and opening the shop ends the shop's link. A deleted edition takes its links with
  it.
- `opos_app` selects and inserts, and updates when a link ended alone. `opos_app_global` selects
  the hash and the tenant alone.

### The link

- The link is the portal's address `/verify` with the token after the `#`. A browser sends that
  part to no server; the portal reads it and sends it to the API in the body of each request it
  makes under the link. No path and no query, of the portal or of the API, carries the token.
- The API finds the link across tenants by the hash of the token, which answers the link's tenant
  alone; the link and everything it shows are read in that tenant's transaction, by queries that
  filter on the tenant themselves.
- `verify` joins the slugs no convention takes, beside the portal's other pages.
- The issuing route answers the link's whole address, made from the origin of the portal's URL the API knows, before the link before it ends.

### Routes

Tenant routes, under the convention the `X-Tenant-Slug` header names:

| Route                                                 | Needs          | Answers                                                                                                                     |
| ----------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /editions/{editionId}/shop/verification-link`    | tickets>=read  | whether the shop has a link that opens, until when, and each condition of I2 as a yes or a no                               |
| `POST /editions/{editionId}/shop/verification-link`   | tickets>=write | issues a link, ending the one before when the body says it replaces; answers its address and until when it opens, this once |
| `DELETE /editions/{editionId}/shop/verification-link` | tickets>=write | ends the link                                                                                                               |

Public routes, marked `portal`, each with the token in the body of the request:

| Route                                                            | Answers                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /public/shop-verification/open`                            | the convention as its public page shows it, the edition as the public edition with the parts of its page (partners, questions, the way to its venue), the shop's offer under V2-V5, and until when the link opens |
| `POST /public/shop-verification/{kind}-files/{fileId}/{variant}` | a picture of the edition's merchandise, add-ons or partners (V7), kept by no cache                                                                                                                                |

A token that opens nothing answers both as not found (E4). The documents open through their
public route, which serves a published version as it does today. No public route there was
changes.

The offer is the preview's at its default moment (V2), with the seller (V3), the provider of
the convention's live account (V4) and no moments to choose from; it carries no discount code to
enter and says that the shop is not open.

### Screens

The portal:

- `/verify` with the token after the `#` shows the edition's page, its shop and its checkout,
  each with the notice of V6, from what the open route answered. The pages are those buyers
  see, fed by that answer in place of the public routes; their links stay under the link (V9)
  and none leads to a page outside it.
- The Summary with its sentence in place of the button (V5), and no sign-in offered.
- The pictures read with the token and shown from the browser's own copies, as the preview shows
  those read with the session.
- A link that does not open: one sentence saying so (E4), and nothing of the edition.
- The head of `/verify` is unlisted: answered `200` with a title that names nothing of the
  edition, and asking search engines to leave it out.

The panel: the link's part of the edition's shop screen (N1-N3).

Every message is a Lingui macro with its `pl` translation in the same commit.

### Seed

No row: a link's token is a secret made when it is issued. The demo data needs no change.

## Tenant isolation and permissions

- `shop_verification_links` is a tenant table under RLS, its edition bound by a composite foreign
  key to `(id, tenant_id)`.
- The lookup by hash joins the cross-tenant queries of
  [ARCHITECTURE.md, Tenant isolation](../ARCHITECTURE.md#tenant-isolation), bound by a secret
  the caller proved: it answers the link's tenant alone, and its two columns join `globalReads`.
- The public routes open the transaction of that tenant, check that the link has not ended and
  has not expired, and answer only the edition of that link. A suspended convention answers as
  not found.
- The holder reads what the edition's orgs read in the preview, the seller's details and the
  provider, before the shop opens. An org with tickets write access decides that by issuing the
  link, as it decides by opening the shop that every buyer reads them.
- The token never reaches a log: it travels in the body of a request and after the `#` in the
  portal.
- Each public route of the link joins `reached` of the portal's origin test.

The PR that completes the feature carries the link into [PRODUCT.md](../PRODUCT.md), the tickets
module, and into [ARCHITECTURE.md](../ARCHITECTURE.md): the cross-tenant queries, "The shop's
setup" and the preview's offer.

## Tests

Integration, in `apps/api/test`:

- Issuing, reading and ending against the actors of the permission matrix: a head, tickets
  write, tickets read, the edition page alone, an expired membership, an account outside the
  team, no session.
- Issuing is refused for an open shop, with incomplete seller's details and without a published
  version of the shop terms or the privacy policy, and names what is missing; it needs no
  provider account.
- A new link ends the one before; the address is answered once and never read back.
- The open route answers the edition, its page's parts and the offer of an unpublished edition
  and of a published one; the offer names the seller, names the live account's provider with an
  account connected that is not ready, names no provider with none connected, and never the test
  account, also in test mode.
- The open route and the picture route answer as not found, alike, for: a text nobody made, a
  link past its 14 days, an ended one, one replaced, one of an opened shop, one of a deleted
  edition and one of a suspended convention.
- A link whose seller's details were made incomplete since still opens, without the seller, and
  the panel's route names the missing condition.
- With two conventions, a token of one opens nothing of the other, and the picture route serves
  only a picture of the link's edition.
- With the link, no order is placed and no cart is priced.
- The rate limits of E5.

Unit and screen tests:

- The portal: the notice on each page; the token read from the address, kept in the address of
  the next page and sent in the body; the Summary with no button that orders, no code field and
  no sign-in; the draft kept apart; the page of a link that does not open; the head of
  `/verify`.
- The panel: the conditions; the link shown once with its copy button; the state of a link there
  already; the warning of N1; the modals of N3.

End to end, in `e2e`: an org issues a link for an unpublished edition whose shop is not open; a
visitor with no session opens it, reads the notice, the seller band and its documents, walks the
checkout to the Summary and finds nothing to order; the edition's own address without the link
is a page not there; after the org ends the link, it says that it does not work.

## Out of scope

- Paying through the link, with a test account or otherwise.
- The card brand marks of a shop paid through Przelewy24
  ([#351](https://github.com/opos-land/opos/issues/351)).
- A moment the holder chooses, and the convention's page or another edition under the link.
- The seller's register numbers each under its own label
  ([#350](https://github.com/opos-land/opos/issues/350)).
- A picture of a ticket type: Przelewy24 asks for none.
- Telling a ready account from one its provider has activated: the
  [confirmation of a provider account's activation](0031-confirm-a-provider-accounts-activation.md).
- A record of who opened the link and when.
