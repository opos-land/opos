# 0174. Write the texts of the organizers in a subset of Markdown

- Status: Accepted
- Date: 2026-12-14

## Context

The shop showed the long description of a ticket type, the description of an add-on and that of a
merchandise item as one run of plain text: a line break and an empty line the organizers typed
were lost. An answer of an edition's FAQ was plain text whose empty lines start paragraphs and
whose URLs become links, read by a parser of the portal's own, and Markdown in an answer was
turned down as formatting an answer rarely needs
([0118](0118-hold-an-editions-faq-on-its-page-in-place-of-a-link.md)). Organizers who tried the
shop asked to set at least a word in bold in what they write about their merchandise, and a
description of a T-shirt or a workshop reads better with a short list.

## Decision

- The texts the organizers write for the portal's pages in a field of more than one line, the long
  description of a ticket type, the description of an add-on and of a merchandise item and the
  answer of a question, are read as a subset of Markdown: paragraphs at empty lines, a line break
  at every other one, `**bold**`, `*italics*`, lists of lines that start with a dash or a number,
  and links, written in brackets or as a bare URL. A link opens in a new tab and goes to an http,
  https or mailto URL alone.
- Nothing else is markup: HTML in a text stands as the text it was typed as, with every line
  under it, a picture is not shown, and any other element, such as a heading or a quote, stands
  as its text.
- The portal renders them with `react-markdown`, `remark-gfm` and `remark-breaks`, into React
  elements and never into HTML set on a page, through one component of its `shared/ui`. The stored
  text is what the organizer typed: nothing is converted when it is saved.
- The panel's hint of each such field says how the formatting is written. The short description of
  a ticket type, one line beside its name, stays plain text.

## Alternatives

- **Bold alone, in the portal's own parser.** It answers the one request, but every next one, a
  list or italics, grows a parser of our own instead of taking the standard most organizers know
  from chat apps.
- **A rich-text editor in the panel.** It needs a dependency in the panel and a stored markup that
  outlives the editor, for formatting a few marks of Markdown already give.
- **Full Markdown or HTML.** Headings, tables and pictures would let a description break the
  layout of the shop's cards, and HTML would need a sanitizer on a public page.

## Consequences

- A text written before reads as it did, but for a line break, which now shows, and for asterisks
  or a dash at the start of a line, which now format it.
- The panel shows no preview: the organizers see the result in their preview of the edition and
  its shop.
- Anywhere else a text is shown, such as in the panel, it stands as it was typed, its marks
  included.
- The portal's bundle carries the three libraries, under the MIT licence.

## Sources

- [0118](0118-hold-an-editions-faq-on-its-page-in-place-of-a-link.md), whose plain text answer
  this record replaces; its other decisions hold.
- [docs/PRODUCT.md, 8. Design and public image](../PRODUCT.md#8-design-and-public-image) and
  [docs/ARCHITECTURE.md, Frontends](../ARCHITECTURE.md#frontends).
