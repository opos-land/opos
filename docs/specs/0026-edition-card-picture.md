# Edition card picture

- Status: Draft
- Domain owner: the team: the edition list is part of the core
- Decisions:

## Goal

The designer's look for the portal's home page draws each edition's card with a picture across its
top, the convention's own artwork. Today the card shows the convention's logo on a tint, which
reads as a stand-in. A visitor who scans the list recognizes a convention by its picture before
its name. It serves step 5 of the MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)):
a visitor finds a convention without being given its link.

The orgs already choose a picture for the edition's page, the one a shared link shows
([0024](0024-link-previews.md),
[0149](../adr/0149-let-the-orgs-choose-the-picture-and-the-description-of-a-shared-link.md)). This
spec proposes that the card shows the same picture, so the orgs upload nothing new.

## Business rules

| ID  | Rule                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | An edition's card on the home page shows, across its top, the picture of the edition's page as a shared link shows it: the edition's own, else the convention's page's, by L5 of 0024. |
| C2  | An edition with neither picture shows the convention's logo on the tint, as today; one with no logo either shows the tint alone.                                                       |
| C3  | The picture fills the top of the card, cropped from its middle; it is decoration, as the card's link names the edition.                                                                |
| C4  | The card shows the picture as the edition's page shows it: an edition's own picture only once the edition is published, as I5 of 0024 lets anyone read it.                             |

## Shape

- The list of editions the home page reads answers, for each edition, which picture its card shows:
  the edition page's, the convention page's or none, and the address to read it at, the one link
  previews already serve.
- The card reads the picture in a size for the card, in WebP, beside the JPEG of a shared link.
- The panel changes nothing: the orgs set the picture where they set it today, and its preview
  says that the home page's card shows it too.

## Tenant isolation and permissions

The list of editions is read across tenants, as every published edition is listed to anyone. The
picture it adds is one the API already serves to anyone (I5 of 0024), of a published edition. The
read that answers it is not `listedTicketSales`, which no change of this spec touches
([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)). The
`tenant-isolation-reviewer` checks what the list's own read selects across tenants before the code.

## Tests

- The list answers an edition's own picture, else its convention page's, else none (C1, C2), and an
  unpublished edition's picture to no one (C4).
- The card shows the picture it is given, hidden from a screen reader, and the logo on the tint
  without one (C2, C3).
- An e2e scenario: an org sets the edition page's picture in the panel, and the home page's card
  shows it.

## Out of scope

- A picture of the card's own, apart from the shared link's.
- A picture on the cards of other lists, such as an account's orders.

## Open questions

- Is the shared link's picture the right picture for the card, or do the orgs want a picture of
  its own for it? The link's is cropped to 1200 × 630; the card is about three times as wide as
  tall, so the crop loses more of it.
- Does the card show the convention page's picture for every edition of the convention that has
  none of its own, so that a convention's editions look alike in the list?
