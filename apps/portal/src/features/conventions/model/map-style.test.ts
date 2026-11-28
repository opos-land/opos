import { describe, expect, it } from 'vitest'
import { type MapPalette, type StyleSpecification, themeStyle } from './map-style'

const palette: MapPalette = {
  land: 'rgb(1, 1, 1)',
  water: 'rgb(2, 2, 2)',
  park: 'rgb(3, 3, 3)',
  built: 'rgb(4, 4, 4)',
  road: 'rgb(5, 5, 5)',
  roadCasing: 'rgb(6, 6, 6)',
  rail: 'rgb(7, 7, 7)',
  boundary: 'rgb(8, 8, 8)',
  label: 'rgb(9, 9, 9)',
  place: 'rgb(10, 10, 10)',
  waterLabel: 'rgb(11, 11, 11)',
  halo: 'rgb(12, 12, 12)',
}

const NAME = ['case', ['has', 'name:nonlatin'], ['get', 'name:latin'], ['get', 'name']]

/** A few layers of each kind the "positron" style of OpenFreeMap holds. */
// Written as the JSON of a style is, so the types of the style's expressions stay out of the way.
const base = {
  version: 8,
  sources: { openmaptiles: { type: 'vector', url: 'https://tiles.test/planet' } },
  glyphs: 'https://tiles.test/fonts/{fontstack}/{range}.pbf',
  sprite: 'https://tiles.test/sprites/ofm',
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#eee' } },
    {
      id: 'water',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: { 'fill-color': '#ccc' },
    },
    {
      id: 'waterway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'waterway',
      paint: { 'line-color': '#ccc' },
    },
    {
      id: 'park',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'park',
      paint: { 'fill-color': '#ddd' },
    },
    {
      id: 'landcover_wood',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      paint: { 'fill-color': '#ddd' },
    },
    {
      id: 'building',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'building',
      paint: { 'fill-color': '#eee', 'fill-outline-color': '#ddd' },
    },
    {
      id: 'highway_major_casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      paint: { 'line-color': '#ddd' },
    },
    {
      id: 'highway_major_inner',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      paint: { 'line-color': '#fff' },
    },
    {
      id: 'railway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      paint: { 'line-color': '#ddd' },
    },
    {
      id: 'boundary_2',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      paint: { 'line-color': '#aaa' },
    },
    {
      id: 'label_city',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      layout: { 'text-field': NAME },
      paint: { 'text-color': '#000', 'text-halo-color': '#fff' },
    },
    {
      id: 'highway-name-major',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
      layout: { 'text-field': NAME },
      paint: { 'text-color': '#666' },
    },
    {
      id: 'water_name_point_label',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'water_name',
      layout: { 'text-field': NAME },
      paint: { 'text-color': '#495e91', 'text-halo-color': '#fff' },
    },
    {
      id: 'highway-shield-non-us',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
      layout: { 'text-field': ['to-string', ['get', 'ref']] },
      paint: {},
    },
  ],
} as unknown as StyleSpecification

const layer = (style: StyleSpecification, id: string) =>
  style.layers.find((each) => each.id === id) as {
    paint?: Record<string, unknown>
    layout?: Record<string, unknown>
  }

describe('themeStyle', () => {
  it('paints every kind of layer in the color of the theme that names its kind', () => {
    const style = themeStyle(base, palette, 'pl')
    const paint = (id: string) => layer(style, id).paint

    expect(paint('background')).toEqual({ 'background-color': palette.land })
    expect(paint('water')).toEqual({ 'fill-color': palette.water })
    expect(paint('waterway')).toEqual({ 'line-color': palette.water })
    expect(paint('park')).toEqual({ 'fill-color': palette.park })
    expect(paint('landcover_wood')).toEqual({ 'fill-color': palette.park })
    expect(paint('building')).toEqual({
      'fill-color': palette.built,
      'fill-outline-color': palette.built,
    })
    expect(paint('highway_major_casing')).toEqual({ 'line-color': palette.roadCasing })
    expect(paint('highway_major_inner')).toEqual({ 'line-color': palette.road })
    expect(paint('railway')).toEqual({ 'line-color': palette.rail })
    expect(paint('boundary_2')).toEqual({ 'line-color': palette.boundary })
    // Places stand out from the names of roads; water is named in a color of its own.
    expect(paint('label_city')).toEqual({
      'text-color': palette.place,
      'text-halo-color': palette.halo,
    })
    expect(paint('highway-name-major')).toEqual({
      'text-color': palette.label,
      'text-halo-color': palette.halo,
    })
    expect(paint('water_name_point_label')).toEqual({
      'text-color': palette.waterLabel,
      'text-halo-color': palette.halo,
    })
  })

  it('names places in the language of the page, then in Latin letters, then as they are', () => {
    const style = themeStyle(base, palette, 'pl')

    const named = ['coalesce', ['get', 'name:pl'], ['get', 'name:latin'], ['get', 'name']]
    expect(layer(style, 'label_city').layout!['text-field']).toEqual(named)
    expect(layer(style, 'water_name_point_label').layout!['text-field']).toEqual(named)
    expect(layer(themeStyle(base, palette, 'en'), 'label_city').layout!['text-field']).toEqual([
      'coalesce',
      ['get', 'name:en'],
      ['get', 'name:latin'],
      ['get', 'name'],
    ])
    // A road's number is no name.
    expect(layer(style, 'highway-shield-non-us').layout!['text-field']).toEqual([
      'to-string',
      ['get', 'ref'],
    ])
  })

  it('keeps the sources, the glyphs and the sprite, and leaves the style it was given as it was', () => {
    const before = JSON.stringify(base)
    const style = themeStyle(base, palette, 'pl')

    expect(style.sources).toEqual(base.sources)
    expect([style.glyphs, style.sprite]).toEqual([base.glyphs, base.sprite])
    expect(JSON.stringify(base)).toBe(before)
  })
})
