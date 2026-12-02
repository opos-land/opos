# 0129. Draw the maps of the portal and the panel on OpenFreeMap's tiles

- Status: Accepted
- Date: 2026-12-01

## Context

The portal draws its maps with MapLibre GL JS on OpenFreeMap's tiles, which are no tracker: the
map the visitor opened needs them, the service sets no cookie and keeps no IP address in its
access logs. The portal's Content-Security-Policy alone admits `tiles.openfreemap.org`, and the
panel and the admin application ask no other origin for anything
([0110](0110-draw-the-portals-map-with-maplibre-on-openfreemaps-tiles.md),
[0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)).

An org sets the points of an edition's venue, of its travel options and of its spots on the
edition's map page ([edition map](../specs/0021-edition-map.md)). Typing a latitude and a
longitude copied from another site is slow and often wrong by a street; a press on a map of the
place is neither.

## Decision

- The panel draws the map of an edition's map page with MapLibre GL JS on OpenFreeMap's tiles,
  style, glyphs and sprites, recolored from map tokens of the panel's stylesheet in both themes,
  as the portal does.
- `tiles.openfreemap.org` is the one other origin the portal and the panel ask anything of with
  no consent; it is no tracker in either, for the reasons of 0110. Their Content-Security-Policy
  admits it; the admin application's does not.
- MapLibre's worker is bundled with each application and served from its own origin. The map and
  its library load only on a page that shows a map.
- The privacy policy names OpenFreeMap as the recipient of an org's IP address and the browser's
  details when the panel's map loads, on the legitimate interest of setting where an edition takes
  place.
- The map credits OpenFreeMap, OpenMapTiles and the contributors of OpenStreetMap.

This record supersedes 0110 and keeps every other decision of it.

## Alternatives

- **Latitude and longitude typed in a field**, as the venue's point was. Nothing leaves the panel,
  but the org copies numbers from another map, and a swapped or rounded one puts the venue in
  another street with nothing to show it.
- **A map of the outlines the panel holds**, as the portal once drew
  ([0107](0107-draw-the-portals-map-from-outlines-it-holds.md)). No street to press on.
- **Tiles the platform hosts.** Nothing leaves the platform, at the cost of a data set to build,
  host and refresh; it stays the way out for both applications should the public service stop.

## Consequences

- The panel's bundle gains MapLibre and its worker, loaded with the map page alone. A browser with
  no WebGL is told the map cannot be shown there, and the point cannot be set in it.
- When the public service fails, the panel's map shows the points on an empty ground, and a new
  point is set on that ground or later.
- The panel's `third-party.test.ts` keeps refusing anything `index.html` or a stylesheet loads
  from another origin; the tiles are fetched by MapLibre's code.
- The infrastructure's Content-Security-Policy and its check, and the end-to-end boundary, admit
  the tiles for the panel too.
