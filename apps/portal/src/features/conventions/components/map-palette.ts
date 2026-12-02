import { type MapPalette } from '../model/map-style'

const PALETTE: Record<keyof MapPalette, string> = {
  land: '--map-land',
  water: '--map-water',
  park: '--map-park',
  built: '--map-built',
  road: '--map-road',
  roadCasing: '--map-road-casing',
  rail: '--map-rail',
  boundary: '--map-boundary',
  label: '--map-label',
  place: '--map-place',
  waterLabel: '--map-water-label',
  halo: '--map-halo',
}

/**
 * The colors of the map, read from its tokens in the stylesheet and written as MapLibre reads a
 * color: a token may mix colors in a space MapLibre does not know, which the browser resolves.
 */
export function readPalette(element: HTMLElement): MapPalette {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const paint = canvas.getContext('2d', { willReadFrequently: true })
  const probe = document.createElement('span')
  element.append(probe)
  const read = (token: string) => {
    probe.style.color = `var(${token})`
    const resolved = getComputedStyle(probe).color
    if (!paint) return resolved
    paint.clearRect(0, 0, 1, 1)
    paint.fillStyle = resolved
    paint.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data
    return `rgba(${r}, ${g}, ${b}, ${Math.round(((a ?? 255) / 255) * 100) / 100})`
  }
  const palette = Object.fromEntries(
    Object.entries(PALETTE).map(([key, token]) => [key, read(token)]),
  ) as unknown as MapPalette
  probe.remove()
  return palette
}
