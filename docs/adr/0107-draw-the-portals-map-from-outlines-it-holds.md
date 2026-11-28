# 0107. Draw the portal's map from outlines it holds

- Status: Superseded by [0110](0110-draw-the-portals-map-with-maplibre-on-openfreemaps-tiles.md)
- Date: 2026-11-28

## Context

The team's design of the portal's home page puts the listed editions on a map, colored as the rest
of the interface is, in both themes. A map in a browser usually draws tiles a map service answers,
which has three costs here. A tile from another origin tells that origin the visitor's address and
the page they read, so by the portal's own rule it is a tracker and may load only after consent
([0026](0026-run-a-tracker-only-with-consent-and-none-in-the-panel.md)): a visitor who declined
would see no map. Tiles drawn as pictures carry the service's colors and cannot take the theme's.
And tiles the platform serves itself are a data set to host and refresh, which the deployment does
not hold.

The map answers one question: where the conventions take place. An outline of the countries
answers it; streets do not.

## Decision

The portal draws the map with Leaflet from country outlines it holds in its own bundle, and asks no
other origin for anything.

- The outlines are Natural Earth's 1:50m countries, which are in the public domain, taken from
  `world-atlas` 2.0.2, cut to a box around central Europe (3°E to 34°E, 43°N to 60.5°N) and rounded
  to a hundredth of a degree: one data file of the portal, loaded with the map.
- Leaflet draws them as shapes whose colors are the tokens of the stylesheet, so the map follows
  the theme with no code of its own. The countries a pin stands in are set apart.
- The names of the countries come from the browser's own names of regions, in the page's language.
- An edition is on the map when its venue has a point: a latitude and a longitude an org sets in
  the edition's form. The portal looks no address up.
- The map, Leaflet and the outlines load only when the open part of the list has an edition with a
  point.

## Alternatives

- **Tiles of OpenStreetMap or another public service.** A request to another origin for every
  visitor, so a tracker behind the consent banner; pictures cannot be recolored; the public tile
  servers are not meant to carry a product's traffic.
- **Vector tiles of a public service, drawn with MapLibre GL.** They take the theme's colors, but
  remain requests to another origin, and the library is several times Leaflet's size for a map of
  a few pins.
- **Vector tiles the platform hosts itself.** No other origin and every detail, at the cost of a
  data set to build, host and refresh. It stays open: Leaflet draws such tiles too, under the same
  colors, when the map needs streets.
- **Looking the point up from the city's name.** A list of cities misses villages and places
  abroad and guesses between towns of one name; a geocoding service is one more outside
  dependency. The org knows where the venue is.

## Consequences

- No consent is asked for the map, and `src/app/third-party.test.ts` holds as it stands.
- The map shows countries, not streets: it places a convention in a country, not a visitor at a
  door. The edition's page keeps the address in words.
- A convention outside the box is listed and not pinned; the box is redrawn when one appears.
- The outlines are a file derived by hand. Redrawing them repeats the steps above from a newer
  Natural Earth.
- An edition whose org set no point is on the list and not on the map.
