# 0130. Set the venue and the way to it on the edition's map page

- Status: Accepted
- Date: 2026-12-01

## Context

An edition's venue, its name, address, city and point, is set in the edition's settings and in
the form of a new edition, behind the convention's settings permission
([edition's page](../specs/0014-edition-list-and-edition-page.md)). The edition's page shows it
with a placeholder where the way to it belongs. What a visitor reads on the edition's page is
written behind the permission of the edition's page, in one folder of the menu
([0117](0117-show-an-editions-partners-before-the-cms.md),
[0118](0118-hold-an-editions-faq-on-its-page-in-place-of-a-link.md)).

Conventions' own websites answer the way there with a map of the venue, the stops and car parks
around it with their lines, the entrances and the buildings of the convention, and a link that
opens a phone's navigation.

## Decision

- An edition's venue, its travel options and its spots are set on the edition's map page in the
  folder Edition page, behind the permission of the edition's page
  ([edition map](../specs/0021-edition-map.md)). The edition's settings and the form of a new
  edition no longer hold the venue, and settings access no longer opens it.
- The venue gains a note on getting there.
- A travel option is one list in the organizers' order, of kinds the platform names; a spot is
  another. Points are set by a press on the map; nothing looks an address up and nothing computes a
  route.
- The edition's page leads to the venue through the directions of Google Maps, a link a phone
  opens in its own map application, beside a link to the point on OpenStreetMap.

## Alternatives

- **Keep the venue in the settings** and only the travel options and spots on the map page. Two
  pages and two permissions for what a visitor reads in one part, and the points of the entries
  set where the venue's cannot be seen.
- **A permission of its own for the map.** The organizers who write the edition's page are the
  ones who know the way to it; 0117 keeps the page behind one permission.
- **A link to OpenStreetMap or a `geo:` address alone.** OpenStreetMap's site gives no turn-by-turn
  directions on a phone, and a `geo:` address opens nothing on a computer and differs across
  phones.
- **Directions drawn on the map, or an address looked up** through a routing or a geocoding
  service. Another origin the pages would ask with every use, for what a phone's own navigation
  does better.
- **Free text for the way there.** A visitor cannot see the stops on the map or choose one.

## Consequences

- The contract of `POST /editions` and `PATCH /editions/{editionId}` breaks: they no longer take
  the venue, and a new route sets it.
- An org with settings access and no edition page access no longer sets the venue; a head still
  does.
- Two edition tables under RLS, their routes and screens, and a public read of the edition's way
  there; no new permission.
- A link to Google Maps leaves the platform only when the visitor follows it; nothing is loaded
  from Google.
- The CMS, when it comes, takes the map page over or leaves it where it is, as it does the
  partners and the questions.
