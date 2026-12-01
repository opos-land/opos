# 0118. Hold an edition's FAQ on its page in place of a link to it

- Status: Accepted
- Date: 2026-12-01

## Context

An edition could give the address of an FAQ of its own, set in the shop's settings and linked
from the shop's footer and from the questions' part of the edition's page, where a placeholder
held the place of answers the API did not hold
([shop setup](../specs/0002-shop-setup.md), [edition's page](../specs/0014-edition-list-and-edition-page.md)).
A convention with no website of its own had nowhere to point that address, and a visitor who
followed it left the edition's page for a site that answers in its own way. The edition's page
now holds what the organizers write for it, behind one permission and in one folder of the menu
([0117](0117-show-an-editions-partners-before-the-cms.md)).

## Decision

- An edition's questions and their answers are written in the panel and shown on the edition's
  page ([edition FAQ](../specs/0019-edition-faq.md)), behind the permission of the edition's page.
- They replace the FAQ address: the shop's settings no longer take it, the data no longer holds
  it, and the shop's footer links to the questions on the edition's page instead.
- An edition that shows no question has no questions' part at all.
- The questions are one list in the organizers' order, and an answer is plain text whose empty
  lines start paragraphs and whose http and https addresses become links.

## Alternatives

- **Keep the address beside the questions.** Two places would answer the same questions, and the
  page would have to choose between them or show both; an address set once and forgotten would
  outlive the answers written on the page.
- **Groups of questions under headings**, as the partners stand in sections. An edition's FAQ is
  short enough to read as one list, and a heading over one or two questions says less than their
  order does.
- **Markdown or another markup in an answer.** It needs a parser and a sanitizer in the portal and
  a preview in the panel, for formatting an answer rarely needs beyond its paragraphs and links.
- **A rich-text editor.** The same, with a dependency and stored markup that outlives the editor.

## Consequences

- `edition_shops.faq_url` is dropped with what it held: an edition that set an address writes its
  questions instead. The contract of the shop's settings and of its offer breaks.
- A new edition table under RLS, its routes and its screens, behind the permission of the edition's
  page; no new permission.
- The edition's page and the shop's footer read the public questions of the edition.
- The CMS, when it comes, takes the questions over or leaves them where they are, as it does the
  partners.
