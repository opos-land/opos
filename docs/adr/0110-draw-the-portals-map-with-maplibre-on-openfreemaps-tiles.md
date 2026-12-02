# 0110. Draw the portal's map with MapLibre on OpenFreeMap's tiles

- Status: Superseded by [0126](0126-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md)
- Date: 2026-11-28

## Context

The home page puts the listed editions on a map, drawn by Leaflet from country outlines the
portal holds itself, so that the map asks no other origin for anything
([0107](0107-draw-the-portals-map-from-outlines-it-holds.md)). It shows countries and no more: no
city, road or river around a pin. The team wants a map a visitor can read where a convention takes
place on, in the colors of the portal's theme.

Anything the portal does not strictly need for what the visitor asked, a script, a stylesheet or a
font from another origin among it, is a tracker and runs only with consent
([0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)); the portal holds none, so
it shows no consent banner. A map with streets needs tiles that the portal does not make.

OpenFreeMap serves the tiles of OpenStreetMap, a style, its glyphs and its sprites, free, with no
key and no limit of map views. It is run by Hyperknot Software Kft. in Hungary on dedicated
servers, and may use Cloudflare as its content delivery network. Its privacy policy, as read on
2026-11-28, says that it sets no cookie and uses no tracking, keeps no IP address in its access
logs, keeps one in its error logs for 7 days and, during a security incident, for at most 30, and
rests on its legitimate interest. It gives no service level and may stop at any time; its whole
setup is open source and can be hosted elsewhere.

## Decision

- The home page's map is drawn by MapLibre GL JS from OpenFreeMap's vector tiles, with
  OpenFreeMap's "positron" style recolored in the browser from map tokens of the portal's
  stylesheet, in both themes, and its names in the language of the page.
- The tiles, the style, the glyphs and the sprites of `tiles.openfreemap.org` are no tracker: the
  map the visitor opened needs them, the service sets no cookie and nothing is stored in the
  browser for it, and it keeps no IP address in its access logs. The map loads with the page, with
  no consent asked. The privacy policy names OpenFreeMap as the recipient of the visitor's IP
  address and the browser's details when the map loads, on the legitimate interest of showing
  where the conventions take place.
- This is the one exception to the rule of 0026: any other origin a page of the portal asks
  anything of is a tracker, unless a record says otherwise.
- The portal's Content-Security-Policy lets it connect to `tiles.openfreemap.org`, and the panel's
  and the admin application's do not. MapLibre's worker is bundled with the portal and served from
  its own origin.
- The map credits OpenFreeMap, OpenMapTiles and the contributors of OpenStreetMap, as their terms
  ask.

## Alternatives

- **Keep the outlines of 0107.** Nothing leaves the portal, but the map shows no place a visitor
  would recognise beyond a country.
- **OpenFreeMap behind the consent banner.** Every visitor is asked about cookies the portal does
  not set, and the map stays empty until one agrees.
- **OpenFreeMap's tiles hosted by the platform**, as one PMTiles file in the bucket or behind the
  API. Nothing leaves the platform, but the file has to be built, stored, served by range requests
  and refreshed. It stays the way out should the public service stop or a legal review refuse this
  record: the style's sources change, the code does not.
- **A commercial provider such as MapTiler or Mapbox.** A key, a bill per map view and, for Mapbox
  GL JS, a licence outside the allowed ones.

## Consequences

- The legal review of the privacy policy before the production launch confirms the legitimate
  interest, or the map moves to tiles the platform hosts.
- When the public service fails, the map shows its pins on an empty ground; the list beside it on
  a wide screen still works.
- The portal's bundle gains MapLibre and its worker, both loaded only with the map. A browser with
  no WebGL is told that the map cannot be shown there.
- The development stack and the end-to-end tests load the tiles from the internet.
- Leaflet and the outlines the portal held leave the repository.
