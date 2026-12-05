# Link previews

- Status: Draft
- Domain owner: the team for the convention's page and the edition's page, part of the core; the
  domain owner of tickets for the shop's ([CONTRIBUTORS.md](../../CONTRIBUTORS.md))
- Decisions:
  [0148](../adr/0148-let-the-orgs-choose-the-picture-and-the-description-of-a-shared-link.md),
  [0149](../adr/0149-serve-the-picture-of-a-shared-link-as-jpeg.md)

## Goal

A link to a convention's page, an edition's page or its shop is shared in messengers and social
networks long before anyone opens it, and what the preview of that link shows decides whether
anyone does. Today it shows what OPOS chose: the convention's logo, small, and when and where the
edition takes place, and a place that reads no WebP shows no picture at all.

The orgs choose the picture and the description each of those pages shows when its link is shared,
and see in the panel what the preview will show before anyone shares it. It serves step 5 of the
MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)): the edition and its shop
are announced where the attendees are.

It builds on the [head of the portal's pages](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md),
on [file storage](0012-file-storage.md) and [image variants](0013-image-variants.md), and on the
[edition's page](0014-edition-list-and-edition-page.md) and the [shop's setup](0002-shop-setup.md).

## Business rules

The rules of the shop's preview (L3 to L5 for the shop, P1 for the tickets) are the domain owner of
tickets'; the others are the team's.

### What a shared link shows

| #   | Rule                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | The preview of a link to a convention's page, an edition's page or an edition's shop shows a title, a description and a picture, in the convention's language.                                                                    |
| L2  | The title is the page's name as its head gives it: the convention's name, the edition's name, and "Shop" with the edition's name. No org sets it.                                                                                 |
| L3  | Each of the three pages has a description of its own and a picture of its own, each set by an org or none.                                                                                                                        |
| L4  | A page with no description of its own shows another: the shop the edition's page's own; the edition's page, and a shop whose edition's page has none, when and where the edition takes place; the convention's page what OPOS is. |
| L5  | A page with no picture of its own shows another: the shop the edition's page's; the edition's page the convention's page's; the convention's page the convention's logo; with none of them, the preview shows no picture.         |
| L6  | A picture a page has, of its own or of another, is shown large across the preview; the logo is shown small beside the text.                                                                                                       |

### The description

| #   | Rule                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------- |
| D1  | A description is one line of plain text, of 1 to 200 characters; a description left empty is none.            |
| D2  | An org with write access of the page's permission (P1) sets, changes and clears it; a cleared one is no more. |

### The picture

| #   | Rule                                                                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1  | A picture is an image the org uploads: JPEG, PNG or WebP of up to 5 MB and of at least 1200 × 630 pixels. A smaller one is refused, saying the size it needs. OPOS makes none and puts none in its place. |
| I2  | A picture is shown cropped from its middle to 1200 × 630, as JPEG, what is transparent in it white. The logo is shown within 600 × 600, as JPEG, what is transparent in it white.                         |
| I3  | An org with write access of the page's permission uploads, replaces and removes the picture. Removing it asks first in a modal.                                                                           |
| I4  | A replaced or removed picture is gone: its address answers as not found, and every preview made from then on shows the new one or what L5 gives.                                                          |
| I5  | Anyone reads the picture of a convention's page, and of the page and the shop of a published edition; an org with read access of the page's permission reads it before the edition is published too.      |

### The permissions

| #   | Rule                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1  | The convention's page's preview is under branding, of the convention level; the edition's page's under the edition page, and the shop's under the tickets, both of the edition level. Read access shows the preview; write access changes it.          |
| P2  | An org who reads a page's preview reads, in its place, what that page shows from another page by L4 and L5, a page they have no access to included: it is what anyone reads once the edition is published, and they read it nowhere else in the panel. |

### Publication

| #   | Rule                                                                                                                                                                                                                                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1  | The head of an unpublished edition's pages stays that of a page not there ([0022](0022-organizers-preview-an-edition-and-its-shop.md), P5): its previews show once it is published.                                                          |
| U2  | A change shows in the head within a minute ([0091](../adr/0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)). A place that already made a preview of a link keeps it until it reads the link again, which OPOS does not ask. |

### The panel

| #   | Rule                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | The convention's page's preview is set on the convention's branding page, under its logo; the edition's page's on a page Link preview, in the edition's folder Edition page; the shop's on the shop's settings page.  |
| N2  | Beside the description and the picture stands the preview as a link shows it: the portal's host, the title, the description and the picture, by L2 to L6 and as the head writes them, the description as it is typed. |
| N3  | An org with read access sees the preview with what it is made of, and changes nothing.                                                                                                                                |

## Shape

### Tables

| Table                         | Level      | Holds                                                                                              |
| ----------------------------- | ---------- | -------------------------------------------------------------------------------------------------- |
| `tenant_link_preview_images`  | convention | `file_id`: a row while the convention's page has a picture, added and deleted                      |
| `edition_link_preview_images` | edition    | `page`, `edition` or `shop`, and `file_id`: a row a page while it has a picture, added and deleted |

`tenants`, `editions` and `edition_shops` gain `link_preview_description`, null while none is set.
The shop's is set with the shop's row, which it adds when the edition has none.

A picture's row points at its file by a composite foreign key with the tenant, and an edition's
with the edition too, so that no role updates a column pointing at a file; an edition's row goes
with its edition.

### Files

This spec declares two kinds of file to [file storage](0012-file-storage.md), each a JPEG, PNG or
WebP of up to 5 MB and of at least 1200 × 630 pixels, and one variant of the convention's logo:

| Kind                      | Owner      | Pointed at by                         | Variant   | Box        | Fit    | Format | Made              |
| ------------------------- | ---------- | ------------------------------------- | --------- | ---------- | ------ | ------ | ----------------- |
| `convention-link-preview` | convention | `tenant_link_preview_images.file_id`  | `large`   | 1200 × 630 | cover  | JPEG   | with the upload   |
| `edition-link-preview`    | edition    | `edition_link_preview_images.file_id` | `large`   | 1200 × 630 | cover  | JPEG   | with the upload   |
| `convention-logo`         | convention | `tenant_logos.file_id`                | `preview` | 600 × 600  | inside | JPEG   | by its first read |

A kind may name the least width and height of an image it takes; an image below them is refused
with `images.too-small`, which names them, before anything of it is kept.

### Routes

Tenant routes:

| Route                                                                  | Needs                           | Refuses with                                                                                                                 |
| ---------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `GET /link-preview`                                                    | branding>=read                  |                                                                                                                              |
| `PUT /link-preview`                                                    | branding=write                  |                                                                                                                              |
| `PUT /link-preview/image`                                              | branding=write; takes a file    | `file.type-refused`, `file.too-large`, `images.too-small`, `file.limit-reached`, `storage.unavailable`, `images.unavailable` |
| `DELETE /link-preview/image`                                           | branding=write                  | `request.not-found`                                                                                                          |
| `GET /editions/{editionId}/link-preview`                               | editionPage>=read               |                                                                                                                              |
| `PUT /editions/{editionId}/link-preview`                               | editionPage=write               |                                                                                                                              |
| `PUT /editions/{editionId}/link-preview/image`                         | editionPage=write; takes a file | as above                                                                                                                     |
| `DELETE /editions/{editionId}/link-preview/image`                      | editionPage=write               | `request.not-found`                                                                                                          |
| `GET /editions/{editionId}/link-preview-files/{fileId}/{variant}`      | editionPage>=read               |                                                                                                                              |
| `GET /editions/{editionId}/shop/link-preview`                          | tickets>=read                   |                                                                                                                              |
| `PUT /editions/{editionId}/shop/link-preview`                          | tickets=write                   |                                                                                                                              |
| `PUT /editions/{editionId}/shop/link-preview/image`                    | tickets=write; takes a file     | as above                                                                                                                     |
| `DELETE /editions/{editionId}/shop/link-preview/image`                 | tickets=write                   | `request.not-found`                                                                                                          |
| `GET /editions/{editionId}/shop/link-preview-files/{fileId}/{variant}` | tickets>=read                   |                                                                                                                              |

A `PUT` of a description takes it, or null to clear it. A `GET` answers the page's own description
and picture, and what it shows in their place by L4 and L5: the other page's description, or none
when the page words its own, and the other page's picture or the logo, saying whose it is (P2). The
shop's file route serves the edition's page's picture too, which the shop shows in its place.

Public routes, without sign-in:

| Route                                                                                     | Does                                                                                                                               |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `GET /public/tenants/{slug}`                                                              | gains the convention's page's description and picture                                                                              |
| `GET /public/tenants/{slug}/editions/{editionSlug}`                                       | gains the description and the picture of the edition's page and of its shop                                                        |
| `GET /public/tenants/{slug}/link-preview-files/{fileId}/{variant}`                        | a variant of the convention's page's picture; any other file, an undeclared variant and a suspended convention answer as not found |
| `GET /public/tenants/{slug}/editions/{editionSlug}/link-preview-files/{fileId}/{variant}` | a variant of the picture of a published edition's page or shop; any other file answers as not found                                |

A picture travels as its file's identifier: its size is that of its variant.

### The head

The head of the three pages writes the title of L2, the description of L4 and the picture of L5:
a page's own picture, or another page's, with its width, its height and its type, and a card
that shows it large; the logo's `preview` variant with a card that shows it small. The words a
head makes itself — "Shop", when and where, what OPOS is — come from one function of
`@opos/i18n`, which the panel's preview calls too, in the convention's language.

### Screens

| Screen              | At                                              | Holds                                                          |
| ------------------- | ----------------------------------------------- | -------------------------------------------------------------- |
| branding            | `/<convention>/settings/branding`               | gains the convention's page's description, picture and preview |
| link preview        | `/<convention>/editions/<edition>/link-preview` | the edition's page's description, picture and preview          |
| the shop's settings | `/<convention>/editions/<edition>/shop`         | gains the shop's description, picture and preview              |

### Seed

The demo convention, its active edition and that edition's shop get a description each, in Polish.
They carry no picture: the demo shows what L5 gives.

## Tenant isolation and permissions

- `tenant_link_preview_images` is a tenant table and `edition_link_preview_images` an edition
  table, under RLS, each with its own `tenant_id`. A picture's row points at `uploaded_files` by
  `(id, tenant_id)`, an edition's by `(id, tenant_id, edition_id)`, and at its edition by
  `(id, tenant_id)`: no row points into another tenant or another edition.
- Both `file_id` columns join `globalReads`, granted to `opos_app_global` alone, for the sweep of
  file storage. `opos_app` updates `link_preview_description` of the three tables and no other new
  column.
- A file named in a path is served only while a row of the page the route names points at it; the
  shop's route also serves the one its edition's page points at.
- The public reads open the tenant from its slug and answer a published edition alone; a picture of
  an unpublished edition answers as not found.
- The read across tenants of the edition list
  ([0112](../adr/0112-read-the-edition-lists-ticket-sales-across-tenants.md)) does not change.
- Every route at `write` judges its actor again under the tenant's write lock
  ([0008](../adr/0008-serialize-the-writes-of-a-tenant.md)).

## Tests

Integration, in `packages/db/test`:

- RLS on the two tables, in `covered`; a row pointing at another tenant's file, and an edition's
  row pointing at another edition's file, refused.
- `verify` fails on each new privilege, each broken once; the seed, run twice, changes no row count.

Integration, in `apps/api/test`:

- Every route against every actor of the permission matrix: branding for the convention's page,
  the edition page for the edition's, the tickets for the shop's, each at none, read and write.
- A description over 200 characters, or of two lines, refused; an empty one is none.
- The picture: a type the kind does not take, one over 5 MB, one below 1200 × 630, refused; a
  replaced one answers as not found at its old address; the variant is a JPEG of 1200 × 630.
- What a `GET` answers in place of what a page has not: each step of L4 and L5.
- The public reads: an unpublished edition's pictures answer as not found, another convention's
  file and a suspended convention too; the answer holds the fields of its schema alone.

Unit tests: the head of each page by each step of L4 and L5, its card, the width, height and type
of its picture; the panel's preview by the same steps; the JPEG request to the image server.

End to end, in `e2e`: an org sets the edition's page's description and picture and sees them in
the preview, and the head of the edition's page and of its shop carries them.

## Out of scope

- A preview drawn as each messenger or network draws its own; the panel shows one card.
- A title an org writes; a description or a picture in another language than the convention's.
- The previews of a programme item and of a profile.
- A picture OPOS composes from the logo and the name
  ([0106](../adr/0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md)).
- Asking a messenger or a network to read a link again after a change.

## Open questions

- The domain owner of tickets accepts the rules of the shop's preview.
