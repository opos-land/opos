# Edition partners

- Status: Implemented
- Domain owner: the team: an edition's partners are shown on the edition's page, part of the core
- Decisions: [0117](../adr/0117-show-an-editions-partners-before-the-cms.md)

## Goal

An edition shows who supports it: its sponsors, its media partners and whoever else the organizers
thank, each by a logo, grouped under headings the organizers choose. Some partners stand out more
than others, so each is shown at the size the organizers give it. It completes the edition's page
of step 5 of the MVP flow ([PRODUCT.md 2](../PRODUCT.md#2-mvp-goal-and-end-to-end-flow)), where
a placeholder holds the partners' place today.

It builds on [file storage](0012-file-storage.md) and [image variants](0013-image-variants.md),
which keep the logos, and on the [edition's page](0014-edition-list-and-edition-page.md), which
shows them.

## Business rules

Every rule is the team's.

### The sections

| #   | Rule                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | An edition's partners stand in sections: a section has a name of 1 to 80 characters, such as "Media partners" or "Sponsors", and a place among the edition's sections.                  |
| S2  | An org with edition page write access adds a section, renames it, moves it up or down among the sections and deletes it.                                                                |
| S3  | Deleting a section deletes its partners and their logos with it. The panel asks first in a modal that names the section and how many partners go with it, and says it cannot be undone. |
| S4  | An edition holds up to 20 sections.                                                                                                                                                     |

### The partners

| #   | Rule                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1  | A partner stands in one section of its edition and has a name of 1 to 120 characters, a size, large, medium or small, medium unless the org chooses another, and a place among its section's partners. |
| P2  | A partner may have a link to its own site, an http or https address of up to 2000 characters, and a description of up to 300 characters.                                                               |
| P3  | An org with edition page write access adds a partner, changes it, moves it up or down, moves it to another section, hides it, shows it again and deletes it. Deleting it asks first in a modal.        |
| P4  | A partner moved to another section stands last in it.                                                                                                                                                  |
| P5  | A hidden partner stays in the panel as it was and is shown nowhere else.                                                                                                                               |
| P6  | An edition holds up to 200 partners.                                                                                                                                                                   |

### The logo

| #   | Rule                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | A partner has at most one logo, an image the org uploads: JPEG, PNG or WebP of up to 2 MB. It is the partner's own: OPOS makes none and puts none in its place. |
| L2  | An org with edition page write access uploads, replaces and removes a partner's logo.                                                                           |
| L3  | A replaced or removed logo is gone: its address answers as not found, and every page shows the new one or none.                                                 |
| L4  | Anyone reads the logo of a partner shown on a published edition's page; an org with edition page read access reads those of every partner of its edition.       |

### The edition's page

| #   | Rule                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | The edition's page shows its sections in their order, each under its name with the partners it shows. A section with no partner shown is left out, and with none at all the part is left out.  |
| D2  | A section shows its large partners first, its medium ones under them and its small ones last; partners of one size keep their order. A larger size is a larger box for the logo.               |
| D3  | A partner is shown by its logo, its name standing for the logo to a screen reader; a partner with no logo is shown by its name, in the box of its size.                                        |
| D4  | A large or medium partner shows its description under its logo; a small one shows its logo alone.                                                                                              |
| D5  | A partner with a link leads to its site in a new tab. Nothing is fetched from the link: no preview and no icon ([0026](../adr/0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)). |

### The panel

| #   | Rule                                                                                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | The edition's menu holds Partners in its folder Edition page, for an org with edition page read access.                                                                       |
| N2  | The list shows each section under its name and its partners in a table, in the order the edition's page shows them; moving a partner moves it among the partners of its size. |
| N3  | A section and a partner are each added and changed on a page of their own ([0066](../adr/0066-add-and-change-an-entity-on-a-page-of-its-own.md)).                             |

### The permission

| #   | Rule                                                                                                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | The partners are guarded by the permission of the edition's page, of the edition level, none, read or write, beside the programme and the tickets; a head grants it as the others, and a head passes it. |
| R2  | It grants nothing of the programme or the tickets, and neither of them grants it: an org with the programme or the tickets of an edition sees nothing of its partners in the panel.                      |

### The glossary

| Term                | Meaning                                                      |
| ------------------- | ------------------------------------------------------------ |
| **partner**         | an organization an edition thanks on its page, by its logo   |
| **partner section** | a named group of an edition's partners, such as its sponsors |

Polish renders them "partner" and "sekcja partnerów".

## Shape

### Tables

| Table              | Level   | Holds                                                                                                                                |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `partner_sections` | edition | `name`, `position` among the edition's sections                                                                                      |
| `partners`         | edition | `section_id`, `name`, `url` and `description`, each empty when not set, `size`, `position` among its section's partners, `hidden_at` |
| `partner_logos`    | edition | `partner_id`, `file_id`: a row a partner while it has a logo, added and deleted, so that no role updates a column pointing at a file |

`edition_memberships` gains `edition_page_access`, `none` unless granted.

A partner points at its section by a composite foreign key with the edition and the tenant, and
goes with it; a logo row goes with its partner.

### Files

This spec declares one kind of file to [file storage](0012-file-storage.md): a partner's logo. It
is an edition's, a JPEG, PNG or WebP of up to 2 MB, and `partner_logos.file_id` points at it. Each
size of D2 shows its own variant, drawn at twice the box the page gives it:

| Variant  | Box       | Fit    | Made              | Shown on                                    |
| -------- | --------- | ------ | ----------------- | ------------------------------------------- |
| `small`  | 280 × 210 | inside | with the upload   | a small partner, and the panel's list       |
| `medium` | 400 × 300 | inside | by its first read | a medium partner                            |
| `large`  | 640 × 480 | inside | by its first read | a large partner, and the partner's own page |

### Routes

Tenant routes:

| Route                                                        | Needs                           | Refuses with                                                                       |
| ------------------------------------------------------------ | ------------------------------- | ---------------------------------------------------------------------------------- |
| `GET /editions/{editionId}/partner-sections`                 | editionPage>=read               |                                                                                    |
| `POST /editions/{editionId}/partner-sections`                | editionPage=write               | `partner-section.limit-reached`                                                    |
| `PATCH /editions/{editionId}/partner-sections/{sectionId}`   | editionPage=write               | `request.not-found`                                                                |
| `DELETE /editions/{editionId}/partner-sections/{sectionId}`  | editionPage=write               | `request.not-found`                                                                |
| `POST /editions/{editionId}/partners`                        | editionPage=write               | `partner.limit-reached`, `request.not-found`                                       |
| `PATCH /editions/{editionId}/partners/{partnerId}`           | editionPage=write               | `request.not-found`                                                                |
| `DELETE /editions/{editionId}/partners/{partnerId}`          | editionPage=write               | `request.not-found`                                                                |
| `PUT /editions/{editionId}/partners/{partnerId}/logo`        | editionPage=write; takes a file | `file.type-refused`, `file.too-large`, `file.limit-reached`, `storage.unavailable` |
| `DELETE /editions/{editionId}/partners/{partnerId}/logo`     | editionPage=write               | `request.not-found`                                                                |
| `GET /editions/{editionId}/partner-files/{fileId}/{variant}` | editionPage>=read               |                                                                                    |

A section or a partner not found in the edition of the path answers `request.not-found`, as
any unknown address does. The list answers every section with every partner, hidden ones too, in the order of N2. A change
of a partner's place names its new place among its section's partners.

Public routes, without sign-in:

| Route                                                         | Does                                                                                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /public/tenants/{slug}/editions/{editionSlug}/partners`  | the sections of a published edition with the partners they show, as D1 and D2 order them: a partner's name, link, description, size and logo          |
| `GET /public/tenants/{slug}/partner-files/{fileId}/{variant}` | a variant of the logo of a partner shown on a published edition; any other file, an undeclared variant and a suspended convention answer as not found |

A logo travels as its file's identifier with the width and the height of its picture.

### Screens

The panel, under the edition:

| Screen        | At                                          | Holds                                                                     |
| ------------- | ------------------------------------------- | ------------------------------------------------------------------------- |
| partners      | `/<convention>/editions/<edition>/partners` | N2, with the ways to add a section and a partner                          |
| a new section | `…/partners/sections/new`                   | its name                                                                  |
| a section     | `…/partners/sections/<section>`             | its name; deleting it (S3)                                                |
| a new partner | `…/partners/new`                            | its section, name, size, link and description; then its own page          |
| a partner     | `…/partners/<partner>`                      | the same, its logo with uploading, replacing and removing it; deleting it |

The team's screens show the edition's page among the permissions of an edition.

The portal: the edition's page shows its partners where the placeholder stands (D1-D5).

### Seed

A demo edition gets two sections, "Partnerzy medialni" and "Sponsorzy", with partners of every
size and one hidden. It carries no logo, as it puts nothing in the bucket: the demo shows the
partners by their names. The demo orgs that hold the programme of an edition get partners there
too.

## Tenant isolation and permissions

- The three tables are edition tables under RLS, each with its own `tenant_id` and `edition_id`.
  `partners` points at `partner_sections (id, tenant_id, edition_id)`, `partner_logos` at
  `partners` and at `uploaded_files (id, tenant_id, edition_id)`, so no row points into another
  tenant or another edition.
- `partner_logos.file_id` joins `globalReads`, granted to `opos_app_global` alone, for the sweep of
  file storage; `edition_memberships.edition_page_access` joins the columns it reads of a membership.
- A section or a partner named in a path is found inside the edition of the path: one of another
  edition answers as not found, as one that does not exist.
- The public reads open the tenant from its slug and answer a published edition alone, and only
  the partners it shows: a hidden partner's logo answers as not found.
- Every route at `write` judges its actor again under the tenant's write lock
  ([0008](../adr/0008-serialize-the-writes-of-a-tenant.md)); a change of order locks the rows it
  renumbers.

## Tests

Integration, in `packages/db/test`:

- RLS on the three tables, in `covered`; an insert with another tenant's identifier refused; a
  partner in another edition's section and a logo of another edition's file refused.
- `verify` fails on each new privilege, each broken once; the seed, run twice, changes no row
  count.

Integration, in `apps/api/test`:

- Every route against every actor of the permission matrix, with `editionPage` at each level; the
  programme and the tickets at write grant none of it.
- Order: a new section and a new partner stand last; moving and deleting leave no gap; a partner
  moved to another section stands last there; the list orders a section's partners by size, then
  by their place.
- Limits of S4 and P6; a link that is not http or https, and one over 2000 characters, refused.
- Deleting a section deletes its partners and their logos, whose addresses answer as not found.
- The logo: a file of a type the kind does not take, one over 2 MB and one whose content is not
  what its type says are refused; a replaced one answers as not found at its old address; an
  undeclared variant answers as not found.
- The public reads: an unpublished edition, a hidden partner, a section showing no partner, another
  convention's file and a suspended convention are absent or answer as not found; the answer holds
  the fields of its schema alone.

Unit and screen tests in the panel and the portal: the menu entry by permission, the order of D2,
a partner with no logo, the modal of S3.

End to end, in `e2e`: an org adds a section and a partner with a logo, and a visitor sees it on
the edition's page.

## Out of scope

- A convention's partners shared by its editions; a partner copied from an earlier edition.
- A logo in SVG, which file storage keeps for no feature (K1 of [file storage](0012-file-storage.md)).
- Counting the visits a partner's link brings.
- The rest of an edition's website content: the CMS ([PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)).
