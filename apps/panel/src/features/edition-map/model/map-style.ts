import { type Map } from 'maplibre-gl'

/** A style of a MapLibre map, as its `setStyle` takes it: the package names no type for it. */
export type StyleSpecification = Exclude<Parameters<Map['setStyle']>[0], string | null | undefined>
type LayerSpecification = StyleSpecification['layers'][number]

/**
 * The style the map of an edition starts from: OpenFreeMap's "positron", whose tiles, glyphs and
 * sprites come from `tiles.openfreemap.org`, the one origin the panel's Content-Security-Policy
 * lets the map connect to, as the portal's map does
 * (docs/adr/0129-draw-the-maps-of-the-portal-and-the-panel-on-openfreemaps-tiles.md;
 * infra/docker/web.sh).
 */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

/** The colors the map is drawn in, read from the map tokens of the panel's stylesheet. */
export interface MapPalette {
  land: string
  water: string
  /** Parks and woods. */
  park: string
  /** Built-up land, buildings and airports. */
  built: string
  road: string
  /** The edge of a road, drawn under it. */
  roadCasing: string
  rail: string
  boundary: string
  /** The names of roads and of anything but a place or water. */
  label: string
  /** The names of countries, regions, cities, towns and villages. */
  place: string
  waterLabel: string
  /** The outline that keeps a name readable on whatever lies under it. */
  halo: string
}

type Paint = Record<string, unknown>

/** What a layer's color is, by what it draws: its kind and its layer of the tiles. */
function colorOf(layer: LayerSpecification, palette: MapPalette): string | undefined {
  const source = 'source-layer' in layer ? layer['source-layer'] : undefined
  const id = layer.id
  if (layer.type === 'background') return palette.land
  if (source === 'water' || source === 'waterway') return palette.water
  if (source === 'park' || source === 'landcover') return palette.park
  if (source === 'landuse' || source === 'building' || source === 'aeroway') return palette.built
  if (source === 'boundary') return palette.boundary
  if (source === 'transportation') {
    if (id.startsWith('railway')) return palette.rail
    if (id.includes('casing')) return palette.roadCasing
    return palette.road
  }
  return undefined
}

/** The name of a feature in `locale`, else in Latin letters, else as the feature has it. */
const nameIn = (locale: string) => [
  'coalesce',
  ['get', `name:${locale}`],
  ['get', 'name:latin'],
  ['get', 'name'],
]

/** Whether a label shows a name, rather than a number such as a road's. */
const showsName = (field: unknown) => JSON.stringify(field ?? null).includes('"name')

function themed(layer: LayerSpecification, palette: MapPalette, locale: string) {
  const paint: Paint = { ...(layer.paint as Paint | undefined) }
  if (layer.type === 'symbol') {
    const source = layer['source-layer']
    const text =
      source === 'place'
        ? palette.place
        : source === 'water_name' || source === 'waterway'
          ? palette.waterLabel
          : palette.label
    if ('text-color' in paint) paint['text-color'] = text
    if ('text-color' in paint || 'text-halo-color' in paint) paint['text-halo-color'] = palette.halo
    const layout = { ...layer.layout }
    if (showsName(layout['text-field'])) layout['text-field'] = nameIn(locale) as never
    return { ...layer, paint, layout } as LayerSpecification
  }
  const color = colorOf(layer, palette)
  if (color === undefined) return layer
  for (const key of Object.keys(paint)) {
    if (key.endsWith('-color')) paint[key] = color
  }
  return { ...layer, paint } as LayerSpecification
}

/**
 * The style of the map in the colors of the theme: each layer painted by what it draws, water,
 * parks, built-up land, roads, railways, boundaries and the names, and each name in the language
 * of the panel. The style it is given is left as it was.
 */
export function themeStyle(
  base: StyleSpecification,
  palette: MapPalette,
  locale: string,
): StyleSpecification {
  return { ...base, layers: base.layers.map((layer) => themed(layer, palette, locale)) }
}

/** A style of the land alone, for a map whose tiles cannot be had: its marks on an empty ground. */
export const bareStyle = (palette: MapPalette): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': palette.land } }],
})
