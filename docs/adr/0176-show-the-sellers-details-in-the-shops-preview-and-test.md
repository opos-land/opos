# 0176. Show the seller's details in the shop's preview and test

- Status: Accepted
- Date: 2026-12-14

## Context

A convention's seller's details are its name, address, register or tax number and contact email
address: the legal entity a buyer's contract is with
([PRODUCT.md, 7. Modules](../PRODUCT.md#7-modules)). They are set at the convention's level,
behind the `shop` permission. Every buyer reads them once an edition's shop opens. For a sole
trader they are personal data: a person's name and, often, a home address
([PRODUCT.md, 10. Personal data and privacy](../PRODUCT.md#10-personal-data-and-privacy)).

Before a shop opens, its edition's orgs with tickets read access see it in two ways: its preview
([0136](0136-let-an-editions-orgs-preview-it-and-its-shop-in-the-portal.md)) and, once its test
account is ready, its test mode
([0137](0137-test-a-shop-through-a-test-account-that-takes-no-money.md)). Until now neither named
the seller: those orgs learned only whether the details were complete, and the seller's details
stayed behind `shop` until the shop opened.

[Spec 0029](../specs/0029-seller-details-on-the-shops-pages.md) names the seller on every page of
the shop, in a band at the foot of each page and in a card on the Summary. Without the seller, the
preview and the test would show those pages without what the open shop shows there.

## Decision

- **The preview and the test show the seller as buyers will see it.** The preview's offer and the
  test's offer name the seller's details to the orgs who may read them, those with the edition's
  tickets read access, whether the shop is open or not. Those orgs see the band and the Summary's
  card as buyers will.
- **Incomplete details are said, not hidden.** While the seller's details are incomplete, the
  preview and the test say so where the band would be, and show no card.
- **Buyers see no more than before.** The public offer of a shop not open names no seller, and a
  test order's pages name none.

## Alternatives

- **Keep the seller behind `shop` until the shop opens.** The orgs who prepare and test a shop
  would not see the pages their buyers will see. A wrong or missing detail would show only once
  buyers read it.
- **Show the seller only to orgs who also hold `shop`.** The preview would then differ between two
  orgs of the same edition, and those who prepare the tickets would still check pages that are
  not the buyers'.
- **Show a placeholder seller in the preview.** It checks the layout but not the details, which
  are what an org needs to check.

## Consequences

- An org with an edition's tickets read access, and no `shop` permission, reads the convention's
  seller's details before any shop opens. For a sole trader that is personal data, read by members
  of the convention's own team, whom the convention gives that access; it is what every buyer reads
  once the shop opens.
- [PRODUCT.md, 5. Roles and permissions](../PRODUCT.md#5-roles-and-permissions) and
  [ARCHITECTURE.md](../ARCHITECTURE.md), "The shop's setup" and the preview's offer, state the rule.
- The portal does not keep showing a preview from its cache once the API refuses it, as after the
  org's tickets permission was taken away, since that preview names the seller.
