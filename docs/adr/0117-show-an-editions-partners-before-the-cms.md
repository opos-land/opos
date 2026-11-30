# 0117. Show an edition's partners before the CMS, under the permission of the edition's page

- Status: Accepted
- Date: 2026-12-01

## Context

An edition's page holds placeholders for what the API does not hold yet: its partners, the way to
its venue, and the answers to the questions visitors ask
([edition's page](../specs/0014-edition-list-and-edition-page.md)). Conventions thank their
sponsors and media partners publicly, often because a sponsorship agreement asks for it, and a
partner expects its logo where visitors look. The convention's own website, on its address of its
own, belongs to the CMS, which is beyond the MVP and has no domain owner
([PRODUCT.md 7](../PRODUCT.md#7-modules), [PRODUCT.md 11](../PRODUCT.md#11-mvp-scope-vs-beyond-mvp)).
The edition level already has a permission named website content, held in the data and checked by
nothing.

## Decision

- An edition's partners enter the MVP ahead of the CMS, with rules the team sets
  ([edition partners](../specs/0018-edition-partners.md)).
- They stand in sections the organizers name and order, each partner with one logo and a size,
  large, medium or small, that decides how prominently the edition's page shows it.
- What an org writes for the edition's page in the portal, its partners first and the way to the
  venue and the answers to visitors' questions as they come, is guarded by one permission of the
  edition level, the edition's page, beside the programme and the tickets.
- The panel holds those parts in one folder of the edition's menu named after it, Edition page.

## Alternatives

- **Wait for the CMS.** The page would keep its placeholders until a module with no owner is
  built, and conventions would thank their partners elsewhere.
- **Guard them with website content.** That permission names the convention's website the CMS
  will hold, on its own address; granting it for the edition's page would later grant that whole
  website to an org who was given the page alone.
- **A permission for each part of the page**, partners among them. The same people write the parts
  of one page, and a head would grant several permissions where one says what they do; each new
  part would add another to the data, the contract and the team's screens.
- **Three logo files a partner, one a size.** An org would prepare and upload three pictures of
  one logo; the API makes the sizes from one picture, as it does for every image.
- **A fixed set of sections**, such as sponsors and media partners. Conventions name their
  partners their own way; the sections are theirs to name.

## Consequences

- A new edition-level permission reaches the data, the contract, the team's screens and the
  permission matrix of the tests; an org holds none of it until granted.
- A part of the edition's page built later, such as the way to the venue or the answers to
  visitors' questions, goes behind the same permission and into the same folder of the menu, with
  no new permission.
- The edition's page shows the partners in place of their placeholder, and the CMS, when it comes,
  takes the parts of the page over or leaves them where they are.
- Website content stays a permission with nothing behind it.
