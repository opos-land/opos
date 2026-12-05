# 0148. Let the orgs choose the picture and the description of a shared link

- Status: Accepted
- Date: 2026-12-05

## Context

The head of the portal's pages says what the preview of a shared link reads
([0091](0091-fill-the-head-of-the-portals-pages-on-a-server-beside-it.md)). For a convention's
page, an edition's page and its shop OPOS chose it: the convention's logo as the picture, and as
the description when and where the edition takes place, or what OPOS is on the convention's page.
A convention announces an edition and opens its shop where its attendees are, in messaging apps and
social networks, and the preview of the link is the first thing they see of it: a small logo and a
date say little, and the organizers had no say in it.

## Decision

- Each of the three pages, the convention's page, an edition's page and its shop, has a
  description and a picture of its own, which its orgs set in the panel: one line of up to 200
  characters, and an image of at least 1200 × 630 pixels, shown cropped to that box.
- A page with none of its own shows another's: the shop the edition's page's, the edition's page
  the convention's page's picture; then what OPOS chose before, when and where for an edition and
  its shop, what OPOS is for the convention, and the convention's logo as the picture.
- The title stays the page's name as its head gives it; no org writes it.
- Each page's preview is under the permission that holds the page: branding for the convention's
  page, the edition page for the edition's, the tickets for the shop. An org who reads a page's
  preview reads what it shows from another page, which anyone reads once the edition is published.
- The panel shows beside the fields the preview as a link shows it, made by the same function of
  `@opos/i18n` that words the head, in the convention's language.

The rules are in [PRODUCT.md 6](../PRODUCT.md#6-urls-and-domains) and the spec
[0024](../specs/0024-link-previews.md).

## Alternatives

- **One preview an edition**, shared by its page and its shop. Fewer fields, but a shop announced
  when its sales open says something else than the edition's page, and the shop is the tickets'.
- **A title an org writes.** The title names the page as its tab does; a different one in the
  preview would promise a page the link does not lead to.
- **A picture OPOS composes**, the logo and the edition's name drawn on a background. It needs no
  upload, but it is public image the designer holds
  ([0106](0106-keep-generative-models-out-of-the-public-image-not-out-of-the-design-work.md)), and
  every convention's would look alike.
- **The panel reading the portal's own head** for its preview. It shows exactly what is served, but
  an unpublished edition's head is that of a page not there, and the preview is wanted before
  publication.
- **A preview drawn as each messaging app and social network draws it.** Closer to each, but each drifts from
  the place it copies, and one card says what matters: the picture, the title and the description.

## Consequences

- Two tables hold the pictures and three columns the descriptions; a picture is one more kind of
  file of the convention or the edition, and counts towards its storage.
- A picture below 1200 × 630 is refused, so a preview never shows a picture blown up.
- The panel and the portal's server word the head with one function; a change of what a head says
  changes both.
- A change shows in the head within a minute, but a messaging app or a social network that read a link keeps
  its preview until it reads the link again, which OPOS does not ask of it.
