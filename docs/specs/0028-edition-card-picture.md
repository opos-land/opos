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
- The card reads the picture in the variant below, beside the JPEG of a shared link.
- The panel changes nothing: the orgs set the picture where they set it today, and its preview
  says that the home page's card shows it too.

### Files

This spec declares one more variant of each kind of file of [0024](0024-link-previews.md), for the
strip across the top of a card, 328 × 108 pixels on the page, at twice that for a sharp screen
([image variants](0013-image-variants.md), V1). The kinds, their owners and the files they take do
not change.

| Kind                      | Owner      | Pointed at by                         | Variant | Box       | Fit   | Format | Made              |
| ------------------------- | ---------- | ------------------------------------- | ------- | --------- | ----- | ------ | ----------------- |
| `convention-link-preview` | convention | `tenant_link_preview_images.file_id`  | `card`  | 656 × 216 | cover | WebP   | by its first read |
| `edition-link-preview`    | edition    | `edition_link_preview_images.file_id` | `card`  | 656 × 216 | cover | WebP   | by its first read |

The list's answer names the picture's file, and the card reads its `card` variant at the public
route of 0024 that serves a link's picture; an undeclared variant answers there as not found.

## Tenant isolation and permissions

The list of editions is read across tenants, as every published edition is listed to anyone, by
`listedEditions` of the API's `GlobalDbService`, as `opos_app_global`, which reads past row
security. The picture adds two tenant tables to that read, both under row security that keeps
each row to its tenant everywhere else:

- `edition_link_preview_images`: the row of the listed edition whose `page` is `edition`, the
  edition page's own picture. The row of its shop never reaches the card.
- `tenant_link_preview_images`: the row of the listed edition's convention, the convention page's
  picture, which C1 shows in place of the edition's own.

The read is bound to the listed edition and its convention, and to nothing else:

- It joins the edition's row on `edition_id = editions.id`, `tenant_id = editions.tenant_id` and
  `page = 'edition'`, and the convention's row on `tenant_id = editions.tenant_id`, both left
  joins, so that an edition with no picture is listed as today.
- It keeps the list's own filter: a published edition of a tenant that is not suspended. An
  unpublished edition is not listed, so the list's read does not read its own picture (C4); the
  convention page's picture is anyone's (I5).
- It selects, of each row, the file it points at, and of the file its width and height, as the
  logo already is: no other column of either table and no other row.

Today `opos_app_global` reads only `file_id` of the two tables, for the sweep of files. The read
needs, in the feature's migration and in `globalReads` of `packages/db/src/verify.ts`:
`select (tenant_id, edition_id, page)` on `edition_link_preview_images` and `select (tenant_id)`
on `tenant_link_preview_images`. No grant to write either table changes.

The read is not `listedTicketSales`, which no change of this spec touches
([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)). The
`tenant-isolation-reviewer` checks the migration's grants and the list's read before the code
lands.

## Tests

- The list answers an edition's own picture, else its convention page's, else none (C1, C2), and
  nothing of an unpublished edition, which it does not list (C4).
- The card shows the picture it is given, hidden from a screen reader, and the logo on the tint
  without one (C2, C3).
- The `card` variant of both kinds answers a WebP of 656 × 216, cropped to fill it, at the public
  route of a link's picture, by its first read and from the bucket by the second.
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
