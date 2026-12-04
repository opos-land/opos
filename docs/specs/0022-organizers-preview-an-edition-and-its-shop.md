# Organizers preview an edition and its shop

- Status: Implemented
- Domain owner: the domain owner of tickets for the shop and its checkout
  ([CONTRIBUTORS.md](../../CONTRIBUTORS.md)); the team for the edition's page, part of the core
- Decisions: [0136](../adr/0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)

## Goal

Organizers prepare an edition and its shop long before anyone else sees them, and today they see
neither in the portal until it is too late to change what they show: an unpublished edition answers
as a page not there, and a shop that is not open shows its "sales closed" message to everyone. The
only way to look is to publish the edition and open the shop for real.

The orgs of an edition see it in the portal as visitors will, before it is published, and walk
through its shop before it opens, each part of it under the permission that holds that part in the
panel. It serves steps 2 to 5 of the MVP flow
([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)): what the head publishes and what
the organizers put on sale is checked before anyone else reads it.

It builds on the [edition's page](0014-edition-list-and-edition-page.md), the
[shop's setup](0002-shop-setup.md), the [catalog](0003-catalog.md) and
[checkout](0004-checkout-and-orders.md), whose rules for visitors and buyers stay as they are.

## Business rules

The rules of the shop and its checkout (S1-S4, U1) are the domain owner of tickets'; the others
are the team's.

### Who sees what

| #   | Rule                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| W1  | An unpublished edition shows in the portal to an org the panel opens it to: a head, an org with settings read access, or one with read access to the tickets, the edition page or the website content of that edition. The programme opens none of it. |
| W2  | Each part follows the permission that holds it in the panel: the edition's partners, its questions and the way to its venue need edition page read access; the shop's offer and its checkout need tickets read access.                                 |
| W3  | A part the org cannot read is left out of the page, as it is for a visitor of an edition that has none.                                                                                                                                                |
| W4  | An org whose membership expired, an account outside the convention's team and a visitor see what they saw before: an unpublished edition is a page not there.                                                                                          |

### The shop

| #   | Rule                                                                                                                                                                                                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | An org with tickets read access sees the offer of the edition's shop while the shop is not open, the edition published or not: the ticket types with the price in force and their state, the add-ons and the merchandise, as the open shop would offer them.                                                                              |
| S2  | The offer seen before the shop opens names neither the seller nor the provider: they stay behind the convention's shop permission until the shop is open.                                                                                                                                                                                 |
| S3  | The org walks the checkout's steps, the ticket type, the add-ons, the merchandise, the ticket holder and the Summary, with the prices in force and the running total. Nothing is ordered: in place of the button that places an order, the Summary says that the shop is not open; no discount code is entered and no bot check is asked. |
| S4  | What such a checkout keeps in the tab is kept apart from a buyer's, so it never carries into a checkout of the open shop.                                                                                                                                                                                                                 |
| S5  | Everyone else sees the "sales closed" message of a shop that is not open, as before.                                                                                                                                                                                                                                                      |

### The portal

| #   | Rule                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | The preview is at the URLs of the edition's page, its shop and its checkout, for an account signed in to the portal; a sign-in to the panel does not carry over.                                                                                  |
| P2  | Each page shown before it is public says so in a notice: an edition not published that only its organizers see, a shop not open whose offer only its organizers see.                                                                              |
| P3  | The convention's page lists for such an org its unpublished editions beside the published ones, each marked as not published, and shows its active edition while that is unpublished.                                                             |
| P4  | The pictures of an unpublished edition's merchandise, add-ons and partners show to the org through the routes that serve them to the panel, under the same permissions; a published edition's show as they do to everyone.                        |
| P5  | The head of an unpublished edition's pages stays that of a page not there, read with no session ([0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)): a search engine and the preview of a shared link find nothing. |

### What does not change

| #   | Rule                                                                                                                                                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | No route of the checkout places an order or prices a cart in a shop that is not open or an edition that is not published, an org's cart included: buyers reach the shop only while both hold, and a sale outside the shop stays a manual order. |
| U2  | The portal's home page lists the published editions alone ([0043](../adr/0043-list-every-published-edition-on-the-portals-home-page.md)), and its read across tenants does not change.                                                          |

### The panel

| #   | Rule                                                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | The edition's dashboard leads to the edition's page in the portal, and the shop's page to the shop there, each in a new tab, with a hint that the portal asks for a sign-in with the same account. |

## Shape

### Tables

None.

### Routes

Tenant routes, under the convention the `X-Tenant-Slug` header names:

| Route                                             | Needs             | Answers                                                                                                            |
| ------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /preview/editions`                           | a membership      | the editions the account sees (W1), each as the public edition with whether it is published and the parts it reads |
| `GET /editions/{editionId}/preview/partners`      | editionPage>=read | the partners the edition's page shows                                                                              |
| `GET /editions/{editionId}/preview/questions`     | editionPage>=read | the questions the edition's page shows                                                                             |
| `GET /editions/{editionId}/preview/getting-there` | editionPage>=read | the travel options and the spots of the edition's page                                                             |
| `GET /editions/{editionId}/preview/shop`          | tickets>=read     | the shop's offer with its catalog whether the shop is open or not, under S2, and with no discount code to enter    |

Each answers as its public route does, the edition published or not. The public routes do not
change.

### Screens

The portal: the convention's page (P3), the edition's page, its shop and its checkout (S1-S5,
P1-P4), each with its notice.

The panel: a link on the edition's dashboard and on the shop's page (N1). The panel learns the
portal's URL when it is built, as it learns the API's.

## Tenant isolation and permissions

- No table and no grant change.
- The routes are tenant routes: the account is admitted to the tenant by its membership, and an
  edition named in a path is found inside it; one of another convention answers as not found.
  The edition's permission is judged as for every route of the edition.
- The public routes keep reading no session, so what they answer is the same for everyone.
- The read across tenants for the home page
  ([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)) is not touched.

## Tests

Integration, in `apps/api/test`:

- Each route against the actors of the permission matrix: a head, settings read, each edition
  permission at read, the programme alone, an expired membership, an account outside the team,
  no session.
- An unpublished edition and a published one answer alike; an edition of another convention
  answers as not found.
- The offer of a closed shop holds its catalog, and names neither the seller nor the provider.
- An org with tickets write still neither places an order nor prices a cart in a closed shop or an
  unpublished edition.

Unit and screen tests in the portal and the panel: the notices; a part left out without its
permission; "not found" only once the account's editions are known; the convention's list with its
unpublished editions; the checkout of a closed shop with no button that orders, no code field and
its draft kept apart; the links of the panel.

End to end, in `e2e`: an org signed in to the portal sees an unpublished edition with its notice
where a visitor finds a page not there; an org with tickets read access walks a closed shop's
checkout to the Summary and finds nothing to order; an org without it sees the "sales closed"
message.

## Out of scope

- Ordering in a shop that is not open, with payments that take no money: a decision of its own.
- The programme, hidden in the portal until it is rebuilt
  ([0133](../adr/0133-hide-the-programme-in-the-portal-and-the-panel-until-it-is-rebuilt.md)).
