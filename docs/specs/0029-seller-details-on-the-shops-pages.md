# Seller's details on the shop's pages

- Status: Implemented
- Domain owner: the domain owner of tickets ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions: [0180](../adr/0180-show-the-sellers-details-in-the-shops-preview-and-test.md); the domain owner of tickets accepted this spec and that
  record on 2026-12-14

## Goal

A buyer's contract is with the convention's seller, not with OPOS
([shop setup](0002-shop-setup.md), S4). Today only the shop page names the seller, in its side
column, and the number there has no label. The checkout, its Summary, the result page and the
order pages name nobody.

This spec names the seller on every page of the shop, beside the edition's shop terms and privacy
policy, so a buyer reaches them from any page. It shows the seller's details in full on the
Summary, where the buyer accepts the terms and places the order. It serves step 5 of the MVP
flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)): a visitor buys tickets and
knows whom from.

## Business rules

| ID  | Rule                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Every page of the shop ends with the seller band, right above the platform's footer: the shop, each step of the checkout, the result page, the page an order link opens and an account's own page of an order. The band shows the seller's name, address, register or tax number and contact email address, and links the documents of R11. |
| R2  | The Summary step shows the seller's details in a card of its own, between the order's lines and the consents. The card holds the seller's name, then the address, the register or tax number and the contact email address, each under its own label.                                                                                       |
| R3  | The card ends with one sentence: the buyer's contract is with the seller, who runs the convention, not with OPOS.                                                                                                                                                                                                                           |
| R4  | The shop page shows the seller in the band alone. Its side column keeps the payment and the documents, and no longer holds the seller.                                                                                                                                                                                                      |
| R5  | A shop names its seller to its buyers only while it is open. Its preview and its test show the band and the card as its buyers will see them, to the orgs who see them, its shop open or not; while the seller's details are incomplete, they show in the band's place a notice saying so, and no card.                                     |
| R6  | An order's pages name the seller of the order's convention whether its shop is still open or not. A test order's pages name no seller.                                                                                                                                                                                                      |
| R7  | A page shows the seller's details as they stand now, not as they stood when the order was placed.                                                                                                                                                                                                                                           |
| R8  | While the seller's details are incomplete, a page a buyer sees shows neither the band nor the card. They can be incomplete only while no shop of the convention is open.                                                                                                                                                                    |
| R9  | The details are shown as the convention set them, never translated. The card keeps the address's lines; the band sets them on one line, joined by commas.                                                                                                                                                                                   |
| R10 | The contact email address is a link that writes to it, which a finger can press on a phone.                                                                                                                                                                                                                                                 |
| R11 | The band links the edition's shop terms and privacy policy: the newest version of each such document the shop shows, as its documents list links them, also on an order's pages. Other kinds of document stay in that list alone. The versions an order accepted stay in its confirmation email.                                            |

## Shape

No table, no migration and no route of their own. The seller's details are read as the shop's
footer reads them today: once all four are set, else as none.

### Contract

- The seller's details become one schema of `packages/contract`, which the shop's offer already
  carries as `seller`.
- Three answers gain `seller`, the seller's details with the documents of R11, null for a test
  order and while the details are incomplete:
  - the order's result, `GET /public/tenants/{slug}/orders/{orderId}/result`;
  - an opened order link, `POST /public/order-links/open`;
  - each order of an account in the convention, `GET /orders/mine`.
- Each change only adds a field, so none breaks a consumer.

### Screens

- **The seller band.** A component of the portal's shop feature, set in the `below` part of the
  page, which runs across the window under the content:
  - Under the heading "Seller": the name, the address on one line, then the number and the contact
    email address.
  - Beside them the links of R11, each opening its document in a tab of its own.
  - Four short lines on a 360 px phone, two columns on a wide screen.
  - In the muted text of the footer, the name in the text's own colour.
- **The Seller card.** A section of the Summary, an index card named "Seller" on its tab:
  - The name as its first line.
  - A list of label and value: "Address", "Register or tax number", "Contact email".
  - The sentence of R3, under a rule.
- **The shop page.** The seller block leaves its side column for the band.
- **The notice.** In a preview or a test whose seller's details are incomplete, the band's place
  named "Seller" holds one sentence: the details are incomplete, buyers see the seller there once
  they are set in the panel, and the shop cannot open before (R5).
- The pages with no seller (R6, R8) lay out as today.

Every message of the band and the card is a Lingui macro with its `pl` translation in the same
commit.

### Seed

No change: the demo convention has complete seller's details.

## Tenant isolation and permissions

- No new table, and no cross-tenant read.
- Each answer reads the seller's details of the order's own convention, inside that tenant's
  transaction. Row security keeps `shop_sellers` to its tenant.
- The result route and the order link route stay public, found by the order's result token and
  the link's token. They name the seller of that order's convention and of no other.
- `GET /orders/mine` stays a tenant route that needs no membership.
- The preview's offer and a test's offer name the seller to the orgs who read them, those with
  the edition's tickets permission, before the shop opens (R5). The seller's details are what
  every buyer reads once it opens; the public offer of a closed shop names none.

The PR that completes the feature updates the sentence of
[ARCHITECTURE.md, Modules waiting for their domain owner](../ARCHITECTURE.md#modules-waiting-for-their-domain-owner) ("The shop's setup") that keeps the seller's details behind
`shop` until a shop is open: an order's pages name its seller after its shop has closed (R6).

## Tests

- **API.** The three answers:
  - name the seller for an order of an open shop and of a shop closed since;
  - link the newest version of the edition's shop terms and privacy policy, and no hidden
    document or document of another kind;
  - name none for a test order and while the details are incomplete;
  - the preview's offer and a test's offer name the seller before the shop opens, and none while
    the details are incomplete;
  - with two conventions, each order names its own convention's seller and never the other's.
- **Portal.**
  - The band shows on the shop page, on each step of the checkout, on the result page and on both
    order pages, and not where the seller is null.
  - The Summary shows the card with its labels, the address on its lines and the sentence of R3.
  - The band joins the address's lines with commas.
  - The contact email address is a `mailto:` link.
  - The band links the shop terms and the privacy policy, and no other document.
  - The shop page's side column holds no seller.
  - A preview and a test show the band and the card, or the notice of R5 and no card while the
    details are incomplete.
- **e2e.** On a phone, a buyer:
  - reads the seller's name and the links of R11 in the band of the shop and of the checkout;
  - finds the card on the Summary;
  - reads the band again on the result page.

## Out of scope

- Three register numbers, KRS, NIP and REGON, each under its own label, at least one of them
  required ([#350](https://github.com/opos-land/opos/issues/350)). The band and the card show
  each set number on its own row once it lands.
- The seller in the account's list of orders across conventions, which is no page of one
  convention's shop.
- The emails, which already name the seller's details.
- The panel, where the orgs set the seller's details as today.
